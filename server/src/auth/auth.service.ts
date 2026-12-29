import {
  BadRequestException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { AccountStatusInfo, AccountStatusService } from '../accounts/account-status.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { Profile, serializeProfile } from '../profiles/entities/profile.entity';
import { ProfilesService } from '../profiles/profiles.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { SupabaseAuthService, SupabaseSessionResult } from './supabase-auth.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private readonly supabaseAuth: SupabaseAuthService,
    private readonly profilesService: ProfilesService,
    private readonly accountStatus: AccountStatusService,
  ) {}

  private serializeSession(
    session: SupabaseSessionResult,
    profile: Profile,
    email: string,
    status?: AccountStatusInfo,
  ) {
    return {
      session: {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        expiresIn: session.expiresIn,
        expiresAt: session.expiresAt,
        tokenType: session.tokenType,
      },
      user: this.serializeUser(profile, email, status),
    };
  }

  private serializeUser(profile: Profile, email: string, status?: AccountStatusInfo) {
    return {
      ...serializeProfile(profile),
      email: email || '',
      status: status?.status || 'active',
      accountStatus: status?.status || 'active',
      ratingAllowed: status?.ratingAllowed ?? true,
      canRate: status?.ratingAllowed ?? true,
      mutedUntil: status?.mutedUntil || null,
    };
  }

  async register(dto: RegisterDto) {
    const emailPrefix = String(dto.email || '').split('@')[0]?.trim() || '';
    const defaultNickname = (dto.nickname || emailPrefix || '新同学').slice(0, 20);
    const result = await this.supabaseAuth.signUp({
      email: dto.email,
      password: dto.password,
      nickname: defaultNickname,
    });
    if (result.requiresEmailConfirmation || !result.accessToken || !result.user) {
      return {
        requiresEmailConfirmation: true,
        email: dto.email,
        message: '注册成功，请前往邮箱完成验证后登录',
      };
    }
    const profile = await this.profilesService.ensureProfile({
      id: result.user.id,
      email: result.user.email || dto.email,
      nickname: dto.nickname || result.user.nickname || defaultNickname,
    });
    await this.profilesService.touchLastLogin(profile.id);
    const status = await this.accountStatus.getStatus(profile.id);
    return {
      requiresEmailConfirmation: false,
      ...this.serializeSession(
        result as SupabaseSessionResult,
        profile,
        result.user.email || dto.email,
        status,
      ),
    };
  }

  async login(dto: LoginDto) {
    const session = await this.supabaseAuth.signInWithPassword(dto.email, dto.password);
    if (!session.accessToken || !session.user.id) {
      throw new UnauthorizedException('邮箱或密码错误');
    }
    const profile = await this.profilesService.ensureProfile({
      id: session.user.id,
      email: session.user.email || dto.email,
      nickname: session.user.nickname,
      avatarUrl: session.user.avatarUrl,
    });
    await this.accountStatus.assertCanLogin(profile.id);
    await this.profilesService.touchLastLogin(profile.id);
    const status = await this.accountStatus.getStatus(profile.id);
    return this.serializeSession(session, profile, session.user.email || dto.email, status);
  }

  async refresh(refreshToken: string) {
    const session = await this.supabaseAuth.refreshSession(refreshToken);
    if (!session.accessToken || !session.user.id) {
      throw new UnauthorizedException('登录已过期，请重新登录');
    }
    const profile = await this.profilesService.ensureProfile({
      id: session.user.id,
      email: session.user.email,
      nickname: session.user.nickname,
      avatarUrl: session.user.avatarUrl,
    });
    await this.accountStatus.assertCanLogin(profile.id);
    const status = await this.accountStatus.getStatus(profile.id);
    return this.serializeSession(session, profile, session.user.email, status);
  }

  async logout(accessToken: string) {
    if (accessToken) {
      try {
        await this.supabaseAuth.signOut(accessToken);
      } catch (error) {
        // 云端会话已失效或网络异常时仍允许客户端清理本地登录状态
        this.logger.warn(`Supabase 退出登录调用失败：${(error as Error).message}`);
      }
    }
    return { loggedOut: true };
  }

  async profile(user: AuthUser) {
    const profile = await this.profilesService.ensureProfile({
      id: user.id,
      email: user.email,
      nickname: user.nickname,
      avatarUrl: user.avatarUrl,
    });
    const status = await this.accountStatus.getStatus(profile.id);
    return this.serializeUser(profile, user.email, status);
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    if (dto.nickname === undefined && dto.avatarUrl === undefined) {
      throw new BadRequestException('请填写要修改的昵称或头像');
    }
    await this.profilesService.ensureProfile({ id: user.id, email: user.email });
    const updated = await this.profilesService.update(user.id, {
      nickname: dto.nickname,
      avatarUrl: dto.avatarUrl,
    });
    if (!updated) throw new UnauthorizedException('账号不存在或已失效');
    const status = await this.accountStatus.getStatus(updated.id);
    return this.serializeUser(updated, user.email, status);
  }

  async changePassword(user: AuthUser, accessToken: string, dto: ChangePasswordDto) {
    if (!user.email) throw new BadRequestException('当前账号缺少邮箱，无法修改密码');
    if (dto.oldPassword === dto.newPassword) {
      throw new BadRequestException('新密码不能与原密码相同');
    }
    // 通过重新校验原密码确认身份，再由 Supabase Auth 保存新密码
    await this.supabaseAuth.signInWithPassword(user.email, dto.oldPassword);
    await this.supabaseAuth.updateUser(accessToken, { password: dto.newPassword });
    try {
      await this.supabaseAuth.signOut(accessToken);
    } catch {
      // 密码已更新，旧会话注销失败不影响结果
    }
    return { changed: true };
  }
}
