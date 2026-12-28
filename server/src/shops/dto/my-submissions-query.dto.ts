import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class MySubmissionsQueryDto {
  @ApiProperty({
    example: 'd_abc123456789',
    description: '匿名设备标识（8–64 位字母、数字、下划线或连字符）',
  })
  @IsString({ message: '设备标识必须为字符串' })
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: '设备标识格式不正确' })
  deviceId: string;

  @ApiPropertyOptional({ example: 1, description: '页码，默认 1' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ example: 20, description: '每页条数，默认 20，最大 50' })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1)
  @Max(50, { message: 'pageSize 最大 50' })
  pageSize?: number;
}
