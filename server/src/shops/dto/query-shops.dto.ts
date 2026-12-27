import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export type ShopSort = 'default' | 'rating' | 'price';
export type SortOrder = 'asc' | 'desc';

export class QueryShopsDto {
  @ApiPropertyOptional({ example: '黄焖鸡', description: '搜索店名、位置、菜品、标签、简介' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ example: 1, description: '分类 ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'categoryId 必须为整数' })
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({
    example: 'rating',
    enum: ['default', 'rating', 'price'],
    description: '排序字段',
  })
  @IsOptional()
  @IsIn(['default', 'rating', 'price'], { message: 'sort 仅支持 default / rating / price' })
  sort?: ShopSort;

  @ApiPropertyOptional({ example: 'desc', enum: ['asc', 'desc'], description: '排序方向' })
  @IsOptional()
  @IsIn(['asc', 'desc'], { message: 'order 仅支持 asc / desc' })
  order?: SortOrder;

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
}
