import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreatePollDto {
  @ApiProperty({ example: '这周去二食堂吃哪家？', description: '投票标题（1–200 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '投票标题必须为字符串' })
  @MinLength(1, { message: '投票标题不能为空' })
  @MaxLength(200, { message: '投票标题最多 200 个字' })
  title: string;

  @ApiPropertyOptional({ example: 1, description: '关联帖子 ID（可选，传入时只能是自己的已发布帖子）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '帖子 ID 必须为整数' })
  @Min(1, { message: '帖子 ID 不正确' })
  postId?: number;

  @ApiProperty({
    example: ['麻辣香锅', '黄焖鸡', '螺蛳粉'],
    description: '投票选项（2–10 个，每项 1–200 字，支持字符串或 { text }）',
    type: [String],
  })
  @IsArray({ message: '投票选项必须为数组' })
  @ArrayMinSize(2, { message: '投票至少需要 2 个选项' })
  @ArrayMaxSize(10, { message: '投票最多支持 10 个选项' })
  options: Array<string | { text?: string; label?: string }>;
}
