import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCommentDto {
  @ApiProperty({ example: '同意，微辣确实刚刚好。', description: '评论内容（1–1000 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '评论内容必须为字符串' })
  @MinLength(1, { message: '评论内容不能为空' })
  @MaxLength(1000, { message: '评论内容最多 1000 个字' })
  content: string;

  @ApiPropertyOptional({ example: null, description: '父评论 ID（可选，第一版不支持多层评论）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '父评论 ID 必须为整数' })
  @Min(1, { message: '父评论 ID 不正确' })
  parentId?: number;

  @ApiPropertyOptional({
    description: '兼容字段：作者昵称由后端按当前账号 profiles.nickname 生成，传入将被忽略',
    deprecated: true,
  })
  @IsOptional()
  @IsString({ message: 'author_name 必须为字符串' })
  author_name?: string;

  @ApiPropertyOptional({
    description: '兼容字段：作者昵称由后端按当前账号 profiles.nickname 生成，传入将被忽略',
    deprecated: true,
  })
  @IsOptional()
  @IsString({ message: 'authorName 必须为字符串' })
  authorName?: string;
}
