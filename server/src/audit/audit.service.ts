import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

export interface RatingAuditInput {
  shopId: number;
  ratingId?: number | null;
  operatorId?: string | null;
  operatorRole?: string;
  action: string;
  oldScore?: number | null;
  newScore?: number | null;
  reason?: string;
}

export interface OperationLogInput {
  operatorId?: string | null;
  operatorRole?: string;
  entityType: string;
  entityId?: number | null;
  action: string;
  reason?: string;
  detail?: Record<string, any>;
}

@Injectable()
export class AuditService {
  constructor(private readonly dataSource: DataSource) {}

  async logRating(input: RatingAuditInput): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO shop_rating_audit
         (shop_id, rating_id, operator_id, operator_role, action, old_score, new_score, reason)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        input.shopId,
        input.ratingId ?? null,
        input.operatorId ?? null,
        input.operatorRole || 'admin',
        input.action,
        input.oldScore ?? null,
        input.newScore ?? null,
        input.reason || '',
      ],
    );
  }

  async logOperation(input: OperationLogInput): Promise<void> {
    await this.dataSource.query(
      `INSERT INTO admin_operation_logs
         (operator_id, operator_role, entity_type, entity_id, action, reason, detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
      [
        input.operatorId ?? null,
        input.operatorRole || 'admin',
        input.entityType,
        input.entityId ?? null,
        input.action,
        input.reason || '',
        JSON.stringify(input.detail || {}),
      ],
    );
  }

  async listShopRatingAudit(shopId: number, page = 1, pageSize = 20) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
    const rows = await this.dataSource.query(
      `SELECT a.id, a.shop_id AS "shopId", a.rating_id AS "ratingId",
              a.operator_id AS "operatorId", a.operator_role AS "operatorRole",
              COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS "operatorName",
              a.action, a.old_score AS "oldScore", a.new_score AS "newScore",
              a.reason, a.created_at AS "createdAt"
       FROM shop_rating_audit a
       LEFT JOIN profiles p ON p.id = a.operator_id
       WHERE a.shop_id = $1
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $2 OFFSET $3`,
      [shopId, safeSize, (safePage - 1) * safeSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM shop_rating_audit WHERE shop_id = $1`,
      [shopId],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeAuditRow(row)),
      total,
      page: safePage,
      pageSize: safeSize,
      totalPages: Math.ceil(total / safeSize),
    };
  }

  async listRatingAudit(ratingId: number) {
    const rows = await this.dataSource.query(
      `SELECT a.id, a.shop_id AS "shopId", a.rating_id AS "ratingId",
              a.operator_id AS "operatorId", a.operator_role AS "operatorRole",
              COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS "operatorName",
              a.action, a.old_score AS "oldScore", a.new_score AS "newScore",
              a.reason, a.created_at AS "createdAt"
       FROM shop_rating_audit a
       LEFT JOIN profiles p ON p.id = a.operator_id
       WHERE a.rating_id = $1
       ORDER BY a.created_at DESC, a.id DESC`,
      [ratingId],
    );
    return rows.map((row: any) => this.serializeAuditRow(row));
  }

  /** 统一操作日志：评分审计 + 管理操作日志合并 */
  async listOperationLogs(query: {
    page?: number;
    pageSize?: number;
    action?: string;
    entityType?: string;
    keyword?: string;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const conditions: string[] = [];
    const params: any[] = [];

    if (query.action && query.action.trim()) {
      params.push(query.action.trim());
      conditions.push(`action = $${params.length}`);
    }
    if (query.entityType && query.entityType.trim()) {
      params.push(query.entityType.trim());
      conditions.push(`entity_type = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(`(reason ILIKE $${idx} OR COALESCE(operator_name, '') ILIKE $${idx} OR action ILIKE $${idx})`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const unionSql = `
      SELECT 'rating_audit' AS source, a.id, a.operator_id AS "operatorId", a.operator_role AS "operatorRole",
             COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS operator_name,
             'shop_rating' AS entity_type, a.rating_id AS entity_id, a.shop_id AS shop_id,
             COALESCE(s.name, '') AS shop_name, a.action,
             a.old_score AS old_score, a.new_score AS new_score, a.reason, a.created_at
      FROM shop_rating_audit a
      LEFT JOIN profiles p ON p.id = a.operator_id
      LEFT JOIN shops s ON s.id = a.shop_id
      UNION ALL
      SELECT 'operation_log' AS source, o.id, o.operator_id AS "operatorId", o.operator_role AS "operatorRole",
             COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS operator_name,
             o.entity_type, o.entity_id, NULL AS shop_id, '' AS shop_name, o.action,
             NULL::numeric AS old_score, NULL::numeric AS new_score, o.reason, o.created_at
      FROM admin_operation_logs o
      LEFT JOIN profiles p ON p.id = o.operator_id
    `;
    const rows = await this.dataSource.query(
      `SELECT * FROM (${unionSql}) logs ${where}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM (${unionSql}) logs ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        source: row.source,
        operatorId: row.operatorId,
        operatorRole: row.operatorRole,
        operatorName: row.operator_name || '管理员',
        entityType: row.entity_type,
        entityId: row.entity_id === null ? null : Number(row.entity_id),
        shopId: row.shop_id === null ? null : Number(row.shop_id),
        shopName: row.shop_name || '',
        action: row.action,
        oldScore: row.old_score === null ? null : Number(row.old_score),
        newScore: row.new_score === null ? null : Number(row.new_score),
        reason: row.reason || '',
        createdAt: row.created_at,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private serializeAuditRow(row: any) {
    return {
      id: Number(row.id),
      shopId: Number(row.shopId),
      ratingId: row.ratingId === null || row.ratingId === undefined ? null : Number(row.ratingId),
      operatorId: row.operatorId || null,
      operatorRole: row.operatorRole || 'admin',
      operatorName: row.operatorName || '管理员',
      action: row.action,
      oldScore: row.oldScore === null || row.oldScore === undefined ? null : Number(row.oldScore),
      newScore: row.newScore === null || row.newScore === undefined ? null : Number(row.newScore),
      reason: row.reason || '',
      createdAt: row.createdAt,
    };
  }
}
