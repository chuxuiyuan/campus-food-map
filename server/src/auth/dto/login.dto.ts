import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'admin', description: '管理员账号' })
  @IsString({ message: '用户名格式不正确' })
  @IsNotEmpty({ message: '请输入用户名' })
  @MaxLength(50, { message: '用户名长度不能超过 50 位' })
  username: string;

  @ApiProperty({ example: 'your-password', description: '管理员密码（由 ADMIN_PASSWORD 配置，切勿写入源码）' })
  @IsString({ message: '密码格式不正确' })
  @IsNotEmpty({ message: '请输入密码' })
  @MaxLength(100, { message: '密码长度不能超过 100 位' })
  password: string;
}
