import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

export type AccountStatusValue = 'active' | 'muted' | 'banned';

export interface AccountStatusInfo {
  userId: string;
  nickname: string;
  status: AccountStatusValue;
  ratingAllowed: boolean;
  canRate: boolean;
  mutedUntil: string | null;
  reason: string;
  updatedBy: string | null;
  updatedAt: string | null;
  isMuted: boolean;
  isBanned: boolean;
}

@Injectable()
export class AccountStatusService {
  constructor(private readonly dataSource: DataSource) {}

  async getStatus(userId: string): Promise<AccountStatusInfo> {
    const rows = await this.dataSource.query(
      `SELECT p.id AS "userId", COALESCE(p.nickname, '') AS nickname, p.can_rate AS "canRate",
              COALESCE(s.status, 'active') AS status,
              COALESCE(s.rating_allowed, p.can_rate, TRUE) AS "ratingAllowed",
              s.muted_until AS "mutedUntil",
              COALESCE(s.reason, '') AS reason,
              s.updated_by AS "updatedBy",
              s.updated_at AS "updatedAt"
       FROM profiles p
       LEFT JOIN user_admin_status s ON s.user_id = p.id
       WHERE p.id = $1 LIMIT 1`,
      [userId],
    );
    if (!rows.length) throw new NotFoundException('用户不存在');
    const row = rows[0];
    const mutedUntil = row.mutedUntil || null;
    const mutedExpired = mutedUntil ? new Date(mutedUntil).getTime() <= Date.now() : false;
    let status: AccountStatusValue = row.status === 'banned' ? 'banned' : row.status === 'muted' && !mutedExpired ? 'muted' : 'active';
    if (row.status === 'muted' && mutedExpired) status = 'active';
    const ratingAllowed = row.ratingAllowed !== false && row.canRate !== false;
    return {
      userId: row.userId,
      nickname: row.nickname || '',
      status,
      ratingAllowed,
      canRate: ratingAllowed,
      mutedUntil,
      reason: row.reason || '',
      updatedBy: row.updatedBy || null,
      updatedAt: row.updatedAt || null,
      isMuted: status === 'muted',
      isBanned: status === 'banned',
    };
  }

  async isBanned(userId: string): Promise<boolean> {
    if (!userId) return false;
    const rows = await this.dataSource.query(
      `SELECT status FROM user_admin_status WHERE user_id = $1 LIMIT 1`,
      [userId],
    );
    return rows.length > 0 && rows[0].status === 'banned';
  }

  async assertCanLogin(userId: string): Promise<void> {
    const info = await this.getStatus(userId);
    if (info.isBanned) {
      throw new ForbiddenException('账号已被封禁，无法登录');
    }
  }

  async assertCanWrite(userId: string, actionLabel: string): Promise<AccountStatusInfo> {
    const info = await this.getStatus(userId);
    if (info.isBanned) {
      throw new ForbiddenException(`账号已被封禁，暂时无法${actionLabel}`);
    }
    if (info.isMuted) {
      throw new ForbiddenException(`账号已被禁言，暂时无法${actionLabel}，请等待禁言结束或联系管理员`);
    }
    return info;
  }

  async assertCanRate(userId: string): Promise<AccountStatusInfo> {
    const info = await this.assertCanWrite(userId, '评分');
    if (!info.ratingAllowed) {
      throw new ForbiddenException('账号评分权限已被限制，暂不能评分或修改评分');
    }
    return info;
  }

  /** 发布内容前校验昵称，未设置昵称时提示先完善资料 */
  async requireNickname(userId: string, actionLabel: string): Promise<string> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(btrim(nickname), '') AS nickname FROM profiles WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (!rows.length) {
      throw new BadRequestException('请先在个人资料中完善昵称后再' + actionLabel);
    }
    const nickname = String(rows[0].nickname || '').trim();
    if (!nickname) {
      throw new BadRequestException('请先在个人资料中完善昵称后再' + actionLabel);
    }
    return nickname;
  }
}
