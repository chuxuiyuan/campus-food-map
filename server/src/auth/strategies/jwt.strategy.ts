import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Repository } from 'typeorm';
import { Admin } from '../../admins/entities/admin.entity';
import { resolveJwtSecret } from '../../common/config/jwt-secret';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    @InjectRepository(Admin) private readonly adminRepository: Repository<Admin>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: resolveJwtSecret(config),
    });
  }

  async validate(payload: { sub: number; username: string; role: string }) {
    if (!payload || !payload.sub) {
      throw new UnauthorizedException('未登录或登录已过期');
    }
    const admin = await this.adminRepository.findOne({ where: { id: payload.sub } });
    if (!admin) {
      throw new UnauthorizedException('账号不存在或已失效');
    }
    return { id: admin.id, username: admin.username, role: admin.role };
  }
}
