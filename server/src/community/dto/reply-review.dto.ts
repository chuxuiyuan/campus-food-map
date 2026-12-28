import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ReplyReviewDto {
  @ApiPropertyOptional({
    example: '感谢支持，欢迎常来！',
    description: '管理员回复内容（0–300 字），传空字符串表示清除回复',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '回复内容必须为字符串' })
  @MaxLength(300, { message: '回复内容最多 300 个字' })
  reply?: string;
}
