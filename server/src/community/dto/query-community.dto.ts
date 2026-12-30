import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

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

  @ApiPropertyOptional({ example: 'food', description: '社区分类：food / shop / help' })
  @IsOptional()
  @IsIn(['food', 'shop', 'help'], { message: '分类只能是 food / shop / help' })
  category?: 'food' | 'shop' | 'help';

  @ApiPropertyOptional({ example: 'latest', description: '排序：latest 最新 / hot 热门 / recommended 推荐' })
  @IsOptional()
  @IsIn(['latest', 'hot', 'recommended'], { message: '排序只能是 latest / hot / recommended' })
  sort?: 'latest' | 'hot' | 'recommended';

  @ApiPropertyOptional({ example: 'all', description: '内容流：all 全部 / following 关注（需登录）' })
  @IsOptional()
  @IsIn(['all', 'following'], { message: 'feed 只能是 all / following' })
  feed?: 'all' | 'following';

  @ApiPropertyOptional({ example: 1, description: '按板块筛选（板块 ID）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'boardId 必须为整数' })
  @Min(1, { message: 'boardId 最小为 1' })
  boardId?: number;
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

  @ApiPropertyOptional({ example: 1, description: '按板块筛选（板块 ID）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'boardId 必须为整数' })
  @Min(1, { message: 'boardId 最小为 1' })
  boardId?: number;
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

  @ApiPropertyOptional({ example: 'post', description: '举报对象类型：post / comment / message / rating' })
  @IsOptional()
  @IsIn(['post', 'comment', 'message', 'rating'], { message: 'targetType 参数不正确' })
  targetType?: 'post' | 'comment' | 'message' | 'rating';
}

export class UpdateReportStatusDto {
  @ApiPropertyOptional({ example: 'resolved', description: '处理结果：resolved / rejected' })
  @IsIn(['resolved', 'rejected'], { message: '处理状态只能是 resolved 或 rejected' })
  status: 'resolved' | 'rejected';

  @ApiPropertyOptional({
    example: '已核实并处理违规内容',
    description: '处理说明 / 驳回原因：rejected 必填；resolved 选填（将随站内短信告知举报人）',
  })
  @IsOptional()
  @IsString({ message: '处理说明必须为字符串' })
  @MaxLength(500, { message: '处理说明最多 500 个字符' })
  reason?: string;
}

export class UpdatePostPinDto {
  @ApiPropertyOptional({ example: true, description: '是否置顶' })
  @IsBoolean({ message: 'pinned 必须为布尔值' })
  pinned: boolean;
}

export class UpdatePostFeatureDto {
  @ApiPropertyOptional({ example: true, description: '是否加精' })
  @IsBoolean({ message: 'featured 必须为布尔值' })
  featured: boolean;
}

export class PinPostDto {
  @ApiPropertyOptional({ example: true, description: '是否置顶（POST /pin 默认 true；传 false 等价取消置顶）' })
  @IsOptional()
  @IsBoolean({ message: 'pinned 必须为布尔值' })
  pinned?: boolean;

  @ApiPropertyOptional({ example: '2026-12-31T23:59:59+08:00', description: '置顶过期时间（ISO 8601，可选；不传为长期置顶）' })
  @IsOptional()
  @IsString({ message: 'expiresAt 必须为字符串' })
  expiresAt?: string;

  @ApiPropertyOptional({ description: 'expiresAt 兼容字段' })
  @IsOptional()
  @IsString({ message: 'pinExpiresAt 必须为字符串' })
  pinExpiresAt?: string;

  @ApiPropertyOptional({ example: 24, description: '置顶有效小时数（与 expiresAt 二选一）' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'expiresInHours 必须为数字' })
  @Min(0.01, { message: 'expiresInHours 必须大于 0' })
  expiresInHours?: number;

  @ApiPropertyOptional({ example: 7, description: '置顶有效天数（与 expiresAt 二选一）' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'expiresInDays 必须为数字' })
  @Min(0.01, { message: 'expiresInDays 必须大于 0' })
  expiresInDays?: number;

  @ApiPropertyOptional({ example: '重要公告置顶 7 天', description: '操作原因（写入操作日志）' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class FeaturePostDto {
  @ApiPropertyOptional({ example: true, description: '是否加精（POST /feature 默认 true）' })
  @IsOptional()
  @IsBoolean({ message: 'featured 必须为布尔值' })
  featured?: boolean;

  @ApiPropertyOptional({ example: '优质探店内容', description: '操作原因（写入操作日志）' })
  @IsOptional()
  @IsString()
  reason?: string;
}
