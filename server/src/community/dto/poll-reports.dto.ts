import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const REASON_TYPES = [
  'spam',
  'false_info',
  'violation',
  'malicious_inducement',
  'personal_attack',
  'other',
] as const;

const TARGET_TYPES = ['poll', 'option', 'post', 'comment'] as const;

export class CreatePollReportDto {
  @ApiProperty({ example: 'poll', description: '举报对象：poll 整个投票 / option 投票选项 / post 所属帖子 / comment 投票评论' })
  @IsIn(TARGET_TYPES, { message: '举报对象只能是 poll、option、post 或 comment' })
  targetType: (typeof TARGET_TYPES)[number];

  @ApiProperty({ example: 1, description: '被举报对象 ID（投票 / 选项 / 帖子 / 评论 ID）' })
  @Type(() => Number)
  @IsInt({ message: '被举报对象 ID 必须为整数' })
  @Min(1, { message: '被举报对象 ID 不正确' })
  targetId: number;

  @ApiPropertyOptional({ example: 1, description: '所属投票 ID（可选，便于校验关联关系）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '投票 ID 必须为整数' })
  @Min(1, { message: '投票 ID 不正确' })
  pollId?: number;

  @ApiProperty({ example: 'spam', description: '举报原因类型：spam / false_info / violation / malicious_inducement / personal_attack / other' })
  @IsIn(REASON_TYPES, { message: '举报原因类型不正确' })
  reasonType: (typeof REASON_TYPES)[number];

  @ApiPropertyOptional({ example: '选项描述包含广告导流', description: '举报原因补充说明；选择 other 时必填（≤500 字）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '举报说明必须为字符串' })
  @MaxLength(500, { message: '举报说明最多 500 个字符' })
  reason?: string;
}

export class QueryPollReportsDto {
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

  @ApiPropertyOptional({ example: 'pending', description: '状态：pending / accepted / resolved / rejected' })
  @IsOptional()
  @IsIn(['pending', 'accepted', 'resolved', 'rejected'], { message: '举报状态参数不正确' })
  status?: 'pending' | 'accepted' | 'resolved' | 'rejected';

  @ApiPropertyOptional({ example: 'poll', description: '举报对象类型：poll / option / post / comment' })
  @IsOptional()
  @IsIn(TARGET_TYPES, { message: '举报对象类型参数不正确' })
  targetType?: (typeof TARGET_TYPES)[number];

  @ApiPropertyOptional({ example: 1, description: '按投票 ID 筛选' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pollId 必须为整数' })
  @Min(1, { message: 'pollId 不正确' })
  pollId?: number;

  @ApiPropertyOptional({ example: '食堂', description: '关键词：投票标题 / 选项 / 帖子 / 评论 / 举报人昵称' })
  @IsOptional()
  @IsString({ message: 'keyword 必须为字符串' })
  keyword?: string;
}

export class UpdatePollReportDto {
  @ApiProperty({ example: 'rejected', description: '处理状态：accepted 受理 / rejected 驳回' })
  @IsIn(['accepted', 'rejected'], { message: '处理状态只能是 accepted 或 rejected' })
  status: 'accepted' | 'rejected';

  @ApiPropertyOptional({ example: '已核实违规', description: '处理说明 / 驳回原因：驳回必填（≤500 字）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '处理说明必须为字符串' })
  @MaxLength(500, { message: '处理说明最多 500 个字符' })
  reason?: string;
}

export class PollActionReasonDto {
  @ApiPropertyOptional({ example: '包含虚假诱导信息', description: '操作原因（隐藏 / 删除必填，恢复选填，≤500 字）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '原因必须为字符串' })
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason?: string;
}

export class DeletePollDto {
  @ApiProperty({ example: '投票包含虚假信息', description: '删除原因（必填，1–500 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '删除原因必须为字符串' })
  @MinLength(1, { message: '删除原因不能为空' })
  @MaxLength(500, { message: '删除原因最多 500 个字符' })
  reason: string;

  @ApiPropertyOptional({ example: true, description: '二次确认标记，必须为 true' })
  @IsOptional()
  @IsBoolean({ message: 'confirm 必须为布尔值' })
  confirm?: boolean;
}

export class PollDeleteImpactQueryDto {
  @ApiProperty({ example: 'poll', description: '删除目标：poll / option / post' })
  @IsIn(['poll', 'option', 'post'], { message: '删除目标只能是 poll、option 或 post' })
  targetType: 'poll' | 'option' | 'post';

  @ApiPropertyOptional({ example: 1, description: '投票 ID' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pollId 必须为整数' })
  @Min(1, { message: 'pollId 不正确' })
  pollId?: number;

  @ApiPropertyOptional({ example: 1, description: '选项 ID（targetType=option 时必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'optionId 必须为整数' })
  @Min(1, { message: 'optionId 不正确' })
  optionId?: number;

  @ApiPropertyOptional({ example: 1, description: '帖子 ID（可选）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'postId 必须为整数' })
  @Min(1, { message: 'postId 不正确' })
  postId?: number;
}
