import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateRankingDto {
  @ApiProperty({ example: '本周校园美食榜', description: '榜单标题（必填，1–100 字符）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '标题必须为字符串' })
  @Length(1, 100, { message: '榜单标题长度需为 1–100 个字符' })
  title: string;

  @ApiPropertyOptional({ example: '本周同学们最常点的 5 家窗口', description: '榜单简介（可选）' })
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '简介最多 2000 个字符' })
  description?: string;

  @ApiPropertyOptional({ example: 'https://example.com/cover.jpg', description: '封面图 URL（可选）' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImage?: string;

  @ApiPropertyOptional({ example: 0, description: '排序值，越大越靠前，默认 0' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'sort 必须为整数' })
  @Min(0)
  @Max(9999)
  sort?: number;

  @ApiPropertyOptional({
    example: 'draft',
    enum: ['draft', 'published', 'offline'],
    description: '状态，默认 draft（草稿）；发布需至少一个已通过审核的店铺',
  })
  @IsOptional()
  @IsIn(['draft', 'published', 'offline'], {
    message: 'status 仅支持 draft / published / offline',
  })
  status?: 'draft' | 'published' | 'offline';
}
