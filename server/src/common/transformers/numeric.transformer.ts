import { ValueTransformer } from 'typeorm';

/** PostgreSQL numeric 列默认返回字符串，统一转为 number */
export const numericTransformer: ValueTransformer = {
  to: (value: number | string | null | undefined) => value,
  from: (value: string | null) => (value === null || value === undefined ? 0 : Number(value)),
};
