import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** 显式要求登录：用于挂在 @Public() 控制器内的单个接口上，覆盖类级别的公开标记 */
export const RequireAuth = () => SetMetadata(IS_PUBLIC_KEY, false);
