import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateReviewDto {
  @ApiProperty({ example: 'd_lz3k9a1x7f2c9q0', description: '设备标识（8–64 位字母、数字、下划线或连字符）' })
  @IsString({ message: 'deviceId 必须为字符串' })
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: 'deviceId 格式不正确' })
  deviceId: string;

  @ApiPropertyOptional({ example: '干饭小王', description: '昵称，可选（最多 20 个字），留空显示「未设置昵称」' })
  @IsOptional()
  @IsString({ message: '昵称必须为字符串' })
  @MaxLength(20, { message: '昵称最多 20 个字' })
  nickname?: string;

  @ApiProperty({ example: 5, description: '评分，1–5 的整数' })
  @Type(() => Number)
  @IsInt({ message: '评分必须为 1–5 的整数' })
  @Min(1, { message: '评分必须为 1–5 的整数' })
  @Max(5, { message: '评分必须为 1–5 的整数' })
  rating: number;

  @ApiProperty({ example: '分量很足，出餐也快，下次还会来。', description: '评价内容（必填，1–300 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '评价内容不能为空' })
  @MaxLength(300, { message: '评价内容最多 300 个字' })
  content: string;
}
