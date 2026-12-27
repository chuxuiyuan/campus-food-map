import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export type RankingSortBy = 'sort' | 'latest';

export class QueryRankingsDto {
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

  @ApiPropertyOptional({
    example: 'sort',
    enum: ['sort', 'latest'],
    description: '排序方式：sort 按 sort 降序 + created_at 降序（默认）；latest 按 created_at 降序',
  })
  @IsOptional()
  @IsIn(['sort', 'latest'], { message: 'sortBy 仅支持 sort / latest' })
  sortBy?: RankingSortBy;

  @ApiPropertyOptional({ example: '本周', description: '管理端按标题/简介关键词搜索' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({
    example: 'draft',
    enum: ['draft', 'published', 'offline'],
    description: '管理端按状态筛选',
  })
  @IsOptional()
  @IsIn(['draft', 'published', 'offline'], {
    message: 'status 仅支持 draft / published / offline',
  })
  status?: 'draft' | 'published' | 'offline';
}
