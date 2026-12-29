import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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

export class RankingRuleConfigDto {
  @ApiPropertyOptional({ example: 1, description: '限定分类 ID（为空表示全部分类）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'categoryId 必须为整数' })
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({ example: 2, description: '最少评分人数，不足不能进入榜单' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'minRatingCount 必须为整数' })
  @Min(0)
  @Max(100000)
  minRatingCount?: number;

  @ApiPropertyOptional({ example: 10, description: '榜单显示数量（1–50）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit 必须为整数' })
  @Min(1)
  @Max(50, { message: 'limit 最大 50' })
  limit?: number;

  @ApiPropertyOptional({ example: 30, description: '时间范围（天，好评榜 / 人气榜可用）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'timeRangeDays 必须为整数' })
  @Min(1)
  @Max(3650)
  timeRangeDays?: number;

  @ApiPropertyOptional({ example: false, description: '平台测评是否计入综合分（计入时必须公开计算方式）' })
  @IsOptional()
  @IsBoolean({ message: 'includeAdminRating 必须为布尔值' })
  includeAdminRating?: boolean;

  @ApiPropertyOptional({ example: 0.7, description: '综合分中用户评分权重' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1)
  userWeight?: number;

  @ApiPropertyOptional({ example: 0.3, description: '综合分中平台测评权重' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  @Max(1)
  adminWeight?: number;

  @ApiPropertyOptional({ example: 3, description: '人气榜：收藏权重' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  favoriteWeight?: number;

  @ApiPropertyOptional({ example: 1, description: '人气榜：浏览权重' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  viewWeight?: number;

  @ApiPropertyOptional({ example: 2, description: '人气榜：评价 / 评分数量权重' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  ratingWeight?: number;

  @ApiPropertyOptional({ example: '综合分 = 学生均分 × 70% + 平台测评均分 × 30%', description: '公开计算方式' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500, { message: '计算方式说明最多 500 个字符' })
  calculationNote?: string;
}

export class CreateRankingDto {
  @ApiProperty({ example: '本周校园美食高分榜', description: '榜单标题（必填，1–100 字符）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '标题必须为字符串' })
  @Length(1, 100, { message: '榜单标题长度需为 1–100 个字符' })
  title: string;

  @ApiPropertyOptional({ example: '按学生真实评分实时计算', description: '榜单简介（可选）' })
  @IsOptional()
  @IsString()
  @MaxLength(2000, { message: '简介最多 2000 个字符' })
  description?: string;

  @ApiPropertyOptional({ example: '', description: '封面图 URL（可选）' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  coverImage?: string;

  @ApiPropertyOptional({ example: 0, description: '排序值，越大越靠前，默认 0' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'sort 必须为整数' })
  @Min(0)
  @Max(9999)
  sort?: number;

  @ApiPropertyOptional({
    example: 'draft',
    enum: ['draft', 'published', 'offline'],
    description: '状态，默认 draft；发布需满足榜单规则并至少有一家符合条件的已上架店铺',
  })
  @IsOptional()
  @IsIn(['draft', 'published', 'offline'], {
    message: 'status 仅支持 draft / published / offline',
  })
  status?: 'draft' | 'published' | 'offline';

  @ApiPropertyOptional({
    example: 'high_score',
    enum: ['high_score', 'popular', 'recent_good', 'editor_pick'],
    description: '自动榜单类型：high_score 高分榜 / popular 人气榜 / recent_good 好评榜 / editor_pick 编辑推荐榜；默认 high_score',
  })
  @IsOptional()
  @IsIn(['manual', 'high_score', 'popular', 'recent_good', 'editor_pick'], {
    message: 'type 仅支持 high_score / popular / recent_good / editor_pick',
  })
  type?: 'manual' | 'high_score' | 'popular' | 'recent_good' | 'editor_pick';

  @ApiPropertyOptional({ type: RankingRuleConfigDto, description: '榜单规则配置（分类、时间范围、最少评分人数、数量、是否计入平台测评等）' })
  @IsOptional()
  @ValidateNested()
  @Type(() => RankingRuleConfigDto)
  ruleConfig?: RankingRuleConfigDto;

  @ApiPropertyOptional({ example: 1, description: '限定分类 ID（等价于 ruleConfig.categoryId）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'categoryId 必须为整数' })
  @Min(1)
  categoryId?: number;

  @ApiPropertyOptional({ example: 2, description: '最少评分人数（等价于 ruleConfig.minRatingCount）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'minRatingCount 必须为整数' })
  @Min(0)
  minRatingCount?: number;

  @ApiPropertyOptional({ example: 10, description: '榜单数量（等价于 ruleConfig.limit）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit 必须为整数' })
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({ example: 30, description: '时间范围天数（等价于 ruleConfig.timeRangeDays）' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'timeRangeDays 必须为整数' })
  @Min(1)
  @Max(3650)
  timeRangeDays?: number;

  @ApiPropertyOptional({ example: false, description: '是否计入平台测评（等价于 ruleConfig.includeAdminRating）' })
  @IsOptional()
  @IsBoolean({ message: 'includeAdminRating 必须为布尔值' })
  includeAdminRating?: boolean;

  @ApiPropertyOptional({ example: '', description: '公开计算方式说明' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  calculationNote?: string;

  @ApiPropertyOptional({ example: '调整榜单规则', description: '操作原因（写入操作日志）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class PublishRankingDto {
  @ApiPropertyOptional({ example: '规则配置完成，发布榜单', description: '操作原因（写入操作日志）' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}
