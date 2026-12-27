import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateShopStatusDto {
  @ApiProperty({
    example: 'published',
    enum: ['pending', 'published', 'offline'],
    description: '目标状态：published 上架 / offline 下架 / pending 待审核',
  })
  @IsIn(['pending', 'published', 'offline'], {
    message: 'status 仅支持 pending / published / offline',
  })
  status: 'pending' | 'published' | 'offline';
}
