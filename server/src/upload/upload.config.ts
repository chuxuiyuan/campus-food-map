/** 单张图片硬上限：5 MB（MAX_FILE_SIZE 只能在此基础上调小，不能调大） */
export const MAX_UPLOAD_SIZE_LIMIT = 5 * 1024 * 1024;

type ConfigReader = { get<T = any>(key: string): T | undefined };

/** 读取并约束上传大小上限：默认 5 MB，配置值超过 5 MB 时仍按 5 MB 执行 */
export function resolveMaxFileSize(config: ConfigReader): number {
  const raw = Number(config.get<string | number>('MAX_FILE_SIZE'));
  if (!Number.isFinite(raw) || raw <= 0) return MAX_UPLOAD_SIZE_LIMIT;
  return Math.min(Math.floor(raw), MAX_UPLOAD_SIZE_LIMIT);
}

/** 将字节数格式化为易读的 MB 文案，例如 5MB / 2.5MB */
export function formatFileSize(bytes: number): string {
  const mb = Math.max(0, bytes) / (1024 * 1024);
  const rounded = Math.round(mb * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}MB`;
}
