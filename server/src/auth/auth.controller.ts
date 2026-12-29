import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../common/decorators/public.decorator';
import {
  AuthUser,
  CurrentAccessToken,
  CurrentUser,
} from '../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiTags('账号认证（Supabase Auth）')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(200)
  @Throttle({ default: { limit: Number(process.env.AUTH_THROTTLE_LIMIT || 10), ttl: 60000 } })
  @ApiOperation({
    summary: '邮箱密码注册普通用户',
    description:
      '由 Supabase Auth 创建邮箱账号（角色固定为 user，不开放管理员注册）；若项目开启邮箱验证则返回 requiresEmailConfirmation=true。',
  })
  @ApiBadRequestResponse({ description: '参数或密码强度不合规（code=400）' })
  @ApiConflictResponse({ description: '邮箱已注册（code=409）' })
  @ApiTooManyRequestsResponse({ description: '操作过于频繁（code=429）' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: Number(process.env.AUTH_THROTTLE_LIMIT || 10), ttl: 60000 } })
  @ApiOperation({
    summary: '邮箱密码登录（用户与管理员共用）',
    description:
      '调用 Supabase Auth 校验邮箱与密码，返回 accessToken / refreshToken 与 profiles 用户信息（含 role）。管理员角色以数据库 profiles.role 为准。',
  })
  @ApiUnauthorizedResponse({ description: '邮箱或密码错误 / 邮箱未验证（code=401）' })
  @ApiTooManyRequestsResponse({ description: '登录尝试过于频繁（code=429）' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: Number(process.env.AUTH_THROTTLE_LIMIT || 10) * 3, ttl: 60000 } })
  @ApiOperation({
    summary: '刷新登录会话',
    description: '使用 Supabase Auth 的 refreshToken 换取新的 accessToken 与 refreshToken。',
  })
  @ApiUnauthorizedResponse({ description: 'refreshToken 无效或已过期（code=401）' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '退出登录（撤销云端会话）',
    description: '调用 Supabase Auth 注销当前会话，客户端同时清理本地登录状态。',
  })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  logout(@CurrentAccessToken() token: string) {
    return this.authService.logout(token);
  }

  @Get('profile')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '当前登录用户资料（需 Supabase JWT）',
    description:
      '校验 Supabase access token 后返回 profiles 中的昵称、头像、角色（user / admin / super_admin）与邮箱。',
  })
  @ApiUnauthorizedResponse({ description: '未登录、凭证无效或已过期（code=401）' })
  profile(@CurrentUser() user: AuthUser) {
    return this.authService.profile(user);
  }

  @Patch('profile')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '修改当前用户昵称 / 头像（需 Supabase JWT）',
    description: '仅允许修改 profiles.nickname 与 avatar_url；角色不可由用户修改。',
  })
  @ApiBadRequestResponse({ description: '参数校验失败（code=400）' })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user, dto);
  }

  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { limit: Number(process.env.AUTH_THROTTLE_LIMIT || 10), ttl: 60000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: '修改密码（需 Supabase JWT）',
    description:
      '先校验原密码，再交由 Supabase Auth 更新密码并注销旧会话；新密码需 8–64 位且同时包含字母与数字。',
  })
  @ApiBadRequestResponse({ description: '原密码错误或新密码不合规（code=400）' })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  changePassword(
    @CurrentUser() user: AuthUser,
    @CurrentAccessToken() token: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, token, dto);
  }
}
