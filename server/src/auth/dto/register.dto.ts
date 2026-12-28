import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, Length, Matches } from 'class-validator';

const trim = ({ value }: { value: any }) =>
  typeof value === 'string' ? value.trim() : value;

const trimToUndefined = ({ value }: { value: any }) => {
  if (typeof value !== 'string') return value;
  const next = value.trim();
  return next === '' ? undefined : next;
};

export class RegisterDto {
  @ApiProperty({ example: 'student@campus.edu', description: '邮箱（登录账号）' })
  @Transform(trim)
  @IsEmail({}, { message: '请输入正确的邮箱地址' })
  @Length(3, 120, { message: '邮箱长度需为 3–120 个字符' })
  email: string;

  @ApiProperty({ example: 'Campus123', description: '密码（8–64 位，且同时包含字母与数字）' })
  @IsString({ message: '密码必须为字符串' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/, {
    message: '密码需 8–64 位，且同时包含字母与数字',
  })
  password: string;

  @ApiPropertyOptional({
    example: '爱吃面的同学',
    description: '昵称（1–20 个字符，可选；未填写时默认使用邮箱前缀，可在个人资料中修改）',
  })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '昵称必须为字符串' })
  @Length(1, 20, { message: '昵称长度需为 1–20 个字符' })
  nickname?: string;
}
