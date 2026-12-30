import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';
export type AppRole = 'user' | 'reviewer' | 'operator' | 'admin' | 'super_admin';
/** 审核中心 / 管理后台可访问的角色（审核员 < 运营 < 管理员 < 超级管理员） */
export const REVIEW_ROLES: AppRole[] = ['reviewer', 'operator', 'admin', 'super_admin'];
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
