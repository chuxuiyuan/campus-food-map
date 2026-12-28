import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ description: '当前密码（用于校验身份）' })
  @IsString({ message: '原密码必须为字符串' })
  oldPassword: string;

  @ApiProperty({ description: '新密码（8–64 位，且同时包含字母与数字）' })
  @IsString({ message: '新密码必须为字符串' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).{8,64}$/, {
    message: '新密码需 8–64 位，且同时包含字母与数字',
  })
  newPassword: string;
}
