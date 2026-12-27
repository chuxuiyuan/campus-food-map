import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

export class RankingSortItemDto {
  @Type(() => Number)
  @IsInt({ message: '条目 id 必须为整数' })
  @Min(1)
  id: number;

  @Type(() => Number)
  @IsInt({ message: 'sort 必须为整数' })
  @Min(0)
  sort: number;
}

export class UpdateRankingItemsSortDto {
  @ApiPropertyOptional({
    type: [RankingSortItemDto],
    description: '按 { id, sort } 指定每个条目的 sort 值；与 itemIds / orderedIds 三选一',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'items 不能为空' })
  @ValidateNested({ each: true })
  @Type(() => RankingSortItemDto)
  items?: RankingSortItemDto[];

  @ApiPropertyOptional({
    type: [Number],
    description: '按给定条目 id 顺序依次赋予 sort（1..n）；与 items / orderedIds 三选一',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'itemIds 不能为空' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'itemIds 必须为整数数组' })
  itemIds?: number[];

  @ApiPropertyOptional({
    type: [Number],
    description: 'itemIds 的别名，按顺序依次赋予 sort（1..n）',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1, { message: 'orderedIds 不能为空' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'orderedIds 必须为整数数组' })
  orderedIds?: number[];
}
