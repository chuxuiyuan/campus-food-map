import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trimTransform = ({ value }: { value: any }) =>
  typeof value === 'string' ? value.trim() : value;

export const REVIEW_ITEM_TYPES = [
  'shop',
  'dish',
  'price',
  'shop_edit',
  'report',
  'appeal',
  'poll_report',
] as const;

export type ReviewItemType = (typeof REVIEW_ITEM_TYPES)[number];

export const REVIEW_ACTIONS = [
  'approve',
  'reject',
  'approve_with_changes',
  'hide',
  'delete',
  'duplicate',
  'merge',
] as const;

export type ReviewAction = (typeof REVIEW_ACTIONS)[number];

export class ReviewQueueQueryDto {
  @ApiPropertyOptional({ enum: ['all', ...REVIEW_ITEM_TYPES], description: '审核类型，默认 all' })
  @IsOptional()
  @IsIn(['all', ...REVIEW_ITEM_TYPES], { message: 'type 不支持该审核类型' })
  type?: string;

  @ApiPropertyOptional({
    enum: ['all', 'pending', 'approved', 'rejected', 'hidden', 'deleted', 'duplicate', 'merged'],
    description: '状态，默认 pending',
  })
  @IsOptional()
  @IsIn(['all', 'pending', 'approved', 'rejected', 'hidden', 'deleted', 'duplicate', 'merged'], {
    message: 'status 不支持该状态',
  })
  status?: string;

  @ApiPropertyOptional({ example: 12, description: '按店铺 ID 筛选' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'shopId 必须为整数' })
  @Min(1)
  shopId?: number;

  @ApiPropertyOptional({ example: '小陈', description: '按提交人昵称或用户 ID 筛选' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(80)
  submitter?: string;

  @ApiPropertyOptional({ example: '2026-12-01', description: '提交时间起（含）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(32)
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31', description: '提交时间止（含）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(32)
  to?: string;

  @ApiPropertyOptional({ example: '重复', description: '搜索店铺名 / 菜品名 / 提交人昵称 / 举报原因' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class ReviewItemParamDto {
  @ApiProperty({ enum: REVIEW_ITEM_TYPES })
  @IsIn([...REVIEW_ITEM_TYPES], { message: '不支持的审核类型' })
  type: ReviewItemType;
}

export class ReviewItemActionDto {
  @ApiProperty({ enum: REVIEW_ACTIONS, description: '审核动作' })
  @IsIn([...REVIEW_ACTIONS], { message: '不支持的审核动作' })
  action: ReviewAction;

  @ApiPropertyOptional({ example: '信息不完整，请补充营业时间', description: '驳回 / 处理原因（驳回必填，≤300 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: '原因必须为字符串' })
  @MaxLength(300, { message: '原因最多 300 个字符' })
  reason?: string;

  @ApiPropertyOptional({ example: { name: '黄焖鸡', price: 16 }, description: '修改后通过时提交的字段（按类型白名单生效）' })
  @IsOptional()
  @IsObject({ message: 'payload 必须为对象' })
  payload?: Record<string, any>;

  @ApiPropertyOptional({ example: 8, description: '合并到的主记录 ID（merge 必填）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'mergedIntoId 必须为整数' })
  @Min(1)
  mergedIntoId?: number;
}

export class ReviewBatchDto {
  @ApiProperty({ enum: REVIEW_ITEM_TYPES, description: '批量操作的审核类型' })
  @IsIn([...REVIEW_ITEM_TYPES], { message: '不支持的审核类型' })
  type: ReviewItemType;

  @ApiProperty({ example: [1, 2, 3], description: '记录 ID 列表（最多 50 条）' })
  @IsArray({ message: 'ids 必须为数组' })
  @ArrayNotEmpty({ message: '请选择要处理的记录' })
  @ArrayMaxSize(50, { message: '单次批量最多 50 条' })
  @Type(() => Number)
  @IsInt({ each: true, message: 'ids 必须为整数' })
  ids: number[];

  @ApiProperty({ enum: ['approve', 'reject', 'hide', 'duplicate'], description: '批量动作' })
  @IsIn(['approve', 'reject', 'hide', 'duplicate'], { message: '不支持的批量动作' })
  action: 'approve' | 'reject' | 'hide' | 'duplicate';

  @ApiPropertyOptional({ example: '信息重复，统一驳回', description: '批量驳回必填统一原因（≤300 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(300, { message: '原因最多 300 个字符' })
  reason?: string;
}

export class SaveReviewDraftDto {
  @ApiPropertyOptional({ example: 'review_center', description: '草稿作用域，默认 review_center' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(40)
  scope?: string;

  @ApiProperty({ example: { keyword: '重复', selected: ['dish:1'] }, description: '草稿内容（JSON）' })
  @IsObject({ message: 'payload 必须为对象' })
  payload: Record<string, any>;
}

export class SubmitDishSuggestionDto {
  @ApiProperty({ example: '黄焖鸡米饭', description: '菜品名称（1–100 字）' })
  @Transform(trimTransform)
  @IsString({ message: '菜品名称必须为字符串' })
  @IsNotEmpty({ message: '请填写菜品名称' })
  @MaxLength(100, { message: '菜品名称最多 100 个字符' })
  name: string;

  @ApiPropertyOptional({ example: 16, description: '参考价格（0–10000，可选）' })
  @IsOptional()
  @Type(() => Number)
  @Min(0, { message: '价格不能为负数' })
  @Max(10000, { message: '价格不能超过 10000' })
  price?: number;

  @ApiPropertyOptional({ example: '分量足，出餐快', description: '推荐说明（0–500 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(500, { message: '推荐说明最多 500 个字符' })
  note?: string;
}

export class SubmitAvgPriceSuggestionDto {
  @ApiProperty({ example: 18, description: '建议人均金额（1–10000）' })
  @Type(() => Number)
  @Min(1, { message: '人均金额需大于 0' })
  @Max(10000, { message: '人均金额不能超过 10000' })
  amount: number;

  @ApiPropertyOptional({ example: '两个人点了三个菜共 36 元', description: '说明（0–500 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(500, { message: '说明最多 500 个字符' })
  note?: string;
}

export class SubmitShopEditDto {
  @ApiPropertyOptional({ example: { location: '三食堂二层 12 号窗口' }, description: '修改内容（仅支持名称 / 位置 / 人均 / 营业时间 / 简介 / 标签）' })
  @IsObject({ message: 'payload 必须为对象' })
  payload: Record<string, any>;

  @ApiPropertyOptional({ example: '窗口已搬到二层', description: '修改说明（0–500 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(500, { message: '说明最多 500 个字符' })
  note?: string;
}

export class NextReviewItemQueryDto {
  @ApiPropertyOptional({ enum: ['all', ...REVIEW_ITEM_TYPES] })
  @IsOptional()
  @IsIn(['all', ...REVIEW_ITEM_TYPES], { message: 'type 不支持该审核类型' })
  type?: string;

  @ApiPropertyOptional({ example: 'dish:12', description: '当前记录 key，用于定位下一条' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(40)
  currentKey?: string;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shopId?: number;
}

export class RejectReasonQueryDto {
  @ApiPropertyOptional({ enum: REVIEW_ITEM_TYPES, description: '按审核类型获取常用原因' })
  @IsOptional()
  @IsIn([...REVIEW_ITEM_TYPES], { message: '不支持的审核类型' })
  type?: ReviewItemType;
}
