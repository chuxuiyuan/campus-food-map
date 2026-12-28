import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { UserRole } from '../../profiles/entities/profile.entity';

export interface AuthUser {
  id: string;
  email: string;
  nickname: string;
  avatarUrl: string;
  role: UserRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);

/** 当前请求携带的 Supabase access token（仅鉴权守卫校验通过后可用） */
export const CurrentAccessToken = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return request.accessToken || '';
  },
);
