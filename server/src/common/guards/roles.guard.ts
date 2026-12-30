import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppRole, ROLES_KEY } from '../decorators/roles.decorator';

/**
 * 角色守卫：@Roles('admin', 'super_admin') 标记的接口需要对应角色；
 * 所有 /admin 路径默认也要求管理员角色，避免遗漏装饰器导致越权。
 * 审核员 / 运营仅通过 @Roles 显式授权的审核中心接口访问管理能力。
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<AppRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const request = context.switchToHttp().getRequest();
    const path = String(request.path || request.url || '');
    const isAdminPath = /\/admin(\/|$)/.test(path);
    const required: AppRole[] =
      roles && roles.length ? roles : isAdminPath ? ['admin', 'super_admin'] : [];
    if (!required.length) return true;

    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('请先登录');
    }
    if (!required.includes(user.role)) {
      throw new ForbiddenException('当前账号无权执行该操作');
    }
    return true;
  }
}
