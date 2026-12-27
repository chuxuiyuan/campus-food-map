import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: 'your-current-password', description: '原密码' })
  @IsString()
  @IsNotEmpty({ message: '请输入原密码' })
  oldPassword: string;

  @ApiProperty({ example: 'NewPassword123', description: '新密码：至少 8 位且包含字母与数字' })
  @IsString()
  @MinLength(8, { message: '新密码至少 8 位' })
  @MaxLength(64, { message: '新密码不能超过 64 位' })
  @Matches(/^(?=.*[A-Za-z])(?=.*\d)/, {
    message: '新密码需同时包含字母与数字',
  })
  newPassword: string;
}
