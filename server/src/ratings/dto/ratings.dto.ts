import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trimTransform = ({ value }: { value: any }) =>
  typeof value === 'string' ? value.trim() : value;

const toIntegerScore = ({ value }: { value: any }) => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && /^[+-]?\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  return value;
};

export class SubmitRatingDto {
  @ApiProperty({ example: 4, description: '评分 1–5 的整数；前端不得提交 rating / ranking / author_name' })
  @Transform(toIntegerScore)
  @IsInt({ message: 'score 必须为 1–5 的整数' })
  @Min(1, { message: '评分范围为 1–5 的整数' })
  @Max(5, { message: '评分范围为 1–5 的整数' })
  score: number;

  @ApiPropertyOptional({ example: '分量很足，出餐快。', description: '文字评价（0–1000 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: 'review 必须为字符串' })
  @MaxLength(1000, { message: '评价最多 1000 个字符' })
  review?: string;
}

export class UpdateRatingDto {
  @ApiPropertyOptional({ example: 5, description: '评分 1–5 的整数' })
  @IsOptional()
  @Transform(toIntegerScore)
  @IsInt({ message: 'score 必须为 1–5 的整数' })
  @Min(1, { message: '评分范围为 1–5 的整数' })
  @Max(5, { message: '评分范围为 1–5 的整数' })
  score?: number;

  @ApiPropertyOptional({ example: '更新后的评价', description: '文字评价（0–1000 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: 'review 必须为字符串' })
  @MaxLength(1000, { message: '评价最多 1000 个字符' })
  review?: string;
}

export class RatingQueryDto {
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 10, description: '每页条数，最大 100' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1)
  @Max(100, { message: 'pageSize 最大 100' })
  pageSize?: number;
}

export class ReasonDto {
  @ApiProperty({ example: '疑似恶意刷分', description: '操作原因（必填，1–500 字）' })
  @Transform(trimTransform)
  @IsString({ message: 'reason 必须为字符串' })
  @IsNotEmpty({ message: '必须填写操作原因' })
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason: string;
}

export class CreateRatingAppealDto {
  @ApiProperty({ example: '评价内容真实，申请复核。', description: '申诉原因（1–500 字）' })
  @Transform(trimTransform)
  @IsString({ message: 'reason 必须为字符串' })
  @IsNotEmpty({ message: '请填写申诉原因' })
  @MaxLength(500, { message: '申诉原因最多 500 个字符' })
  reason: string;
}

export class HandleRatingAppealDto {
  @ApiProperty({ example: 'approved', description: '处理结果：approved 通过 / rejected 驳回' })
  @IsIn(['approved', 'rejected'], { message: '处理结果只能是 approved 或 rejected' })
  status: 'approved' | 'rejected';

  @ApiPropertyOptional({ example: '评价内容真实，恢复展示。', description: '处理说明 / 驳回原因（驳回必填，通过选填，0–500 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: '处理说明必须为字符串' })
  @MaxLength(500, { message: '处理说明最多 500 个字符' })
  reason?: string;
}

export class AdminRatingAppealsQueryDto extends RatingQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected'], description: '按申诉状态筛选' })
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'], { message: 'status 仅支持 pending / approved / rejected' })
  status?: 'pending' | 'approved' | 'rejected';
}

export class AdminRatingDto {
  @ApiProperty({ example: 4, description: '平台测评评分 1–5 的整数' })
  @Transform(toIntegerScore)
  @IsInt({ message: 'score 必须为 1–5 的整数' })
  @Min(1, { message: '评分范围为 1–5 的整数' })
  @Max(5, { message: '评分范围为 1–5 的整数' })
  score: number;

  @ApiPropertyOptional({ example: '编辑实地探访推荐', description: '平台测评说明（0–1000 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: 'comment 必须为字符串' })
  @MaxLength(1000, { message: '测评说明最多 1000 个字符' })
  comment?: string;

  @ApiProperty({ example: '编辑实地探访后评分', description: '操作原因（必填，1–500 字，写入审计表）' })
  @Transform(trimTransform)
  @IsString({ message: 'reason 必须为字符串' })
  @IsNotEmpty({ message: '必须填写操作原因' })
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason: string;
}

export class UpdateAdminRatingDto {
  @ApiPropertyOptional({ example: 4, description: '平台测评评分 1–5 的整数' })
  @IsOptional()
  @Transform(toIntegerScore)
  @IsInt({ message: 'score 必须为 1–5 的整数' })
  @Min(1, { message: '评分范围为 1–5 的整数' })
  @Max(5, { message: '评分范围为 1–5 的整数' })
  score?: number;

  @ApiPropertyOptional({ example: '更新说明', description: '平台测评说明（0–1000 字）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString({ message: 'comment 必须为字符串' })
  @MaxLength(1000, { message: '测评说明最多 1000 个字符' })
  comment?: string;

  @ApiProperty({ example: '更正测评评分', description: '操作原因（必填）' })
  @Transform(trimTransform)
  @IsString({ message: 'reason 必须为字符串' })
  @IsNotEmpty({ message: '必须填写操作原因' })
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason: string;
}

export class DeleteAdminRatingDto {
  @ApiPropertyOptional({ example: '编辑误操作删除', description: '操作原因（必填，可放 body 或 query）' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason?: string;
}

export class AdminRatingsQueryDto extends RatingQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'hidden', 'deleted'], description: '按状态筛选' })
  @IsOptional()
  @IsIn(['active', 'hidden', 'deleted'], { message: 'status 仅支持 active / hidden / deleted' })
  status?: 'active' | 'hidden' | 'deleted';

  @ApiPropertyOptional({ example: 1, description: '按店铺 ID 筛选' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  shopId?: number;

  @ApiPropertyOptional({ example: '刷分', description: '搜索评价内容 / 用户昵称 / 店铺名' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  minScore?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Max(5)
  maxScore?: number;
}

export class RestrictRatingDto {
  @ApiProperty({ example: false, description: '是否允许评分（false 表示限制评分权限）' })
  @IsBoolean({ message: 'canRate 必须为布尔值' })
  canRate: boolean;

  @ApiPropertyOptional({ example: '多次恶意刷分', description: '操作原因' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class OperationLogsQueryDto {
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

  @ApiPropertyOptional({ example: 'hide', description: '按操作类型筛选' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(50)
  action?: string;

  @ApiPropertyOptional({ example: 'shop_rating', description: '按实体类型筛选' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(50)
  entityType?: string;

  @ApiPropertyOptional({ example: '刷分', description: '按原因 / 操作人搜索' })
  @IsOptional()
  @Transform(trimTransform)
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
