import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  AdminNotificationsQueryDto,
  NotificationsQueryDto,
  PublishAnnouncementDto,
  UpdateNotificationSettingsDto,
} from './dto/social.dto';
import { RealtimeService } from './realtime.service';

export interface CreateNotificationInput {
  userId: string;
  type: string;
  title: string;
  content: string;
  relatedType?: string | null;
  relatedId?: number | null;
  relatedUuid?: string | null;
  extra?: Record<string, any>;
  eventKey?: string | null;
}

/** 仅互动消息允许用户关闭；站内短信与账号处罚等必要消息始终送达 */
const SETTING_COLUMN_BY_TYPE: Record<string, string> = {
  comment: 'comment_enabled',
  like: 'like_enabled',
  reply: 'reply_enabled',
  follow: 'follow_enabled',
  follow_post: 'follow_enabled',
};

const INTERACTION_TYPES = ['comment', 'like', 'reply', 'follow', 'follow_post'];

const SYSTEM_TYPES = [
  'shop_review',
  'merchant_claim',
  'shop_claim',
  'report_result',
  'rating_review',
  'rating_moderation',
  'rating_appeal',
  'poll_report_result',
  'post_review',
  'suggestion_review',
  'account_penalty',
  'announcement',
];

const SYSTEM_TYPE_LABELS: Record<string, string> = {
  shop_review: '店铺上传',
  merchant_claim: '商家认领',
  shop_claim: '商家认领',
  report_result: '举报处理',
  rating_review: '评价处理',
  rating_moderation: '评价处理',
  rating_appeal: '评价申诉',
  poll_report_result: '投票举报',
  post_review: '帖子审核',
  suggestion_review: '内容审核',
  account_penalty: '账号处罚',
  announcement: '社区公告',
};

const INTERACTION_TYPE_LABELS: Record<string, string> = {
  comment: '评论',
  like: '点赞',
  reply: '回复',
  follow: '关注',
  follow_post: '关注',
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly realtime: RealtimeService,
  ) {}

  async list(userId: string, query: NotificationsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [userId];
    let where = 'WHERE user_id = $1';
    if (query.unreadOnly) {
      where += ' AND is_read = FALSE';
    }
    if (query.group === 'interaction') {
      params.push(INTERACTION_TYPES);
      where += ` AND type = ANY($${params.length}::text[])`;
    } else if (query.group === 'system') {
      params.push(SYSTEM_TYPES);
      where += ` AND type = ANY($${params.length}::text[])`;
    }
    if (query.type && query.type.trim()) {
      params.push(query.type.trim());
      where += ` AND type = $${params.length}`;
    }
    const rows = await this.dataSource.query(
      `SELECT id, user_id AS "userId", type, title, content,
              related_type AS "relatedType", related_id AS "relatedId",
              related_uuid AS "relatedUuid", extra,
              is_read AS "isRead", read_at AS "readAt", created_at AS "createdAt"
       FROM notifications
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM notifications ${where}`,
      params,
    );
    const unread = await this.unreadCount(userId);
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeNotification(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      unreadCount: unread.unreadCount,
      notificationUnreadCount: unread.notificationUnreadCount,
      messageUnreadCount: unread.messageUnreadCount,
      totalUnreadCount: unread.totalUnreadCount,
    };
  }

  /** 未读数量：通知未读（含互动 / 站内短信）+ 私信未读；均以服务端数据库计算结果为准 */
  async unreadCount(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM notifications
           WHERE user_id = $1 AND is_read = FALSE) AS "notificationUnreadCount",
         (SELECT COUNT(*)::int FROM notifications
           WHERE user_id = $1 AND is_read = FALSE AND type = ANY($2::text[])) AS "interactionUnreadCount",
         (SELECT COUNT(*)::int FROM notifications
           WHERE user_id = $1 AND is_read = FALSE AND type = ANY($3::text[])) AS "systemUnreadCount",
         (SELECT COUNT(*)::int FROM messages m
           JOIN conversation_participants cp
             ON cp.conversation_id = m.conversation_id AND cp.user_id = $1
           WHERE m.sender_id <> $1 AND m.is_read = FALSE) AS "messageUnreadCount"`,
      [userId, INTERACTION_TYPES, SYSTEM_TYPES],
    );
    const notificationUnreadCount = Number(rows[0]?.notificationUnreadCount || 0);
    const messageUnreadCount = Number(rows[0]?.messageUnreadCount || 0);
    const interactionUnreadCount = Number(rows[0]?.interactionUnreadCount || 0);
    const systemUnreadCount = Number(rows[0]?.systemUnreadCount || 0);
    return {
      unreadCount: notificationUnreadCount,
      notificationUnreadCount,
      interactionUnreadCount,
      systemUnreadCount,
      messageUnreadCount,
      totalUnreadCount: notificationUnreadCount + messageUnreadCount,
    };
  }

  /** 单条通知详情：只能查看自己的通知 */
  async getDetail(userId: string, id: number) {
    const rows = await this.dataSource.query(
      `SELECT id, user_id AS "userId", type, title, content,
              related_type AS "relatedType", related_id AS "relatedId",
              related_uuid AS "relatedUuid", extra,
              is_read AS "isRead", read_at AS "readAt", created_at AS "createdAt"
       FROM notifications
       WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [id, userId],
    );
    if (!rows.length) throw new NotFoundException('通知不存在');
    return this.serializeNotification(rows[0]);
  }

  async markRead(userId: string, id: number) {
    const result = await this.dataSource.query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2
       RETURNING id`,
      [id, userId],
    );
    const rows = this.unwrapRows(result);
    if (!rows.length) throw new NotFoundException('通知不存在');
    return { id, isRead: true };
  }

  async markAllRead(userId: string) {
    const result = await this.dataSource.query(
      `UPDATE notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE user_id = $1 AND is_read = FALSE
       RETURNING id`,
      [userId],
    );
    return { updatedCount: this.unwrapRows(result).length };
  }

  /* ───────────────────────── 通知设置 ───────────────────────── */

  async getSettings(userId: string) {
    await this.dataSource.query(
      `INSERT INTO notification_settings (user_id, created_at, updated_at)
       VALUES ($1, NOW(), NOW())
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    const rows = await this.dataSource.query(
      `SELECT comment_enabled AS "commentEnabled",
              like_enabled AS "likeEnabled",
              reply_enabled AS "replyEnabled",
              follow_enabled AS "followEnabled",
              merchant_claim_enabled AS "merchantClaimEnabled",
              announcement_enabled AS "announcementEnabled",
              updated_at AS "updatedAt"
       FROM notification_settings WHERE user_id = $1 LIMIT 1`,
      [userId],
    );
    const row = rows[0] || {};
    return {
      commentEnabled: row.commentEnabled !== false,
      likeEnabled: row.likeEnabled !== false,
      replyEnabled: row.replyEnabled !== false,
      followEnabled: row.followEnabled !== false,
      merchantClaimEnabled: true,
      announcementEnabled: true,
      ratingReviewEnabled: true,
      accountPenaltyEnabled: true,
      systemEnabled: true,
      updatedAt: row.updatedAt || null,
    };
  }

  async updateSettings(userId: string, dto: UpdateNotificationSettingsDto) {
    if (
      dto.merchantClaimEnabled === false ||
      dto.announcementEnabled === false ||
      dto.ratingReviewEnabled === false ||
      dto.accountPenaltyEnabled === false
    ) {
      throw new BadRequestException('站内短信与账号处罚等必要消息不可关闭');
    }
    const columnMap: Record<string, string> = {
      commentEnabled: 'comment_enabled',
      likeEnabled: 'like_enabled',
      replyEnabled: 'reply_enabled',
      followEnabled: 'follow_enabled',
    };
    const assignments: string[] = [];
    const params: any[] = [userId];
    for (const key of Object.keys(columnMap)) {
      const value = (dto as any)[key];
      if (typeof value === 'boolean') {
        params.push(value);
        assignments.push(`${columnMap[key]} = $${params.length}`);
      }
    }
    if (!assignments.length) {
      return this.getSettings(userId);
    }
    await this.dataSource.query(
      `INSERT INTO notification_settings (user_id, created_at, updated_at)
       VALUES ($1, NOW(), NOW())
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    await this.dataSource.query(
      `UPDATE notification_settings
       SET ${assignments.join(', ')}, updated_at = NOW()
       WHERE user_id = $1`,
      params,
    );
    return this.getSettings(userId);
  }

  /* ───────────────────────── 通知写入（统一入口） ───────────────────────── */

  /** 统一写入一条通知：校验用户通知设置、事件去重并推送实时事件 */
  async create(input: CreateNotificationInput, manager?: EntityManager) {
    if (!input.userId) return null;
    const settingColumn = SETTING_COLUMN_BY_TYPE[input.type];
    const title = String(input.title || '').slice(0, 120);
    const content = String(input.content || '').slice(0, 1000);
    const params: any[] = [
      input.userId,
      input.type,
      title,
      content,
      input.relatedType || null,
      input.relatedId === undefined || input.relatedId === null ? null : Number(input.relatedId),
      input.relatedUuid || null,
      JSON.stringify(input.extra || {}),
      input.eventKey || null,
    ];
    const settingGuard = settingColumn
      ? `WHERE NOT EXISTS (
           SELECT 1 FROM notification_settings s
           WHERE s.user_id = $1 AND s.${settingColumn} = FALSE
         )`
      : '';
    const sql = `
      INSERT INTO notifications
        (user_id, type, title, content, related_type, related_id, related_uuid, extra, event_key, is_read, created_at)
      SELECT $1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, FALSE, NOW()
      ${settingGuard}
      ON CONFLICT DO NOTHING
      RETURNING id, user_id AS "userId", type, title, content,
                related_type AS "relatedType", related_id AS "relatedId",
                related_uuid AS "relatedUuid", extra, is_read AS "isRead",
                created_at AS "createdAt"
    `;
    const runner = manager || this.dataSource;
    const result = await runner.query(sql, params);
    const rows = this.unwrapRows(result);
    if (!rows.length) return null;
    const notification = this.serializeNotification(rows[0]);
    this.realtime.emit(input.userId, 'notification', notification);
    return notification;
  }

  /* ───────────────────────── 社区公告 ───────────────────────── */

  async publishAnnouncement(adminId: string, dto: PublishAnnouncementDto) {
    const result = await this.dataSource.transaction(async (manager) => {
      const announcementRows = await manager.query(
        `INSERT INTO announcements (title, content, created_by, recipient_count, created_at)
         VALUES ($1, $2, $3, 0, NOW())
         RETURNING id, title, content, created_by AS "createdBy", created_at AS "createdAt"`,
        [dto.title.trim(), dto.content.trim(), adminId],
      );
      const announcement = announcementRows[0];
      const announcementId = Number(announcement.id);
      const recipients = await manager.query(
        `SELECT p.id FROM profiles p
         WHERE p.id <> $1
           AND COALESCE(p.role, 'user') NOT IN ('admin', 'super_admin')`,
        [adminId],
      );
      const title = `社区公告：${dto.title.trim()}`.slice(0, 120);
      const content = dto.content.trim().slice(0, 1000);
      const created: any[] = [];
      for (const recipient of recipients) {
        const inserted = await this.create(
          {
            userId: recipient.id,
            type: 'announcement',
            title,
            content,
            relatedType: 'announcement',
            relatedId: announcementId,
            extra: {
              announcementId,
              itemType: 'announcement',
              status: 'published',
              result: '社区公告',
              reason: '',
              relatedLabel: dto.title.trim().slice(0, 120),
              detailPath: '',
              detailLabel: '',
            },
            eventKey: `announcement:${announcementId}`,
          },
          manager,
        );
        if (inserted) created.push(inserted);
      }
      await manager.query(
        `UPDATE announcements SET recipient_count = $2 WHERE id = $1`,
        [announcementId, created.length],
      );
      return {
        announcement: {
          id: announcementId,
          title: announcement.title,
          content: announcement.content,
          createdBy: announcement.createdBy,
          createdAt: announcement.createdAt,
          recipientCount: created.length,
        },
        notifications: created,
      };
    });
    return result.announcement;
  }

  /* ───────────────────────── 管理后台：通知发送记录 / 公告记录 ───────────────────────── */

  async adminListNotifications(query: AdminNotificationsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.type && query.type.trim()) {
      params.push(query.type.trim());
      conditions.push(`n.type = $${params.length}`);
    }
    if (query.userId) {
      params.push(query.userId);
      conditions.push(`n.user_id = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(n.title ILIKE $${idx} OR n.content ILIKE $${idx} OR COALESCE(p.nickname, '') ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT n.id, n.user_id AS "userId", n.type, n.title, n.content,
              n.related_type AS "relatedType", n.related_id AS "relatedId",
              n.extra, n.is_read AS "isRead", n.read_at AS "readAt",
              n.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname"
       FROM notifications n
       LEFT JOIN profiles p ON p.id = n.user_id
       ${where}
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM notifications n
       LEFT JOIN profiles p ON p.id = n.user_id ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        ...this.serializeNotification(row),
        user: { id: row.userId, nickname: row.userNickname || '未设置昵称' },
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminListAnnouncements(query: { page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const rows = await this.dataSource.query(
      `SELECT a.id, a.title, a.content, a.created_by AS "createdBy",
              a.recipient_count AS "recipientCount", a.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS "creatorNickname"
       FROM announcements a
       LEFT JOIN profiles p ON p.id = a.created_by
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $1 OFFSET $2`,
      [pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM announcements`,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        title: row.title,
        content: row.content,
        createdBy: row.createdBy,
        creatorNickname: row.creatorNickname || '管理员',
        recipientCount: Number(row.recipientCount || 0),
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private serializeNotification(row: any) {
    let extra: Record<string, any> = {};
    if (row.extra && typeof row.extra === 'object') extra = row.extra;
    else if (typeof row.extra === 'string' && row.extra.trim()) {
      try {
        extra = JSON.parse(row.extra);
      } catch {
        extra = {};
      }
    }
    const isSystem = SYSTEM_TYPES.includes(row.type) || extra.category === 'system';
    const itemType = extra.itemType || row.type;
    return {
      id: Number(row.id),
      userId: row.userId,
      type: row.type,
      category: isSystem ? 'system' : 'interaction',
      itemType,
      itemTypeLabel:
        extra.itemTypeLabel || SYSTEM_TYPE_LABELS[itemType] || INTERACTION_TYPE_LABELS[itemType] || '通知',
      title: row.title,
      content: row.content || '',
      status: extra.status || '',
      result: extra.result || '',
      reason: extra.reason || '',
      relatedLabel: extra.relatedLabel || '',
      detailPath: extra.detailPath || '',
      detailLabel: extra.detailLabel || '',
      relatedType: row.relatedType || null,
      relatedId:
        row.relatedId === null || row.relatedId === undefined ? null : Number(row.relatedId),
      relatedUuid: row.relatedUuid || null,
      extra,
      isRead: Boolean(row.isRead),
      readAt: row.readAt || null,
      createdAt: row.createdAt,
    };
  }

  /** TypeORM 对 UPDATE / DELETE ... RETURNING 返回 [rows, rowCount]，统一取出 rows */
  private unwrapRows(result: any): any[] {
    if (!Array.isArray(result)) return [];
    if (result.length === 2 && Array.isArray(result[0]) && typeof result[1] === 'number') {
      return result[0];
    }
    return result;
  }
}
