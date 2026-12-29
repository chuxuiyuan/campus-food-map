import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../social/notifications.service';
import {
  AdminUsersQueryDto,
  BatchDeleteUsersDto,
  DeleteUserDto,
  UserMuteDto,
  UserRatingPermissionDto,
  UserRelationListQueryDto,
} from './dto/admin-users.dto';

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async list(query: AdminUsersQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const params: any[] = [];
    const conditions: string[] = [];

    const keyword = (query.keyword || query.search || '').trim();
    if (keyword) {
      params.push(`%${keyword}%`);
      const idx = params.length;
      conditions.push(`(p.id::text ILIKE $${idx} OR COALESCE(p.nickname, '') ILIKE $${idx})`);
    }

    if (query.status) {
      params.push(query.status);
      const idx = params.length;
      if (query.status === 'active') {
        conditions.push(
          `(COALESCE(s.status, 'active') = 'active' OR (s.status = 'muted' AND s.muted_until IS NOT NULL AND s.muted_until <= NOW()))`,
        );
      } else if (query.status === 'muted') {
        conditions.push(
          `(s.status = 'muted' AND (s.muted_until IS NULL OR s.muted_until > NOW()))`,
        );
      } else {
        conditions.push(`s.status = $${idx}`);
      }
    }

    const from =
      query.createdFrom || query.dateFrom || query.startDate || query.registeredFrom;
    if (from && String(from).trim()) {
      const value = String(from).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        params.push(`${value}T00:00:00+08:00`);
        conditions.push(`p.created_at >= $${params.length}::timestamptz`);
      } else {
        params.push(value);
        conditions.push(`p.created_at >= $${params.length}::timestamptz`);
      }
    }
    const to = query.createdTo || query.dateTo || query.endDate || query.registeredTo;
    if (to && String(to).trim()) {
      const value = String(to).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        params.push(new Date(new Date(`${value}T00:00:00+08:00`).getTime() + 24 * 3600 * 1000).toISOString());
        conditions.push(`p.created_at < $${params.length}::timestamptz`);
      } else {
        params.push(value);
        conditions.push(`p.created_at <= $${params.length}::timestamptz`);
      }
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const baseSelect = `
      SELECT p.id, p.nickname, COALESCE(p.avatar_url, '') AS "avatarUrl", p.role,
             COALESCE(p.is_test_account, FALSE) AS "isTestAccount",
             p.created_at AS "createdAt", p.last_login_at AS "lastLoginAt",
             COALESCE(s.status, 'active') AS raw_status,
             COALESCE(s.rating_allowed, p.can_rate, TRUE) AS rating_allowed,
             s.muted_until AS "mutedUntil",
             COALESCE(s.reason, '') AS reason,
             s.updated_by AS "updatedBy", s.updated_at AS "statusUpdatedAt",
             (SELECT COUNT(*)::int FROM posts po WHERE po.user_id = p.id) AS "postCount",
             (SELECT COUNT(*)::int FROM post_comments pc WHERE pc.user_id = p.id) AS "commentCount",
             (SELECT COUNT(*)::int FROM shop_ratings sr WHERE sr.user_id = p.id) AS "ratingCount",
             (SELECT COUNT(*)::int FROM reports rp WHERE rp.reporter_id = p.id) AS "reportCount",
             (SELECT COUNT(*)::int FROM admin_operation_logs l
               WHERE l.target_type = 'user' AND l.target_id = p.id::text) AS "violationCount"
      FROM profiles p
      LEFT JOIN user_admin_status s ON s.user_id = p.id
    `;
    const rows = await this.dataSource.query(
      `${baseSelect} ${where}
       ORDER BY p.created_at DESC, p.id ASC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM profiles p
       LEFT JOIN user_admin_status s ON s.user_id = p.id
       ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeUser(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async detail(id: string) {
    return this.getOne(id);
  }

  private async getOne(id: string) {
    const rows = await this.dataSource.query(
      `SELECT p.id, p.nickname, COALESCE(p.avatar_url, '') AS "avatarUrl", p.role,
              COALESCE(p.is_test_account, FALSE) AS "isTestAccount",
              p.created_at AS "createdAt", p.last_login_at AS "lastLoginAt",
              COALESCE(s.status, 'active') AS raw_status,
              COALESCE(s.rating_allowed, p.can_rate, TRUE) AS rating_allowed,
              s.muted_until AS "mutedUntil",
              COALESCE(s.reason, '') AS reason,
              s.updated_by AS "updatedBy", s.updated_at AS "statusUpdatedAt",
              (SELECT COUNT(*)::int FROM posts po WHERE po.user_id = p.id) AS "postCount",
              (SELECT COUNT(*)::int FROM post_comments pc WHERE pc.user_id = p.id) AS "commentCount",
              (SELECT COUNT(*)::int FROM shop_ratings sr WHERE sr.user_id = p.id) AS "ratingCount",
              (SELECT COUNT(*)::int FROM reports rp WHERE rp.reporter_id = p.id) AS "reportCount",
              (SELECT COUNT(*)::int FROM admin_operation_logs l
                WHERE l.target_type = 'user' AND l.target_id = p.id::text) AS "violationCount"
       FROM profiles p
       LEFT JOIN user_admin_status s ON s.user_id = p.id
       WHERE p.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('用户不存在');
    return this.serializeUser(rows[0]);
  }

  private async assertUserExists(id: string) {
    const rows = await this.dataSource.query(`SELECT id FROM profiles WHERE id = $1 LIMIT 1`, [id]);
    if (!rows.length) throw new NotFoundException('用户不存在');
  }

  async userPosts(id: string, query: UserRelationListQueryDto) {
    await this.assertUserExists(id);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const rows = await this.dataSource.query(
      `SELECT p.id, p.title, p.content, p.category, p.images, p.status,
              p.is_pinned AS "isPinned", p.is_featured AS "isFeatured",
              p.pin_expires_at AS "pinExpiresAt", p.created_at AS "createdAt",
              p.updated_at AS "updatedAt"
       FROM posts p WHERE p.user_id = $1
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM posts WHERE user_id = $1`,
      [id],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        title: row.title || '',
        content: row.content || '',
        category: row.category || '',
        images: row.images || [],
        status: row.status,
        isPinned: Boolean(row.isPinned),
        isFeatured: Boolean(row.isFeatured),
        pinExpiresAt: row.pinExpiresAt || null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async userComments(id: string, query: UserRelationListQueryDto) {
    await this.assertUserExists(id);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id AS "postId", COALESCE(p.title, '') AS "postTitle",
              c.content, c.parent_id AS "parentId", c.status, c.created_at AS "createdAt"
       FROM post_comments c
       LEFT JOIN posts p ON p.id = c.post_id
       WHERE c.user_id = $1
       ORDER BY c.created_at DESC, c.id DESC
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM post_comments WHERE user_id = $1`,
      [id],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        postId: Number(row.postId),
        postTitle: row.postTitle || '',
        content: row.content || '',
        parentId: row.parentId === null || row.parentId === undefined ? null : Number(row.parentId),
        status: row.status,
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async userRatings(id: string, query: UserRelationListQueryDto) {
    await this.assertUserExists(id);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", COALESCE(s.name, '') AS "shopName",
              r.score, COALESCE(r.review, '') AS review, r.status,
              COALESCE(r.hidden_reason, '') AS "hiddenReason",
              r.handled_by AS "handledBy", r.handled_at AS "handledAt",
              r.created_at AS "createdAt", r.updated_at AS "updatedAt"
       FROM shop_ratings r
       LEFT JOIN shops s ON s.id = r.shop_id
       WHERE r.user_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM shop_ratings WHERE user_id = $1`,
      [id],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        shopId: Number(row.shopId),
        shopName: row.shopName || '',
        score: Number(row.score),
        review: row.review || '',
        status: row.status,
        hiddenReason: row.hiddenReason || '',
        handledBy: row.handledBy || null,
        handledAt: row.handledAt || null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async userReports(id: string, query: UserRelationListQueryDto) {
    await this.assertUserExists(id);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const rows = await this.dataSource.query(
      `SELECT r.id, r.target_type AS "targetType", r.target_id AS "targetId",
              r.reason, r.status, r.created_at AS "createdAt",
              r.handled_at AS "handledAt", r.handled_by AS "handledBy",
              COALESCE(hp.nickname, '') AS "handlerNickname"
       FROM reports r
       LEFT JOIN profiles hp ON hp.id = r.handled_by
       WHERE r.reporter_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM reports WHERE reporter_id = $1`,
      [id],
    );
    const total = Number(countRows[0]?.total || 0);
    const list = await Promise.all(
      rows.map(async (row: any) => ({
        id: Number(row.id),
        targetType: row.targetType,
        targetId: Number(row.targetId),
        target: await this.describeReportTarget(row.targetType, Number(row.targetId)),
        reason: row.reason || '',
        status: row.status,
        createdAt: row.createdAt,
        handledAt: row.handledAt || null,
        handledBy: row.handledBy || null,
        handlerNickname: row.handlerNickname || '',
      })),
    );
    return {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private async describeReportTarget(targetType: string, targetId: number) {
    if (targetType === 'post') {
      const rows = await this.dataSource.query(
        `SELECT id, title, LEFT(content, 300) AS content, status FROM posts WHERE id = $1 LIMIT 1`,
        [targetId],
      );
      if (!rows.length) return { type: 'post', id: targetId, title: '帖子已删除', content: '', status: 'deleted' };
      return {
        type: 'post',
        id: targetId,
        title: rows[0].title || '',
        content: rows[0].content || '',
        status: rows[0].status,
      };
    }
    if (targetType === 'comment') {
      const rows = await this.dataSource.query(
        `SELECT id, post_id AS "postId", LEFT(content, 300) AS content, status FROM post_comments WHERE id = $1 LIMIT 1`,
        [targetId],
      );
      if (!rows.length) return { type: 'comment', id: targetId, title: '评论已删除', content: '', status: 'deleted' };
      return {
        type: 'comment',
        id: targetId,
        title: `帖子 #${rows[0].postId} 的评论`,
        content: rows[0].content || '',
        status: rows[0].status,
        postId: Number(rows[0].postId),
      };
    }
    if (targetType === 'rating') {
      const rows = await this.dataSource.query(
        `SELECT r.id, r.score, COALESCE(r.review, '') AS review, r.status,
                r.shop_id AS "shopId", COALESCE(s.name, '') AS "shopName"
         FROM shop_ratings r LEFT JOIN shops s ON s.id = r.shop_id
         WHERE r.id = $1 LIMIT 1`,
        [targetId],
      );
      if (!rows.length) return { type: 'rating', id: targetId, title: '评分已删除', content: '', status: 'deleted' };
      return {
        type: 'rating',
        id: targetId,
        title: `${rows[0].shopName || '店铺'} 的评分`,
        content: rows[0].review || `评分 ${Number(rows[0].score).toFixed(1)} 星`,
        status: rows[0].status,
        score: Number(rows[0].score),
        shopId: Number(rows[0].shopId),
        shopName: rows[0].shopName || '',
      };
    }
    return {
      type: 'message',
      id: targetId,
      title: '私信',
      content: '（私信内容仅双方可见，管理员不可查看）',
      status: 'hidden',
    };
  }

  async userAudit(id: string, query: UserRelationListQueryDto) {
    await this.assertUserExists(id);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const offset = (page - 1) * pageSize;
    const unionSql = `
      SELECT 'operation_log' AS source, o.id, o.action, o.target_type, o.target_id,
             o.reason, NULL::numeric AS old_score, NULL::numeric AS new_score,
             NULL::int AS shop_id, ''::text AS shop_name,
             o.admin_id AS admin_id, 'admin'::text AS admin_role,
             COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS admin_name,
             o.created_at
      FROM admin_operation_logs o
      LEFT JOIN profiles p ON p.id = o.admin_id
      WHERE (o.target_type = 'user' AND o.target_id = $1)
         OR (o.target_type = 'post' AND o.target_id IN (
           SELECT po.id::text FROM posts po WHERE po.user_id = $2::uuid
         ))
      UNION ALL
      SELECT 'rating_audit' AS source, a.id, a.action, 'rating' AS target_type,
             COALESCE(a.rating_id::text, a.shop_id::text) AS target_id,
             a.reason, a.old_score, a.new_score, a.shop_id,
             COALESCE(s.name, '') AS shop_name,
             a.operator_id AS admin_id, a.operator_role AS admin_role,
             COALESCE(NULLIF(btrim(ap.nickname), ''), '管理员') AS admin_name,
             a.created_at
      FROM shop_rating_audit a
      LEFT JOIN profiles ap ON ap.id = a.operator_id
      LEFT JOIN shops s ON s.id = a.shop_id
      WHERE a.rating_id IN (SELECT sr.id FROM shop_ratings sr WHERE sr.user_id = $2::uuid)
        AND a.action IN ('hide', 'delete', 'restore')
    `;
    const rows = await this.dataSource.query(
      `SELECT * FROM (${unionSql}) logs
       ORDER BY created_at DESC, id DESC
       LIMIT $3 OFFSET $4`,
      [id, id, pageSize, offset],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM (${unionSql}) logs`,
      [id, id],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        source: row.source,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        reason: row.reason || '',
        oldScore: row.old_score === null || row.old_score === undefined ? null : Number(row.old_score),
        newScore: row.new_score === null || row.new_score === undefined ? null : Number(row.new_score),
        shopId: row.shop_id === null || row.shop_id === undefined ? null : Number(row.shop_id),
        shopName: row.shop_name || '',
        adminId: row.admin_id || null,
        adminRole: row.admin_role || 'admin',
        adminName: row.admin_name || '管理员',
        createdAt: row.created_at,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async setRatingPermission(id: string, dto: UserRatingPermissionDto, adminId: string) {
    await this.assertUserExists(id);
    const reason = this.requireReason(dto.reason);
    let allowed: boolean;
    if (dto.ratingAllowed !== undefined) allowed = dto.ratingAllowed;
    else if (dto.canRate !== undefined) allowed = dto.canRate;
    else if (dto.allowed !== undefined) allowed = dto.allowed;
    else throw new BadRequestException('请指定评分权限状态（ratingAllowed / canRate）');

    await this.dataSource.query(
      `INSERT INTO user_admin_status (user_id, status, rating_allowed, reason, updated_by, updated_at)
       VALUES ($1, 'active', $2, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         rating_allowed = EXCLUDED.rating_allowed,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, allowed, reason, adminId],
    );
    await this.dataSource.query(`UPDATE profiles SET can_rate = $1 WHERE id = $2`, [allowed, id]);
    await this.auditService.logOperation({
      adminId,
      action: allowed ? 'unrestrict_rating' : 'restrict_rating',
      targetType: 'user',
      targetId: id,
      reason,
    });
    if (!allowed) {
      await this.notifyPenalty(
        id,
        'rating_restricted',
        '评分权限受限',
        `你的账号评分权限已被限制，原因：${reason}`,
        reason,
      );
    }
    return { ...(await this.getOne(id)), canRate: allowed, ratingAllowed: allowed };
  }

  async mute(id: string, dto: UserMuteDto, adminId: string) {
    await this.assertUserExists(id);
    const reason = this.requireReason(dto.reason);
    let mutedUntil: Date | null = null;
    const rawUntil = dto.mutedUntil || dto.expiresAt;
    if (rawUntil) {
      const parsed = new Date(rawUntil);
      if (Number.isNaN(parsed.getTime())) {
        throw new BadRequestException('禁言截止时间格式不正确');
      }
      if (parsed.getTime() <= Date.now()) {
        throw new BadRequestException('禁言截止时间必须晚于当前时间');
      }
      mutedUntil = parsed;
    } else if (dto.durationHours !== undefined) {
      mutedUntil = new Date(Date.now() + Number(dto.durationHours) * 3600 * 1000);
    } else if (dto.durationDays !== undefined) {
      mutedUntil = new Date(Date.now() + Number(dto.durationDays) * 24 * 3600 * 1000);
    }

    await this.dataSource.query(
      `INSERT INTO user_admin_status (user_id, status, rating_allowed, muted_until, reason, updated_by, updated_at)
       VALUES ($1, 'muted', TRUE, $2, $3, $4, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         status = 'muted',
         muted_until = EXCLUDED.muted_until,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, mutedUntil ? mutedUntil.toISOString() : null, reason, adminId],
    );
    await this.auditService.logOperation({
      adminId,
      action: 'user_mute',
      targetType: 'user',
      targetId: id,
      reason,
    });
    await this.notifyPenalty(
      id,
      'mute',
      '账号已被禁言',
      `你的账号已被禁言${mutedUntil ? `至 ${mutedUntil.toISOString()}` : ''}，原因：${reason}`,
      reason,
    );
    return this.getOne(id);
  }

  async unmute(id: string, reasonRaw: string | undefined, adminId: string) {
    await this.assertUserExists(id);
    const reason = this.requireReason(reasonRaw);
    await this.dataSource.query(
      `INSERT INTO user_admin_status (user_id, status, rating_allowed, muted_until, reason, updated_by, updated_at)
       VALUES ($1, 'active', TRUE, NULL, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         status = CASE WHEN user_admin_status.status = 'banned' THEN 'banned' ELSE 'active' END,
         muted_until = NULL,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, reason, adminId],
    );
    await this.auditService.logOperation({
      adminId,
      action: 'user_unmute',
      targetType: 'user',
      targetId: id,
      reason,
    });
    return this.getOne(id);
  }

  async ban(id: string, reasonRaw: string | undefined, adminId: string) {
    await this.assertUserExists(id);
    const reason = this.requireReason(reasonRaw);
    await this.dataSource.query(
      `INSERT INTO user_admin_status (user_id, status, rating_allowed, muted_until, reason, updated_by, updated_at)
       VALUES ($1, 'banned', TRUE, NULL, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         status = 'banned',
         muted_until = NULL,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, reason, adminId],
    );
    await this.auditService.logOperation({
      adminId,
      action: 'user_ban',
      targetType: 'user',
      targetId: id,
      reason,
    });
    await this.notifyPenalty(id, 'ban', '账号已被封禁', `你的账号已被封禁，原因：${reason}`, reason);
    return this.getOne(id);
  }

  async unban(id: string, reasonRaw: string | undefined, adminId: string) {
    await this.assertUserExists(id);
    const reason = this.requireReason(reasonRaw);
    await this.dataSource.query(
      `INSERT INTO user_admin_status (user_id, status, rating_allowed, muted_until, reason, updated_by, updated_at)
       VALUES ($1, 'active', TRUE, NULL, $2, $3, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         status = 'active',
         muted_until = NULL,
         reason = EXCLUDED.reason,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [id, reason, adminId],
    );
    await this.auditService.logOperation({
      adminId,
      action: 'user_unban',
      targetType: 'user',
      targetId: id,
      reason,
    });
    return this.getOne(id);
  }

  /** 账号处罚站内短信：不可被用户关闭；相同处理与原因不重复发送 */
  private async notifyPenalty(
    userId: string,
    action: string,
    title: string,
    content: string,
    reason = '',
  ) {
    try {
      const reasonKey = Buffer.from(reason || '').toString('base64').slice(0, 80);
      await this.notificationsService.create({
        userId,
        type: 'account_penalty',
        title,
        content,
        relatedType: 'user',
        relatedUuid: userId,
        extra: {
          action,
          itemType: 'account_penalty',
          itemTypeLabel: '账号处罚',
          status: action,
          result: title,
          reason,
          relatedLabel: '账号',
          detailPath: '',
          detailLabel: '',
        },
        eventKey: `account_penalty:${action}:${userId}:${reasonKey}`,
      });
    } catch {
      // 通知失败不影响处罚结果
    }
  }

  /* ───────────────────────── 测试账号标记与物理删除 ───────────────────────── */

  async markTestAccount(
    id: string,
    isTestAccount: boolean,
    reason: string | undefined,
    adminId: string,
  ) {
    const rows = await this.dataSource.query(
      `SELECT id, nickname, role FROM profiles WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('用户不存在');
    const role = rows[0].role || 'user';
    if (role === 'admin' || role === 'super_admin') {
      throw new BadRequestException('管理员账号禁止标记为测试账号');
    }
    const note = String(reason || '').trim().slice(0, 500)
      || (isTestAccount ? '标记为测试账号' : '取消测试账号标记');
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE profiles SET is_test_account = $2 WHERE id = $1`,
        [id, Boolean(isTestAccount)],
      );
      await manager.query(
        `INSERT INTO admin_operation_logs (admin_id, action, target_type, target_id, reason)
         VALUES ($1, $2, 'user', $3, $4)`,
        [adminId, isTestAccount ? 'user_mark_test' : 'user_unmark_test', id, note],
      );
    });
    return this.getOne(id);
  }

  async getDeleteImpact(id: string) {
    return this.buildDeleteImpact(this.dataSource, id);
  }

  private async buildDeleteImpact(executor: any, id: string) {
    const profileRows = await executor.query(
      `SELECT p.id, p.nickname, COALESCE(p.avatar_url, '') AS "avatarUrl", p.role,
              COALESCE(p.is_test_account, FALSE) AS "isTestAccount",
              p.created_at AS "createdAt", p.last_login_at AS "lastLoginAt",
              COALESCE(s.status, 'active') AS raw_status
       FROM profiles p
       LEFT JOIN user_admin_status s ON s.user_id = p.id
       WHERE p.id = $1 LIMIT 1`,
      [id],
    );
    if (!profileRows.length) throw new NotFoundException('用户不存在');
    const p = profileRows[0];
    const countRows = await executor.query(
      `SELECT
         (SELECT COUNT(*)::int FROM posts WHERE user_id = $1 OR author_id = $1) AS posts,
         (SELECT COUNT(*)::int FROM posts WHERE (user_id = $1 OR author_id = $1) AND status = 'published') AS "publishedPosts",
         (SELECT COUNT(*)::int FROM post_comments
           WHERE user_id = $1 OR author_id = $1
              OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)) AS comments,
         (SELECT COUNT(*)::int FROM post_comments
           WHERE (user_id = $1 OR author_id = $1) AND status = 'published') AS "publishedComments",
         (SELECT COUNT(*)::int FROM shop_ratings WHERE user_id = $1) AS ratings,
         (SELECT COUNT(*)::int FROM shop_ratings WHERE user_id = $1 AND status = 'active') AS "activeRatings",
         (SELECT COUNT(*)::int FROM post_likes WHERE user_id = $1) AS likes,
         (SELECT COUNT(*)::int FROM favorites WHERE user_id = $1) AS favorites,
         (SELECT COUNT(*)::int FROM notifications WHERE user_id = $1) AS notifications,
         (SELECT COUNT(*)::int FROM notification_settings WHERE user_id = $1) AS "notificationSettings",
         (SELECT COUNT(*)::int FROM reports WHERE reporter_id = $1) AS reports,
         (SELECT COUNT(*)::int FROM reports r
           WHERE (r.target_type = 'post' AND r.target_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1))
              OR (r.target_type = 'comment' AND r.target_id IN (SELECT id FROM post_comments WHERE user_id = $1 OR author_id = $1))
              OR (r.target_type = 'rating' AND r.target_id IN (SELECT id FROM shop_ratings WHERE user_id = $1))
              OR (r.target_type = 'message' AND r.target_id IN (
                SELECT m.id FROM messages m
                WHERE m.sender_id = $1
                   OR m.conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)
              ))
         ) AS "reportsAgainst",
         (SELECT COUNT(*)::int FROM messages
           WHERE sender_id = $1
              OR conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)) AS messages,
         (SELECT COUNT(DISTINCT conversation_id)::int FROM conversation_participants WHERE user_id = $1) AS conversations,
         (SELECT COUNT(*)::int FROM user_follows WHERE follower_id = $1 OR following_id = $1) AS follows,
         (SELECT COUNT(*)::int FROM shop_claims WHERE applicant_id = $1) AS claims,
         (SELECT COUNT(*)::int FROM shops WHERE submitted_by = $1) AS "submittedShops",
         (SELECT COUNT(*)::int FROM polls WHERE user_id = $1) AS polls,
         (SELECT COUNT(*)::int FROM rating_appeals WHERE user_id = $1) AS "ratingAppeals"`,
      [id],
    );
    const raw = countRows[0] || {};
    const counts = {
      posts: Number(raw.posts || 0),
      publishedPosts: Number(raw.publishedPosts || 0),
      comments: Number(raw.comments || 0),
      publishedComments: Number(raw.publishedComments || 0),
      ratings: Number(raw.ratings || 0),
      activeRatings: Number(raw.activeRatings || 0),
      likes: Number(raw.likes || 0),
      favorites: Number(raw.favorites || 0),
      notifications: Number(raw.notifications || 0),
      notificationSettings: Number(raw.notificationSettings || 0),
      reports: Number(raw.reports || 0),
      reportsAgainst: Number(raw.reportsAgainst || 0),
      messages: Number(raw.messages || 0),
      conversations: Number(raw.conversations || 0),
      follows: Number(raw.follows || 0),
      claims: Number(raw.claims || 0),
      submittedShops: Number(raw.submittedShops || 0),
      polls: Number(raw.polls || 0),
      ratingAppeals: Number(raw.ratingAppeals || 0),
    };
    const role = p.role || 'user';
    const isAdminRole = role === 'admin' || role === 'super_admin';
    const status = p.raw_status === 'banned' ? 'banned' : p.raw_status === 'muted' ? 'muted' : 'active';
    const formalParts: string[] = [];
    if (counts.publishedPosts > 0) formalParts.push(`已发布帖子 ${counts.publishedPosts}`);
    if (counts.publishedComments > 0) formalParts.push(`已发布评论 ${counts.publishedComments}`);
    if (counts.activeRatings > 0) formalParts.push(`有效评分 ${counts.activeRatings}`);
    if (counts.submittedShops > 0) formalParts.push(`提交店铺 ${counts.submittedShops}`);
    let blockReason = '';
    if (isAdminRole) {
      blockReason = '管理员账号禁止删除';
    } else if (!p.isTestAccount) {
      blockReason = '正式用户不可物理删除，请使用停用或注销';
    } else if (formalParts.length) {
      blockReason = `账号存在正式内容（${formalParts.join('、')}），请使用停用或注销`;
    }
    const canDelete = !blockReason;
    return {
      user: {
        id: p.id,
        nickname: p.nickname || '未设置昵称',
        avatarUrl: p.avatarUrl || '',
        role,
        roleLabel: isAdminRole ? '管理员' : '普通用户',
        isTestAccount: Boolean(p.isTestAccount),
        status,
        statusLabel: status === 'banned' ? '已封禁' : status === 'muted' ? '已禁言' : '正常',
        createdAt: p.createdAt,
        lastLoginAt: p.lastLoginAt || null,
      },
      counts,
      formalContent: {
        size: formalParts.length,
        items: formalParts,
      },
      canDelete,
      blockReason,
      backupNote: '删除前将自动备份账号资料与关联数据，删除后不可恢复',
    };
  }

  private async requireDeleteReady(executor: any, id: string) {
    const impact = await this.buildDeleteImpact(executor, id);
    if (!impact.canDelete) {
      throw new BadRequestException(impact.blockReason || '该账号不允许物理删除');
    }
    return impact;
  }

  async deleteTestAccount(
    adminId: string,
    adminRole: string,
    id: string,
    dto: DeleteUserDto,
  ) {
    const reason = this.requireReason(dto?.reason);
    if (dto?.confirm !== true) {
      throw new BadRequestException('请二次确认后再删除测试账号');
    }
    const result = await this.dataSource.transaction(async (manager) => {
      const outcome = await this.deleteTestAccountInTransaction(manager, adminId, id, reason, 'single');
      return outcome;
    });
    try {
      await this.auditService.logOperation({
        adminId,
        action: 'user_delete_test',
        targetType: 'user',
        targetId: id,
        reason: `[${adminRole || 'admin'}] 物理删除测试账号（single）：${reason}`,
      });
    } catch {
      // 删除记录已写入 account_deletion_logs
    }
    return result;
  }

  async batchDeleteTestAccounts(
    adminId: string,
    adminRole: string,
    dto: BatchDeleteUsersDto,
  ) {
    const reason = this.requireReason(dto?.reason);
    if (dto?.confirm !== true) {
      throw new BadRequestException('请二次确认后再批量删除测试账号');
    }
    const ids = Array.from(new Set((dto.userIds || []).map((item) => String(item))));
    if (!ids.length) throw new BadRequestException('请选择要删除的测试账号');
    const results = await this.dataSource.transaction(async (manager) => {
      // 先完整校验每个账号，任一不满足条件则整批不删除，避免部分删除
      for (const id of ids) {
        await this.requireDeleteReady(manager, id);
      }
      const list: any[] = [];
      for (const id of ids) {
        const outcome = await this.deleteTestAccountInTransaction(manager, adminId, id, reason, 'batch');
        list.push(outcome);
      }
      return list;
    });
    for (const item of results) {
      try {
        await this.auditService.logOperation({
          adminId,
          action: 'user_delete_test',
          targetType: 'user',
          targetId: item.userId,
          reason: `[${adminRole || 'admin'}] 物理删除测试账号（batch）：${reason}`,
        });
      } catch {
        // ignore
      }
    }
    return {
      deletedCount: results.length,
      results,
      mode: 'batch',
    };
  }

  private async deleteTestAccountInTransaction(
    manager: any,
    adminId: string,
    id: string,
    reason: string,
    mode: 'single' | 'batch',
  ) {
    // 锁定账号行，防止并发修改
    await manager.query(`SELECT id FROM profiles WHERE id = $1 FOR UPDATE`, [id]);
    const impact = await this.requireDeleteReady(manager, id);
    const user = impact.user;

    // 1) 记录删除审计（不包含邮箱、手机号、密码或登录凭证）
    const logRows = await manager.query(
      `INSERT INTO account_deletion_logs
         (admin_id, target_user_id, target_nickname, target_role, mode, reason, impact, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
       RETURNING id, created_at`,
      [
        adminId,
        id,
        user.nickname,
        user.role,
        mode,
        reason,
        JSON.stringify({
          counts: impact.counts,
          formalContent: impact.formalContent,
          canDelete: impact.canDelete,
        }),
      ],
    );
    const logId = Number(logRows[0].id);

    // 2) 删除前备份关联数据（快照保存在仅后端可读的备份表）
    const snapshot = await this.collectUserSnapshot(manager, id);
    const backupRows = await manager.query(
      `INSERT INTO account_deletion_backups (log_id, target_user_id, snapshot, created_at)
       VALUES ($1, $2, $3::jsonb, NOW())
       RETURNING id`,
      [logId, id, JSON.stringify(snapshot)],
    );
    const backupId = Number(backupRows[0].id);

    // 3) 事务内清理账号关联数据（保留店铺、榜单与平台正式评价）
    await manager.query(
      `DELETE FROM reports
       WHERE reporter_id = $1
          OR (target_type = 'post' AND target_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1))
          OR (target_type = 'comment' AND target_id IN (
            SELECT id FROM post_comments
            WHERE user_id = $1 OR author_id = $1
               OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)
          ))
          OR (target_type = 'rating' AND target_id IN (SELECT id FROM shop_ratings WHERE user_id = $1))
          OR (target_type = 'message' AND target_id IN (
            SELECT m.id FROM messages m
            WHERE m.sender_id = $1
               OR m.conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)
          ))`,
      [id],
    );
    await manager.query(`DELETE FROM rating_appeals WHERE user_id = $1`, [id]);
    await manager.query(
      `DELETE FROM post_likes
       WHERE user_id = $1
          OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)`,
      [id],
    );
    await manager.query(
      `DELETE FROM post_comments
       WHERE user_id = $1 OR author_id = $1
          OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)`,
      [id],
    );
    await manager.query(`DELETE FROM posts WHERE user_id = $1 OR author_id = $1`, [id]);
    await manager.query(`DELETE FROM shop_ratings WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM favorites WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM notifications WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM notification_settings WHERE user_id = $1`, [id]);
    await manager.query(
      `DELETE FROM messages
       WHERE sender_id = $1
          OR conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)`,
      [id],
    );
    await manager.query(
      `DELETE FROM conversations
       WHERE id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)`,
      [id],
    );
    await manager.query(
      `DELETE FROM conversation_participants
       WHERE user_id = $1
          OR conversation_id NOT IN (SELECT id FROM conversations)`,
      [id],
    );
    await manager.query(
      `DELETE FROM user_follows WHERE follower_id = $1 OR following_id = $1`,
      [id],
    );
    await manager.query(`DELETE FROM shop_claims WHERE applicant_id = $1`, [id]);
    await manager.query(`DELETE FROM poll_reports WHERE reporter_id = $1`, [id]);
    await manager.query(`DELETE FROM poll_votes WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM polls WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM vote_records WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM votes WHERE user_id = $1`, [id]);
    await manager.query(`DELETE FROM user_admin_status WHERE user_id = $1`, [id]);

    // 4) 物理删除登录账号（若数据库包含 Supabase auth.users）与账号资料
    const authTable = await manager.query(`SELECT to_regclass('auth.users') AS reg`);
    if (authTable[0]?.reg) {
      await manager.query(`DELETE FROM auth.users WHERE id = $1`, [id]);
    }
    await manager.query(`DELETE FROM profiles WHERE id = $1`, [id]);

    return {
      deleted: true,
      userId: id,
      nickname: user.nickname,
      role: user.role,
      isTestAccount: true,
      mode,
      backupId,
      logId,
      counts: impact.counts,
      deletedAt: logRows[0].created_at,
    };
  }

  private async collectUserSnapshot(manager: any, id: string) {
    const q = async (sql: string) => manager.query(sql, [id]);
    const authTable = await manager.query(`SELECT to_regclass('auth.users') AS reg`);
    const authUser = authTable[0]?.reg
      ? await manager.query(`SELECT * FROM auth.users WHERE id = $1`, [id])
      : [];
    return {
      exportedAt: new Date().toISOString(),
      userId: id,
      authUser,
      profile: await q(`SELECT * FROM profiles WHERE id = $1`),
      userAdminStatus: await q(`SELECT * FROM user_admin_status WHERE user_id = $1`),
      posts: await q(`SELECT * FROM posts WHERE user_id = $1 OR author_id = $1`),
      postComments: await q(
        `SELECT * FROM post_comments
         WHERE user_id = $1 OR author_id = $1
            OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)`,
      ),
      postLikes: await q(
        `SELECT * FROM post_likes
         WHERE user_id = $1 OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)`,
      ),
      shopRatings: await q(`SELECT * FROM shop_ratings WHERE user_id = $1`),
      ratingAppeals: await q(`SELECT * FROM rating_appeals WHERE user_id = $1`),
      favorites: await q(`SELECT * FROM favorites WHERE user_id = $1`),
      notifications: await q(`SELECT * FROM notifications WHERE user_id = $1`),
      notificationSettings: await q(`SELECT * FROM notification_settings WHERE user_id = $1`),
      reports: await q(
        `SELECT * FROM reports
         WHERE reporter_id = $1
            OR (target_type = 'post' AND target_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1))
            OR (target_type = 'comment' AND target_id IN (
              SELECT id FROM post_comments
              WHERE user_id = $1 OR author_id = $1
                 OR post_id IN (SELECT id FROM posts WHERE user_id = $1 OR author_id = $1)
            ))
            OR (target_type = 'rating' AND target_id IN (SELECT id FROM shop_ratings WHERE user_id = $1))
            OR (target_type = 'message' AND target_id IN (
              SELECT m.id FROM messages m
              WHERE m.sender_id = $1
                 OR m.conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)
            ))`,
      ),
      conversations: await q(
        `SELECT * FROM conversations
         WHERE id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)`,
      ),
      conversationParticipants: await q(
        `SELECT * FROM conversation_participants
         WHERE user_id = $1
            OR conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)`,
      ),
      messages: await q(
        `SELECT * FROM messages
         WHERE sender_id = $1
            OR conversation_id IN (SELECT conversation_id FROM conversation_participants WHERE user_id = $1)`,
      ),
      follows: await q(`SELECT * FROM user_follows WHERE follower_id = $1 OR following_id = $1`),
      shopClaims: await q(`SELECT * FROM shop_claims WHERE applicant_id = $1`),
      votes: await q(`SELECT * FROM votes WHERE user_id = $1`),
      voteRecords: await q(`SELECT * FROM vote_records WHERE user_id = $1`),
      polls: await q(`SELECT * FROM polls WHERE user_id = $1`),
      pollVotes: await q(`SELECT * FROM poll_votes WHERE user_id = $1`),
      pollReports: await q(`SELECT * FROM poll_reports WHERE reporter_id = $1`),
    };
  }

  async listDeletionLogs(query: UserRelationListQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const rows = await this.dataSource.query(
      `SELECT l.id, l.admin_id AS "adminId",
              COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS "adminNickname",
              l.target_user_id AS "targetUserId", l.target_nickname AS "targetNickname",
              l.target_role AS "targetRole", l.mode, l.reason, l.impact,
              l.created_at AS "createdAt"
       FROM account_deletion_logs l
       LEFT JOIN profiles p ON p.id = l.admin_id
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT $1 OFFSET $2`,
      [pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM account_deletion_logs`,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        adminId: row.adminId || null,
        adminNickname: row.adminNickname || '管理员',
        targetUserId: row.targetUserId,
        targetNickname: row.targetNickname || '测试账号',
        targetRole: row.targetRole || 'user',
        mode: row.mode,
        reason: row.reason || '',
        impact: typeof row.impact === 'string' ? JSON.parse(row.impact) : row.impact || {},
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private requireReason(raw: string | undefined): string {
    const reason = String(raw || '').trim();
    if (!reason) throw new BadRequestException('必须填写操作原因');
    if (reason.length > 500) throw new BadRequestException('原因最多 500 个字符');
    return reason;
  }

  private serializeUser(row: any) {
    const rawStatus = row.raw_status || 'active';
    const mutedUntil = row.mutedUntil || null;
    const mutedExpired = mutedUntil ? new Date(mutedUntil).getTime() <= Date.now() : false;
    const status = rawStatus === 'banned' ? 'banned' : rawStatus === 'muted' && !mutedExpired ? 'muted' : 'active';
    const ratingAllowed = row.rating_allowed !== false;
    const stats = {
      postCount: Number(row.postCount || 0),
      commentCount: Number(row.commentCount || 0),
      ratingCount: Number(row.ratingCount || 0),
      reportCount: Number(row.reportCount || 0),
      violationCount: Number(row.violationCount || 0),
    };
    return {
      id: row.id,
      userId: row.id,
      nickname: row.nickname || '未设置昵称',
      avatarUrl: row.avatarUrl || '',
      role: row.role || 'user',
      isTestAccount: Boolean(row.isTestAccount),
      createdAt: row.createdAt,
      lastLoginAt: row.lastLoginAt || null,
      status,
      accountStatus: status,
      ratingAllowed,
      canRate: ratingAllowed,
      mutedUntil: status === 'active' ? null : mutedUntil,
      reason: row.reason || '',
      updatedBy: row.updatedBy || null,
      updatedAt: row.statusUpdatedAt || null,
      ...stats,
      stats,
    };
  }
}
