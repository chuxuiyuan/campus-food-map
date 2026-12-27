import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { Public } from '../common/decorators/public.decorator';
import { AuthAdmin, CurrentAdmin } from '../common/decorators/current-admin.decorator';

@ApiTags('认证')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: '管理员登录，返回 JWT 与管理员信息',
    description:
      '校验用户名与 bcrypt 密码哈希；成功后返回 token（默认 7 天有效）与管理员公开信息，绝不返回 password_hash。管理后台不开放注册。',
  })
  @ApiUnauthorizedResponse({ description: '用户名或密码错误（code=401）' })
  @ApiBadRequestResponse({ description: '参数校验失败（code=400）' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '当前登录管理员信息（需 JWT）',
    description: '通过 Authorization: Bearer <token> 获取当前管理员公开信息，不返回密码哈希。',
  })
  @ApiUnauthorizedResponse({ description: '未登录、Token 无效或已过期（code=401）' })
  profile(@CurrentAdmin() admin: AuthAdmin) {
    return this.authService.profile(admin.id);
  }

  @Post('change-password')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '修改当前管理员密码（需 JWT）',
    description:
      '校验原密码后以 bcrypt 重新哈希保存新密码；新密码需 8–64 位且同时包含字母与数字。修改成功后请使用新密码重新登录。',
  })
  @ApiBadRequestResponse({ description: '原密码错误或新密码不合规（code=400）' })
  @ApiUnauthorizedResponse({ description: '未登录或 Token 失效（code=401）' })
  changePassword(@CurrentAdmin() admin: AuthAdmin, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(admin.id, dto);
  }
}
