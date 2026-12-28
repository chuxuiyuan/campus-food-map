import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { QueryShopsDto } from './query-shops.dto';
import { ShopSource, ShopStatus } from '../entities/shop.entity';

export class AdminQueryShopsDto extends QueryShopsDto {
  @ApiPropertyOptional({
    example: 'pending',
    enum: ['pending', 'published', 'rejected', 'offline'],
    description: '按状态筛选：pending 待审核 / published 已通过 / rejected 已驳回 / offline 已下架',
  })
  @IsOptional()
  @IsIn(['pending', 'published', 'rejected', 'offline'], {
    message: 'status 仅支持 pending / published / rejected / offline',
  })
  status?: ShopStatus;

  @ApiPropertyOptional({
    example: 'user',
    enum: ['admin', 'user'],
    description: '按来源筛选：admin 管理员新增 / user 用户端提交',
  })
  @IsOptional()
  @IsIn(['admin', 'user'], { message: 'source 仅支持 admin / user' })
  source?: ShopSource;
}
