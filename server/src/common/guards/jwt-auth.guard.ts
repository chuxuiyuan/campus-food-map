import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/** 全局 JWT 守卫：除 @Public() 标记的接口外全部要求 Bearer Token */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }

  handleRequest(err: any, user: any, info: any) {
    if (info?.name === 'TokenExpiredError') {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }
    if (
      info?.name === 'JsonWebTokenError' ||
      info?.name === 'NotBeforeError' ||
      info?.message === 'No auth token'
    ) {
      throw new UnauthorizedException('登录凭证无效或未登录，请重新登录');
    }
    if (err || !user) {
      throw err || new UnauthorizedException('未登录或登录已过期');
    }
    return user;
  }
}
