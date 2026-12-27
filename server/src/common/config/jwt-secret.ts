import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';

export const JWT_SECRET_MIN_LENGTH = 32;

let generatedDevelopmentSecret: string | null = null;

/**
 * 解析 JWT 密钥：
 * - 已配置时直接使用（生产环境由 main.ts 再做强度校验）；
 * - 生产环境未配置时直接报错，绝不使用代码内置默认密钥；
 * - 开发/测试环境未配置时生成进程级随机密钥并告警（不落盘、不写死）。
 */
export function resolveJwtSecret(config?: ConfigService): string {
  const fromConfig = config ? config.get<string>('JWT_SECRET') : undefined;
  const configured = String(fromConfig ?? process.env.JWT_SECRET ?? '').trim();
  if (configured) return configured;

  if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
    throw new Error(
      '生产环境必须配置 JWT_SECRET：至少 32 位随机字符串（可用 openssl rand -hex 32 生成）',
    );
  }

  if (!generatedDevelopmentSecret) {
    generatedDevelopmentSecret = randomBytes(32).toString('hex');
    process.env.JWT_SECRET = generatedDevelopmentSecret;
    new Logger('Auth').warn(
      '未配置 JWT_SECRET，已为本次进程生成临时随机密钥；重启后旧 Token 会失效，正式环境请显式配置',
    );
  }
  return generatedDevelopmentSecret;
}
