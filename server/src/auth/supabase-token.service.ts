import {
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createPublicKey } from 'crypto';
import { resolveSupabaseConfig } from '../common/config/supabase';

export interface SupabaseJwtPayload {
  sub: string;
  email?: string;
  aud?: string;
  role?: string;
  exp?: number;
  user_metadata?: { nickname?: string; avatar_url?: string };
}

interface JwksCache {
  fetchedAt: number;
  keys: Map<string, Record<string, any>>;
}

/** 校验 Supabase Auth 签发的 access token（支持旧版 HS256 密钥与新版 JWKS 非对称密钥） */
@Injectable()
export class SupabaseTokenService {
  private readonly logger = new Logger('SupabaseToken');
  private jwksCache: JwksCache | null = null;
  private static readonly JWKS_TTL_MS = 10 * 60 * 1000;

  constructor(
    private readonly configService: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async verifyAccessToken(token: string): Promise<SupabaseJwtPayload> {
    const cfg = resolveSupabaseConfig(this.configService);
    if (!cfg.url) {
      throw new InternalServerErrorException(
        '尚未配置 Supabase Auth：请在后端环境变量设置 SUPABASE_URL 与 SUPABASE_ANON_KEY',
      );
    }

    const decoded: any = this.jwtService.decode(token, { complete: true });
    if (!decoded || !decoded.header || !decoded.payload || !decoded.header.alg) {
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }
    const alg: string = decoded.header.alg;
    const sub = decoded.payload.sub;
    if (!sub || typeof sub !== 'string') {
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }

    let key: any;
    if (alg === 'HS256') {
      if (!cfg.jwtSecret) {
        throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
      }
      key = cfg.jwtSecret;
    } else if (alg === 'RS256' || alg === 'ES256' || alg === 'EdDSA') {
      key = await this.getSigningKey(cfg.url, cfg.anonKey, decoded.header.kid, alg);
    } else {
      throw new UnauthorizedException('登录凭证签名算法不受支持，请重新登录');
    }

    try {
      const verified = await this.jwtService.verifyAsync<SupabaseJwtPayload>(token, {
        secret: key,
        algorithms: [alg as any],
        audience: cfg.jwtAud,
        clockTolerance: 5,
      } as any);
      if (!verified || !verified.sub) {
        throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
      }
      return verified;
    } catch (error: any) {
      if (error instanceof UnauthorizedException) throw error;
      if (error?.name === 'TokenExpiredError') {
        throw new UnauthorizedException('登录已过期，请重新登录');
      }
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }
  }

  private async getSigningKey(
    baseUrl: string,
    anonKey: string,
    kid: string | undefined,
    alg: string,
  ): Promise<any> {
    const now = Date.now();
    if (!this.jwksCache || now - this.jwksCache.fetchedAt > SupabaseTokenService.JWKS_TTL_MS) {
      await this.fetchJwks(baseUrl, anonKey);
    }
    let jwk = this.pickKey(this.jwksCache, kid, alg);
    if (!jwk) {
      // kid 可能因密钥轮换而新增，强制刷新一次 JWKS
      await this.fetchJwks(baseUrl, anonKey);
      jwk = this.pickKey(this.jwksCache, kid, alg);
    }
    if (!jwk) {
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }
    try {
      return createPublicKey({ key: jwk as any, format: 'jwk' });
    } catch (error) {
      this.logger.error(`JWKS 公钥转换失败：${(error as Error).message}`);
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }
  }

  private pickKey(cache: JwksCache | null, kid: string | undefined, alg: string) {
    if (!cache) return null;
    if (kid && cache.keys.has(kid)) return cache.keys.get(kid);
    const candidates = Array.from(cache.keys.values()).filter((key) => {
      if (key.use && key.use !== 'sig') return false;
      if (alg === 'ES256') return key.kty === 'EC';
      if (alg === 'RS256') return key.kty === 'RSA';
      if (alg === 'EdDSA') return key.kty === 'OKP';
      return Boolean(key.kty);
    });
    return candidates[0] || null;
  }

  private async fetchJwks(baseUrl: string, anonKey: string): Promise<void> {
    const url = `${baseUrl}/auth/v1/.well-known/jwks.json`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(url, {
        headers: { apikey: anonKey, Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const body: any = await response.json();
      const keys = new Map<string, Record<string, any>>();
      const list = Array.isArray(body?.keys) ? body.keys : [];
      list.forEach((key: any, index: number) => {
        if (key && key.kty) keys.set(String(key.kid || `key-${index}`), key);
      });
      if (!keys.size) throw new Error('JWKS 为空');
      this.jwksCache = { fetchedAt: Date.now(), keys };
    } catch (error) {
      this.logger.error(`获取 Supabase JWKS 失败：${(error as Error).message}`);
      throw new InternalServerErrorException('登录凭证校验服务暂时不可用，请稍后重试');
    } finally {
      clearTimeout(timer);
    }
  }
}
