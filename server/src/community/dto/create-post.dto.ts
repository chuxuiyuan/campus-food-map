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

export class CreatePostDto {
  @ApiProperty({ example: '二食堂新窗口测评', description: '帖子标题（1–120 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '标题必须为字符串' })
  @MinLength(1, { message: '标题不能为空' })
  @MaxLength(120, { message: '标题最多 120 个字' })
  title: string;

  @ApiProperty({ example: '今天去试了麻辣香锅，分量很足，推荐微辣。', description: '帖子内容（1–5000 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '内容必须为字符串' })
  @MinLength(1, { message: '内容不能为空' })
  @MaxLength(5000, { message: '内容最多 5000 个字' })
  content: string;

  @ApiPropertyOptional({ example: 1, description: '关联店铺 ID（可选，仅可关联已上架店铺）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '店铺 ID 必须为整数' })
  @Min(1, { message: '店铺 ID 不正确' })
  shopId?: number;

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
