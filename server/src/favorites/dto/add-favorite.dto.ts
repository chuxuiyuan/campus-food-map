import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class AddFavoriteDto {
  @ApiProperty({ example: 1, description: '店铺 ID（仅可收藏已上架店铺）' })
  @Type(() => Number)
  @IsInt({ message: 'shopId 必须为整数' })
  @Min(1, { message: 'shopId 必须大于 0' })
  shopId: number;
}
