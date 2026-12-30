import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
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

const trim = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim() : value);

export class CreateBoardDto {
  @ApiProperty({ example: '食堂测评', description: '板块名称（1–20 字，不可重名）' })
  @Transform(trim)
  @IsString({ message: '板块名称必须为字符串' })
  @MinLength(1, { message: '板块名称不能为空' })
  @MaxLength(20, { message: '板块名称最多 20 个字' })
  name: string;

  @ApiPropertyOptional({ example: '各食堂窗口的真实测评与踩雷记录', description: '板块简介（≤200 字）' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '板块简介必须为字符串' })
  @MaxLength(200, { message: '板块简介最多 200 个字符' })
  description?: string;

  @ApiPropertyOptional({ example: 'bowl', description: '线性图标名称（前端 cf-icon 已支持的名称）' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '图标名称必须为字符串' })
  @MaxLength(40, { message: '图标名称最多 40 个字符' })
  icon?: string;

  @ApiPropertyOptional({ example: 1, description: '排序值，越大越靠前（0–999）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '排序值必须为整数' })
  @Min(0, { message: '排序值不能小于 0' })
  @Max(999, { message: '排序值不能大于 999' })
  sortOrder?: number;

  @ApiPropertyOptional({ example: 'active', description: '状态：active 启用 / inactive 停用' })
  @IsOptional()
  @IsIn(['active', 'inactive'], { message: '状态只能是 active 或 inactive' })
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({ example: false, description: '该板块发帖是否需要审核（预留配置）' })
  @IsOptional()
  @IsBoolean({ message: 'requireApproval 必须为布尔值' })
  requireApproval?: boolean;
}

export class UpdateBoardDto {
  @ApiPropertyOptional({ example: '食堂测评', description: '板块名称（1–20 字，不可与其他板块重名）' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '板块名称必须为字符串' })
  @MinLength(1, { message: '板块名称不能为空' })
  @MaxLength(20, { message: '板块名称最多 20 个字' })
  name?: string;

  @ApiPropertyOptional({ description: '板块简介（≤200 字）' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '板块简介必须为字符串' })
  @MaxLength(200, { message: '板块简介最多 200 个字符' })
  description?: string;

  @ApiPropertyOptional({ description: '线性图标名称' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '图标名称必须为字符串' })
  @MaxLength(40, { message: '图标名称最多 40 个字符' })
  icon?: string;

  @ApiPropertyOptional({ example: 1, description: '排序值（0–999，越大越靠前）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: '排序值必须为整数' })
  @Min(0, { message: '排序值不能小于 0' })
  @Max(999, { message: '排序值不能大于 999' })
  sortOrder?: number;

  @ApiPropertyOptional({ example: 'active', description: '状态：active 启用 / inactive 停用' })
  @IsOptional()
  @IsIn(['active', 'inactive'], { message: '状态只能是 active 或 inactive' })
  status?: 'active' | 'inactive';

  @ApiPropertyOptional({ description: '该板块发帖是否需要审核（预留配置）' })
  @IsOptional()
  @IsBoolean({ message: 'requireApproval 必须为布尔值' })
  requireApproval?: boolean;

  @ApiPropertyOptional({ description: '修改原因（改名 / 停用等敏感操作建议填写，写入操作日志）' })
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '修改原因必须为字符串' })
  @MaxLength(200, { message: '修改原因最多 200 个字符' })
  reason?: string;
}

export class ReorderBoardsDto {
  @ApiProperty({ example: [3, 1, 2], description: '按目标顺序排列的板块 ID 列表' })
  @IsArray({ message: 'ids 必须为数组' })
  @ArrayMinSize(1, { message: 'ids 不能为空' })
  @ArrayMaxSize(100, { message: '一次最多调整 100 个板块' })
  @Type(() => Number)
  @IsInt({ each: true, message: '板块 ID 必须为整数' })
  ids: number[];
}

export class DeleteBoardDto {
  @ApiProperty({ example: '板块已废弃', description: '删除原因（必填，1–200 字）' })
  @Transform(trim)
  @IsString({ message: '删除原因必须为字符串' })
  @MinLength(1, { message: '删除原因不能为空' })
  @MaxLength(200, { message: '删除原因最多 200 个字符' })
  reason: string;

  @ApiPropertyOptional({ example: true, description: '二次确认标记，必须为 true' })
  @IsOptional()
  @IsBoolean({ message: 'confirm 必须为布尔值' })
  confirm?: boolean;
}
