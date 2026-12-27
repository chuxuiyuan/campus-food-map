import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class UpdateRankingItemDto {
  @ApiPropertyOptional({ example: '汤头清爽，可免费加面', description: '推荐理由' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, { message: '推荐理由最多 500 个字符' })
  reason?: string;

  @ApiPropertyOptional({ example: 1, description: '排序值（升序）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'sort 必须为整数' })
  @Min(0)
  @Max(9999)
  sort?: number;
}
