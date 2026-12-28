import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  Min,
} from 'class-validator';

export class SyncFavoritesDto {
  @ApiProperty({
    type: [Number],
    example: [1, 3, 5],
    description: '本地收藏的店铺 ID 列表（最多 500 个）；云端会并入其中仍已上架的店铺，不会删除云端已有收藏',
  })
  @IsArray({ message: 'shopIds 必须为数组' })
  @ArrayMaxSize(500, { message: 'shopIds 最多 500 个' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'shopIds 中的元素必须为整数' })
  @Min(1, { each: true, message: 'shopIds 中的元素必须大于 0' })
  shopIds: number[];
}
