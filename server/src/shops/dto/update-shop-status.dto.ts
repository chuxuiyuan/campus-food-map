import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateShopStatusDto {
  @ApiProperty({
    example: 'published',
    enum: ['pending', 'published', 'offline'],
    description: '目标状态：published 上架（记录审核信息）/ offline 下架 / pending 重新提交审核；驳回请使用 /reject 接口',
  })
  @IsIn(['pending', 'published', 'offline'], {
    message: 'status 仅支持 pending / published / offline',
  })
  status: 'pending' | 'published' | 'offline';
}
