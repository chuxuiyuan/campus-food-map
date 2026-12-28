import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

class PageQueryDto {
  @ApiPropertyOptional({ example: 1, description: '页码，默认 1' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number;

  @ApiPropertyOptional({ example: 10, description: '每页条数，默认 10，最大 50' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(50, { message: 'pageSize 最大为 50' })
  pageSize?: number;
}

export class QueryPostsDto extends PageQueryDto {
  @ApiPropertyOptional({ example: '食堂', description: '标题 / 内容关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;
}

export class AdminQueryPostsDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'published', description: '状态：published / hidden' })
  @IsOptional()
  @IsIn(['published', 'hidden'], { message: 'status 参数不正确' })
  status?: 'published' | 'hidden';

  @ApiPropertyOptional({ example: '食堂', description: '标题 / 内容 / 作者关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;

  @ApiPropertyOptional({ example: 1, description: '帖子 ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'id 必须为整数' })
  id?: number;
}

export class QueryCommentsDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 1, description: '帖子 ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'postId 必须为整数' })
  postId?: number;

  @ApiPropertyOptional({ example: 'published', description: '状态：published / hidden' })
  @IsOptional()
  @IsIn(['published', 'hidden'], { message: 'status 参数不正确' })
  status?: 'published' | 'hidden';

  @ApiPropertyOptional({ example: '好吃', description: '评论内容 / 作者关键词' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;
}

export class QueryPollsDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 1, description: '按帖子 ID 筛选' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'postId 必须为整数' })
  postId?: number;
}

export class QueryReportsDto extends PageQueryDto {
  @ApiPropertyOptional({ example: 'pending', description: '处理状态：pending / resolved / rejected' })
  @IsOptional()
  @IsIn(['pending', 'resolved', 'rejected'], { message: 'status 参数不正确' })
  status?: 'pending' | 'resolved' | 'rejected';

  @ApiPropertyOptional({ example: 'post', description: '举报对象类型：post / comment' })
  @IsOptional()
  @IsIn(['post', 'comment'], { message: 'targetType 参数不正确' })
  targetType?: 'post' | 'comment';
}

export class UpdateReportStatusDto {
  @ApiPropertyOptional({ example: 'resolved', description: '处理结果：resolved / rejected' })
  @IsIn(['resolved', 'rejected'], { message: '处理状态只能是 resolved 或 rejected' })
  status: 'resolved' | 'rejected';
}
