import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { Admin, serializeAdmin } from '../admins/entities/admin.entity';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Admin)
    private readonly adminRepository: Repository<Admin>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: LoginDto) {
    const admin = await this.adminRepository
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('admin.username = :username', { username: dto.username })
      .getOne();

    if (!admin) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    const matched = await bcrypt.compare(dto.password, admin.passwordHash);
    if (!matched) {
      throw new UnauthorizedException('用户名或密码错误');
    }

    const payload = { sub: admin.id, username: admin.username, role: admin.role };
    const token = await this.jwtService.signAsync(payload);
    return {
      token,
      expiresIn: this.configService.get<string>('JWT_EXPIRES_IN') || '7d',
      admin: serializeAdmin(admin),
    };
  }

  async profile(adminId: number) {
    const admin = await this.adminRepository.findOne({ where: { id: adminId } });
    if (!admin) throw new UnauthorizedException('账号不存在或已失效');
    return serializeAdmin(admin);
  }

  async changePassword(adminId: number, dto: ChangePasswordDto) {
    const admin = await this.adminRepository
      .createQueryBuilder('admin')
      .addSelect('admin.passwordHash')
      .where('admin.id = :id', { id: adminId })
      .getOne();
    if (!admin) throw new UnauthorizedException('账号不存在或已失效');

    const matched = await bcrypt.compare(dto.oldPassword, admin.passwordHash);
    if (!matched) throw new BadRequestException('原密码不正确');
    if (dto.oldPassword === dto.newPassword) {
      throw new BadRequestException('新密码不能与原密码相同');
    }

    admin.passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.adminRepository.save(admin);
    return { changed: true };
  }
}
