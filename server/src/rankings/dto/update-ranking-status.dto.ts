import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateRankingStatusDto {
  @ApiProperty({
    example: 'published',
    enum: ['draft', 'published', 'offline'],
    description: '目标状态：draft 草稿 / published 已发布 / offline 已下线',
  })
  @IsIn(['draft', 'published', 'offline'], {
    message: 'status 仅支持 draft / published / offline',
  })
  status: 'draft' | 'published' | 'offline';
}
