import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { Admin } from '../admins/entities/admin.entity';

/**
 * 首次启动时检查是否已有管理员；没有则使用环境变量创建默认管理员。
 * 不在 SQL / 代码中写死密码哈希，密码由 ADMIN_PASSWORD 提供并以 bcrypt 存储。
 */
@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger('AdminBootstrap');

  constructor(
    @InjectRepository(Admin)
    private readonly adminRepository: Repository<Admin>,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const existing = await this.adminRepository.count();
      if (existing > 0) {
        this.logger.log(`已存在 ${existing} 个管理员，跳过默认管理员创建`);
        return;
      }

      const username = (
        this.configService.get<string>('ADMIN_USERNAME') || 'admin'
      ).trim();
      const password = (
        this.configService.get<string>('ADMIN_PASSWORD') || ''
      ).trim();

      if (!password) {
        this.logger.warn(
          '未配置 ADMIN_PASSWORD，跳过默认管理员创建；请在环境变量中设置后重启服务',
        );
        return;
      }
      if (
        password.length < 8 ||
        password.length > 64 ||
        !/(?=.*[A-Za-z])(?=.*\d)/.test(password)
      ) {
        this.logger.error(
          'ADMIN_PASSWORD 不符合要求（8–64 位，且同时包含字母与数字），跳过默认管理员创建',
        );
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      await this.adminRepository.save(
        this.adminRepository.create({
          username: username || 'admin',
          passwordHash,
          role: 'super_admin',
        }),
      );
      this.logger.log(
        `首次启动：已创建默认管理员 ${username || 'admin'}（super_admin，密码以 bcrypt 哈希保存）`,
      );
    } catch (error) {
      this.logger.error(
        `检查/创建默认管理员失败（请确认已在 Supabase 执行建表 SQL 或迁移）：${(error as Error).message}`,
      );
    }
  }
}
