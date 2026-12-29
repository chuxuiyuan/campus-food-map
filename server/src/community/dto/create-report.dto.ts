import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateReportDto {
  @ApiProperty({ example: 'post', description: '举报对象类型：post / comment / message / rating' })
  @IsIn(['post', 'comment', 'message', 'rating'], {
    message: '举报类型只能是 post、comment、message 或 rating',
  })
  targetType: 'post' | 'comment' | 'message' | 'rating';

  @ApiProperty({ example: 1, description: '被举报的帖子 / 评论 / 私信 / 评分 ID' })
  @Type(() => Number)
  @IsInt({ message: '举报对象 ID 必须为整数' })
  @Min(1, { message: '举报对象 ID 不正确' })
  targetId: number;

  @ApiProperty({ example: '包含广告或人身攻击', description: '举报原因（1–500 字）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '举报原因必须为字符串' })
  @MinLength(1, { message: '请填写举报原因' })
  @MaxLength(500, { message: '举报原因最多 500 个字' })
  reason: string;
}
