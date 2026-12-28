import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

const trimToUndefined = ({ value }: { value: any }) => {
  if (typeof value !== 'string') return value;
  const next = value.trim();
  return next === '' ? undefined : next;
};

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: '爱吃面的同学', description: '昵称（1–20 个字符）' })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '昵称必须为字符串' })
  @Length(1, 20, { message: '昵称长度需为 1–20 个字符' })
  nickname?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/avatar.png',
    description: '头像地址（https://、http:// 或 /uploads/ 开头，最多 500 字符）',
  })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '头像地址必须为字符串' })
  @Length(1, 500, { message: '头像地址最多 500 个字符' })
  @Matches(/^(https?:\/\/|\/uploads\/)/i, {
    message: '头像地址需以 https://、http:// 或 /uploads/ 开头',
  })
  avatarUrl?: string;
}
