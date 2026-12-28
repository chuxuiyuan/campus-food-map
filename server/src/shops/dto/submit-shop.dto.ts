import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: any }) =>
  typeof value === 'string' ? value.trim() : value;

const trimToUndefined = ({ value }: { value: any }) => {
  if (typeof value !== 'string') return value;
  const next = value.trim();
  return next === '' ? undefined : next;
};

/**
 * 用户端上传店铺（公开接口）：
 * 不需要登录；新店铺固定 pending，等待管理员审核。
 * 多余字段（如 status / rating / source / reviewNote）会被全局 ValidationPipe 拒绝。
 */
export class SubmitShopDto {
  @ApiProperty({
    example: 'd_abc123456789',
    description: '匿名设备标识（8–64 位字母、数字、下划线或连字符），用于提交频率限制与「我的提交记录」',
  })
  @IsString({ message: '设备标识必须为字符串' })
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: '设备标识格式不正确' })
  deviceId: string;

  @ApiProperty({ example: '一食堂黄焖鸡', description: '店铺名称（1–100 字符）' })
  @Transform(trim)
  @IsString({ message: '店铺名称必须为字符串' })
  @Length(1, 100, { message: '店铺名称长度需为 1–100 个字符' })
  name: string;

  @ApiProperty({ example: 1, description: '分类 ID（必须是启用中的分类）' })
  @Type(() => Number)
  @IsInt({ message: '请选择店铺分类' })
  @Min(1, { message: '请选择店铺分类' })
  categoryId: number;

  @ApiProperty({ example: '一食堂一楼 3 号窗口', description: '位置（1–200 字符）' })
  @Transform(trim)
  @IsString({ message: '位置必须为字符串' })
  @Length(1, 200, { message: '请填写位置（1–200 个字符）' })
  location: string;

  @ApiPropertyOptional({ example: 12, description: '人均价格（元），不填默认 0' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '人均价格最多两位小数' })
  @Min(0, { message: '人均价格不能小于 0' })
  @Max(999999.99, { message: '人均价格超出范围' })
  price?: number;

  @ApiPropertyOptional({ example: '10:00-20:00', description: '营业时间（最多 100 字符）' })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '营业时间必须为字符串' })
  @MaxLength(100, { message: '营业时间最多 100 个字符' })
  businessHours?: string;

  @ApiPropertyOptional({ example: '现炒现做，分量足。', description: '简介（最多 500 字符）' })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '简介必须为字符串' })
  @MaxLength(500, { message: '简介最多 500 个字符' })
  description?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/shop.jpg',
    description: '封面图片 URL（https://、http:// 或 /uploads/ 开头，最多 500 字符）',
  })
  @Transform(trimToUndefined)
  @IsOptional()
  @IsString({ message: '图片地址必须为字符串' })
  @MaxLength(500, { message: '图片地址最多 500 个字符' })
  @Matches(/^(https?:\/\/|\/uploads\/)/i, {
    message: '图片地址需以 https://、http:// 或 /uploads/ 开头',
  })
  imageUrl?: string;
}
