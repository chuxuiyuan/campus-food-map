import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CreateDishDto } from './create-dish.dto';

export class CreateShopDto {
  @ApiProperty({ example: '一食堂黄焖鸡', description: '店铺名称' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 100, { message: '店铺名称长度需为 1–100 个字符' })
  name: string;

  @ApiProperty({ example: 1, description: '分类 ID' })
  @Type(() => Number)
  @IsInt({ message: '分类 ID 必须为整数' })
  @Min(1)
  categoryId: number;

  @ApiPropertyOptional({ example: '一食堂一楼', description: '位置' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string;

  @ApiPropertyOptional({ example: 12, description: '人均价格' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '人均价格最多两位小数' })
  @Min(0, { message: '人均价格不能小于 0' })
  @Max(999999.99, { message: '人均价格超出范围' })
  price?: number;

  @ApiPropertyOptional({ example: 4.5, description: '评分 0–5' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 }, { message: '评分最多一位小数' })
  @Min(0, { message: '评分不能小于 0' })
  @Max(5, { message: '评分不能大于 5' })
  rating?: number;

  @ApiPropertyOptional({ example: '10:00-20:00', description: '营业时间' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  businessHours?: string;

  @ApiPropertyOptional({ example: ['下饭', '鸡肉'], description: '标签数组', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: '标签最多 20 个' })
  @IsString({ each: true, message: '标签必须为字符串' })
  @MaxLength(20, { each: true, message: '单个标签最多 20 个字符' })
  tags?: string[];

  @ApiPropertyOptional({ example: '分量比较足', description: '简介' })
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '简介最多 2000 个字符' })
  description?: string;

  @ApiPropertyOptional({ example: '/uploads/202612/xxx.jpg', description: '封面图片 URL' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;

  @ApiPropertyOptional({
    example: 'pending',
    enum: ['pending', 'published', 'offline'],
    description: '状态，默认 pending（待审核）',
  })
  @IsOptional()
  @IsIn(['pending', 'published', 'offline'], {
    message: 'status 仅支持 pending / published / offline',
  })
  status?: 'pending' | 'published' | 'offline';

  @ApiPropertyOptional({ type: [CreateDishDto], description: '菜品列表（传入则整体替换）' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100, { message: '菜品最多 100 个' })
  @ValidateNested({ each: true })
  @Type(() => CreateDishDto)
  dishes?: CreateDishDto[];
}
