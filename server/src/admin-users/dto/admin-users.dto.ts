import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdminUsersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(100, { message: 'pageSize 最大为 100' })
  pageSize?: number;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsIn(['active', 'muted', 'banned'], { message: 'status 仅支持 active / muted / banned' })
  status?: 'active' | 'muted' | 'banned';

  @IsOptional()
  @IsString()
  createdFrom?: string;

  @IsOptional()
  @IsString()
  createdTo?: string;

  @IsOptional()
  @IsString()
  dateFrom?: string;

  @IsOptional()
  @IsString()
  dateTo?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  registeredFrom?: string;

  @IsOptional()
  @IsString()
  registeredTo?: string;
}

export class UserRelationListQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(100, { message: 'pageSize 最大为 100' })
  pageSize?: number;
}

export class UserRatingPermissionDto {
  @IsOptional()
  @IsBoolean({ message: 'ratingAllowed 必须为布尔值' })
  ratingAllowed?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'canRate 必须为布尔值' })
  canRate?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'allowed 必须为布尔值' })
  allowed?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason?: string;
}

export class UserMuteDto {
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason?: string;

  @IsOptional()
  @IsString()
  mutedUntil?: string;

  @IsOptional()
  @IsString()
  expiresAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'durationHours 必须为数字' })
  @Min(1, { message: 'durationHours 最小为 1' })
  @Max(24 * 365, { message: 'durationHours 最大为一年' })
  durationHours?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'durationDays 必须为数字' })
  @Min(1, { message: 'durationDays 最小为 1' })
  @Max(365, { message: 'durationDays 最大为 365' })
  durationDays?: number;
}

export class UserReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '原因最多 500 个字符' })
  reason?: string;
}

export class TestAccountDto {
  @IsBoolean({ message: 'isTestAccount 必须为布尔值' })
  isTestAccount: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: '说明最多 500 个字符' })
  reason?: string;
}

export class DeleteUserDto {
  @IsString({ message: '必须填写删除原因' })
  @MinLength(1, { message: '必须填写删除原因' })
  @MaxLength(500, { message: '删除原因最多 500 个字符' })
  reason: string;

  @IsOptional()
  @IsBoolean({ message: 'confirm 必须为布尔值' })
  confirm?: boolean;
}

export class BatchDeleteUsersDto {
  @IsArray({ message: 'userIds 必须为数组' })
  @ArrayMinSize(1, { message: '请选择至少一个测试账号' })
  @ArrayMaxSize(50, { message: '单次最多删除 50 个测试账号' })
  @IsUUID('all', { each: true, message: 'userIds 包含无效的用户 ID' })
  userIds: string[];

  @IsString({ message: '必须填写删除原因' })
  @MinLength(1, { message: '必须填写删除原因' })
  @MaxLength(500, { message: '删除原因最多 500 个字符' })
  reason: string;

  @IsOptional()
  @IsBoolean({ message: 'confirm 必须为布尔值' })
  confirm?: boolean;
}
