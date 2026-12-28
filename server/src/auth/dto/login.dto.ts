import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length } from 'class-validator';

const trim = ({ value }: { value: any }) =>
  typeof value === 'string' ? value.trim() : value;

export class LoginDto {
  @ApiProperty({ example: 'student@campus.edu', description: '邮箱' })
  @Transform(trim)
  @IsEmail({}, { message: '请输入正确的邮箱地址' })
  email: string;

  @ApiProperty({ example: 'Campus123', description: '密码' })
  @IsString({ message: '密码必须为字符串' })
  @Length(1, 128, { message: '请输入密码' })
  password: string;
}
