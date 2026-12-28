import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveSupabaseConfig, SupabaseRuntimeConfig } from '../common/config/supabase';

export interface SupabaseUserInfo {
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string;
}

export interface SupabaseSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  expiresAt: number;
  tokenType: string;
  user: SupabaseUserInfo;
}

export interface SupabaseSignUpResult extends Partial<SupabaseSessionResult> {
  requiresEmailConfirmation: boolean;
  user: SupabaseUserInfo | null;
}

@Injectable()
export class SupabaseAuthService {
  private readonly logger = new Logger('SupabaseAuth');

  constructor(private readonly configService: ConfigService) {}

  /** 调用 Supabase Auth（GoTrue）REST API；密码与会话完全由 Supabase 管理 */
  private async call(
    path: string,
    options: {
      method: string;
      body?: Record<string, any>;
      accessToken?: string;
      query?: string;
    },
  ): Promise<any> {
    const cfg = this.getConfig();
    const url = `${cfg.url}${path}${options.query ? `?${options.query}` : ''}`;
    const headers: Record<string, string> = {
      apikey: cfg.anonKey,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    headers.Authorization = `Bearer ${options.accessToken || cfg.anonKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method,
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });
    } catch (error) {
      this.logger.error(`Supabase Auth 请求失败：${(error as Error).message}`);
      throw new InternalServerErrorException('账号服务暂时不可用，请稍后重试');
    } finally {
      clearTimeout(timer);
    }

    let data: any = null;
    const text = await response.text();
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = null;
      }
    }
    if (!response.ok) {
      throw this.mapError(response.status, data);
    }
    return data;
  }

  private getConfig(): SupabaseRuntimeConfig {
    const cfg = resolveSupabaseConfig(this.configService);
    if (!cfg.url || !cfg.anonKey) {
      throw new InternalServerErrorException(
        '尚未配置 Supabase Auth：请在后端环境变量设置 SUPABASE_URL 与 SUPABASE_ANON_KEY',
      );
    }
    return cfg;
  }

  private mapError(status: number, body: any): HttpException {
    const code = String(body?.error_code || body?.code || body?.error || '').toLowerCase();
    const rawMessage = String(body?.msg || body?.error_description || body?.message || '');
    if (
      code === 'invalid_credentials' ||
      code === 'invalid_grant' ||
      /invalid login credentials/i.test(rawMessage)
    ) {
      return new UnauthorizedException('邮箱或密码错误');
    }
    if (
      code === 'refresh_token_not_found' ||
      code === 'invalid_refresh_token' ||
      code === 'session_not_found'
    ) {
      return new UnauthorizedException('登录已过期，请重新登录');
    }
    if (code === 'email_not_confirmed') {
      return new UnauthorizedException('邮箱尚未验证，请先查收验证邮件');
    }
    if (code === 'user_already_exists' || code === 'email_exists') {
      return new ConflictException('该邮箱已注册，请直接登录');
    }
    if (code === 'weak_password') {
      return new BadRequestException('密码强度不足：需 8–64 位且同时包含字母与数字');
    }
    if (code.includes('rate_limit')) {
      return new HttpException('操作过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (code === 'signup_disabled' || code === 'email_provider_disabled') {
      return new BadRequestException('当前暂不开放邮箱注册');
    }
    if (status === 401 || status === 403) {
      return new UnauthorizedException('登录凭证无效或已过期，请重新登录');
    }
    if (status === 429) {
      return new HttpException('操作过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
    if (status === 400 || status === 422) {
      return new BadRequestException('账号操作失败，请检查输入信息');
    }
    return new InternalServerErrorException('账号服务暂时不可用，请稍后重试');
  }

  private normalizeUser(raw: any): SupabaseUserInfo {
    const meta = raw?.user_metadata || {};
    return {
      id: String(raw?.id || ''),
      email: String(raw?.email || ''),
      nickname: String(meta.nickname || meta.name || '').trim(),
      avatarUrl: String(meta.avatar_url || '').trim(),
    };
  }

  private normalizeSession(raw: any): SupabaseSessionResult {
    const session = raw?.session && typeof raw.session === 'object' ? raw.session : raw;
    const userRaw = raw?.user || session?.user || null;
    const expiresIn = Number(session?.expires_in) || 3600;
    const expiresAt = session?.expires_at
      ? Number(session.expires_at) * 1000
      : Date.now() + expiresIn * 1000;
    return {
      accessToken: String(session?.access_token || ''),
      refreshToken: String(session?.refresh_token || ''),
      expiresIn,
      expiresAt,
      tokenType: String(session?.token_type || 'bearer'),
      user: this.normalizeUser(userRaw),
    };
  }

  async signUp(input: { email: string; password: string; nickname?: string }): Promise<SupabaseSignUpResult> {
    const raw = await this.call('/auth/v1/signup', {
      method: 'POST',
      body: {
        email: input.email,
        password: input.password,
        data: { nickname: input.nickname || '' },
      },
    });
    const session = this.normalizeSession(raw);
    if (!session.accessToken) {
      const user = raw?.user ? this.normalizeUser(raw.user) : null;
      return { requiresEmailConfirmation: true, user };
    }
    return { requiresEmailConfirmation: false, ...session };
  }

  async signInWithPassword(email: string, password: string): Promise<SupabaseSessionResult> {
    const raw = await this.call('/auth/v1/token', {
      method: 'POST',
      query: 'grant_type=password',
      body: { email, password },
    });
    return this.normalizeSession(raw);
  }

  async refreshSession(refreshToken: string): Promise<SupabaseSessionResult> {
    const raw = await this.call('/auth/v1/token', {
      method: 'POST',
      query: 'grant_type=refresh_token',
      body: { refresh_token: refreshToken },
    });
    return this.normalizeSession(raw);
  }

  /** 注销当前会话（撤销 Supabase 云端 refresh token） */
  async signOut(accessToken: string): Promise<void> {
    await this.call('/auth/v1/logout', { method: 'POST', accessToken });
  }

  /** 修改密码等账号信息（由 Supabase Auth 管理密码） */
  async updateUser(accessToken: string, patch: { password?: string }): Promise<void> {
    await this.call('/auth/v1/user', { method: 'PUT', accessToken, body: patch });
  }
}
