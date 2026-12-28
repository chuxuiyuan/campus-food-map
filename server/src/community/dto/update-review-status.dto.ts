import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateReviewStatusDto {
  @ApiProperty({
    example: 'hidden',
    enum: ['published', 'hidden'],
    description: '评价状态：published 展示中 / hidden 已隐藏',
  })
  @IsIn(['published', 'hidden'], { message: 'status 仅支持 published / hidden' })
  status: 'published' | 'hidden';
}
