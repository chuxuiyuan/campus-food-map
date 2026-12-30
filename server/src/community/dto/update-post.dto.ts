import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class UpdatePostDto {
  @ApiPropertyOptional({ example: '二食堂新窗口测评（更新）', description: '帖子标题（1–120 字）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '标题必须为字符串' })
  @MinLength(1, { message: '标题不能为空' })
  @MaxLength(120, { message: '标题最多 120 个字' })
  title?: string;

  @ApiPropertyOptional({ example: '补充：出餐速度很快。', description: '帖子内容（1–5000 字）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '内容必须为字符串' })
  @MinLength(1, { message: '内容不能为空' })
  @MaxLength(5000, { message: '内容最多 5000 个字' })
  content?: string;

  @ApiPropertyOptional({ example: 1, nullable: true, description: '关联店铺 ID，传 null 可取消关联' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '店铺 ID 必须为整数' })
  @Min(1, { message: '店铺 ID 不正确' })
  shopId?: number | null;

  @ApiPropertyOptional({
    example: 'food',
    description: '社区分类：food 美食分享 / shop 店铺讨论 / help 求助',
  })
  @IsOptional()
  @IsIn(['food', 'shop', 'help'], { message: '分类只能是 food / shop / help' })
  category?: 'food' | 'shop' | 'help';

  @ApiPropertyOptional({ example: 1, description: '更换所属板块（可选，必须是启用中的板块）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '板块 ID 必须为整数' })
  @Min(1, { message: '板块 ID 不正确' })
  boardId?: number;

  @ApiPropertyOptional({ example: [], description: '帖子图片 URL 列表，最多 9 张；传 [] 可清空' })
  @IsOptional()
  @IsArray({ message: 'images 必须为数组' })
  @ArrayMaxSize(9, { message: '帖子图片最多 9 张' })
  @IsString({ each: true, message: '图片地址必须为字符串' })
  @MaxLength(500, { each: true, message: '单张图片地址最多 500 个字符' })
  images?: string[];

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
