import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ApproveShopDto {
  @ApiPropertyOptional({
    example: '信息核对无误，欢迎在校内推广。',
    description: '审核通过说明（选填，0–500 字符，将随站内短信告知提交用户）',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '审核说明必须为字符串' })
  @MaxLength(500, { message: '审核说明最多 500 个字符' })
  reviewNote?: string;
}
