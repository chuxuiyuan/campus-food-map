import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({ description: 'Supabase Auth 返回的 refresh_token' })
  @IsString({ message: 'refreshToken 必须为字符串' })
  @MinLength(1, { message: 'refreshToken 不能为空' })
  @MaxLength(2048, { message: 'refreshToken 过长' })
  refreshToken: string;
}
