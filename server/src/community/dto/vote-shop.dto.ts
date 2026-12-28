import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class VoteShopDto {
  @ApiProperty({ example: 'd_lz3k9a1x7f2c9q0', description: '设备标识（8–64 位字母、数字、下划线或连字符）' })
  @IsString({ message: 'deviceId 必须为字符串' })
  @Matches(/^[A-Za-z0-9_-]{8,64}$/, { message: 'deviceId 格式不正确' })
  deviceId: string;
}
