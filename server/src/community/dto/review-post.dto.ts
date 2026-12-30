import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewPostDto {
  @ApiProperty({ example: 'approve', description: '审核动作：approve 通过 / reject 驳回' })
  @IsIn(['approve', 'reject'], { message: '审核动作只能是 approve 或 reject' })
  action: 'approve' | 'reject';

  @ApiPropertyOptional({ example: '内容合规，予以发布', description: '审核说明：驳回必填（≤300 字），通过可选' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '审核说明必须为字符串' })
  @MaxLength(300, { message: '审核说明最多 300 个字符' })
  reason?: string;
}
