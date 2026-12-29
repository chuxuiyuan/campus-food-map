import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotificationsQueryDto } from './dto/social.dto';

@Injectable()
export class NotificationsService {
  constructor(private readonly dataSource: DataSource) {}

  async list(userId: string, query: NotificationsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [userId];
    let where = 'WHERE user_id = $1';
    if (query.unreadOnly) {
      where += ' AND is_read = FALSE';
    }
    const rows = await this.dataSource.query(
      `SELECT id, user_id AS "userId", type, title, content,
              related_type AS "relatedType", related_id AS "relatedId",
              is_read AS "isRead", created_at AS "createdAt"
       FROM notifications
       ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $2 OFFSET $3`,
      [userId, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM notifications ${where}`,
      [userId],
    );
    const unreadRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS "unreadCount" FROM notifications WHERE user_id = $1 AND is_read = FALSE`,
      [userId],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        userId: row.userId,
        type: row.type,
        title: row.title,
        content: row.content || '',
        relatedType: row.relatedType || null,
        relatedId: row.relatedId === null || row.relatedId === undefined ? null : Number(row.relatedId),
        isRead: Boolean(row.isRead),
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      unreadCount: Number(unreadRows[0]?.unreadCount || 0),
    };
  }

  async markRead(userId: string, id: number) {
    const result = await this.dataSource.query(
      `UPDATE notifications SET is_read = TRUE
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
      `UPDATE notifications SET is_read = TRUE
       WHERE user_id = $1 AND is_read = FALSE
       RETURNING id`,
      [userId],
    );
    return { updatedCount: this.unwrapRows(result).length };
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
