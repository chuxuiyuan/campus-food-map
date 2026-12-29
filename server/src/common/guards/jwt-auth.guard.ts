import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatusService } from '../../accounts/account-status.service';
import { SupabaseTokenService } from '../../auth/supabase-token.service';
import { ProfilesService } from '../../profiles/profiles.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/**
 * 全局鉴权守卫：除 @Public() 标记的接口外，全部校验 Supabase Auth 签发的 Bearer Token；
 * 校验通过后按 profiles 表加载当前用户与角色（管理员角色不取自客户端，也不取自 JWT 自定义字段）。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: SupabaseTokenService,
    private readonly profilesService: ProfilesService,
    private readonly accountStatus: AccountStatusService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest();
    const header = String(request.headers?.authorization || '');
    const matched = /^Bearer\s+(.+)$/i.exec(header.trim());
    let token = matched ? matched[1].trim() : '';
    // 浏览器 EventSource 无法自定义 Authorization 头：仅实时通知流允许通过查询参数携带 access token
    if (!token) {
      const rawPath = String(request.path || request.url || '');
      if (rawPath.includes('/notifications/stream')) {
        const queryToken = request.query?.token;
        if (typeof queryToken === 'string' && queryToken.trim()) {
          token = queryToken.trim();
        }
      }
    }

    // 公开接口：游客可访问；若携带了有效 token，仍解析当前用户，便于返回 likedByMe / hasVoted 等个性化字段
    if (isPublic) {
      if (token) {
        try {
          await this.attachUser(request, token);
        } catch {
          // 公开接口忽略无效 token，按游客处理
        }
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException('请先登录');
    }

    await this.attachUser(request, token);
    if (await this.accountStatus.isBanned(request.user.id)) {
      throw new ForbiddenException('账号已被封禁，请联系管理员');
    }
    return true;
  }

  private async attachUser(request: any, token: string) {
    const payload = await this.tokenService.verifyAccessToken(token);
    const profile = await this.profilesService.ensureProfile({
      id: payload.sub,
      email: payload.email || '',
      nickname: payload.user_metadata?.nickname || '',
      avatarUrl: payload.user_metadata?.avatar_url || '',
    });

    request.accessToken = token;
    request.user = {
      id: profile.id,
      email: payload.email || '',
      nickname: profile.nickname,
      avatarUrl: profile.avatarUrl,
      role: profile.role,
    };
  }
}
