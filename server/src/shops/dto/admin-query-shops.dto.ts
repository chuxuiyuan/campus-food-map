import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { QueryShopsDto } from './query-shops.dto';
import { ShopStatus } from '../entities/shop.entity';

export class AdminQueryShopsDto extends QueryShopsDto {
  @ApiPropertyOptional({
    example: 'pending',
    enum: ['pending', 'published', 'offline'],
    description: '按状态筛选（管理端可见全部状态）',
  })
  @IsOptional()
  @IsIn(['pending', 'published', 'offline'], {
    message: 'status 仅支持 pending / published / offline',
  })
  status?: ShopStatus;
}
