import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';

export class RejectShopDto {
  @ApiProperty({ example: '店铺图片与描述不符，请补充真实门头照片后重新提交', description: '驳回原因（必填，1–500 字符）' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: '驳回原因必须为字符串' })
  @Length(1, 500, { message: '请填写驳回原因（1–500 个字符）' })
  reviewNote: string;
}
