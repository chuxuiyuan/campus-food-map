import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class AdminQueryReviewsDto {
  @ApiPropertyOptional({ example: 1, description: '页码，默认 1' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 10, description: '每页条数，默认 10，最大 100' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1)
  @Max(100, { message: 'pageSize 最大 100' })
  pageSize?: number;

  @ApiPropertyOptional({ example: 'published', enum: ['published', 'hidden'], description: '按状态筛选' })
  @IsOptional()
  @IsIn(['published', 'hidden'], { message: 'status 仅支持 published / hidden' })
  status?: 'published' | 'hidden';

  @ApiPropertyOptional({ example: 1, description: '按店铺 ID 筛选' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'shopId 必须为整数' })
  @Min(1)
  shopId?: number;

  @ApiPropertyOptional({ example: 5, description: '按评分筛选（1–5）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'rating 必须为 1–5 的整数' })
  @Min(1, { message: 'rating 必须为 1–5 的整数' })
  @Max(5, { message: 'rating 必须为 1–5 的整数' })
  rating?: number;

  @ApiPropertyOptional({ example: '黄焖鸡', description: '按评价内容 / 昵称 / 店铺名 / 回复搜索' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
