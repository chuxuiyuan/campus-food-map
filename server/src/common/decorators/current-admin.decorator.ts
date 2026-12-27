import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthAdmin {
  id: number;
  username: string;
  role: 'admin' | 'super_admin';
}

export const CurrentAdmin = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthAdmin => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
