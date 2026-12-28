import { ConfigService } from '@nestjs/config';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  jwtSecret: string;
  jwtAud: string;
  serviceRoleKey: string;
}

/** 读取 Supabase 配置；URL 去掉末尾斜杠，密钥仅保存在后端环境变量中 */
export function resolveSupabaseConfig(config: ConfigService): SupabaseRuntimeConfig {
  const url = (config.get<string>('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const anonKey = (config.get<string>('SUPABASE_ANON_KEY') || '').trim();
  const jwtSecret = (config.get<string>('SUPABASE_JWT_SECRET') || '').trim();
  const jwtAud = (config.get<string>('SUPABASE_JWT_AUD') || 'authenticated').trim() || 'authenticated';
  const serviceRoleKey = (config.get<string>('SUPABASE_SERVICE_ROLE_KEY') || '').trim();
  return { url, anonKey, jwtSecret, jwtAud, serviceRoleKey };
}

/** 生产环境启动校验：必须配置 HTTPS 的 Supabase 项目地址与 anon key，且不允许回环地址 */
export function assertSupabaseConfigForProduction(config: ConfigService): void {
  const cfg = resolveSupabaseConfig(config);
  if (!cfg.url || !cfg.anonKey) {
    throw new Error(
      '生产环境必须配置 SUPABASE_URL 与 SUPABASE_ANON_KEY（Supabase 项目地址与 anon key，用于 Supabase Auth）',
    );
  }
  if (!/^https:\/\//i.test(cfg.url)) {
    throw new Error(`生产环境 SUPABASE_URL 必须使用 HTTPS 地址，当前为：${cfg.url}`);
  }
  if (/^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:|\/|$)/i.test(cfg.url)) {
    throw new Error(`生产环境禁止使用本地调试地址作为 SUPABASE_URL：${cfg.url}`);
  }
}
