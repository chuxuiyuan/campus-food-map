import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** 标记接口为公开访问；未标记的接口默认需要 JWT */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
