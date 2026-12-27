import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class AddRankingItemDto {
  @ApiProperty({ example: 1, description: '店铺 ID（仅允许已通过审核 published 的店铺）' })
  @Type(() => Number)
  @IsInt({ message: 'shopId 必须为整数' })
  @Min(1)
  shopId: number;

  @ApiPropertyOptional({ example: '分量足、出餐快，学生党首选', description: '推荐理由（可选）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, { message: '推荐理由最多 500 个字符' })
  reason?: string;

  @ApiPropertyOptional({ example: 0, description: '排序值（升序），默认 0' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'sort 必须为整数' })
  @Min(0)
  @Max(9999)
  sort?: number;
}
