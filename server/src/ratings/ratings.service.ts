import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AccountStatusService } from '../accounts/account-status.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../social/notifications.service';
import {
  AdminRatingDto,
  AdminRatingsQueryDto,
  RatingQueryDto,
  SubmitRatingDto,
  UpdateAdminRatingDto,
  UpdateRatingDto,
} from './dto/ratings.dto';

const RATING_LEVELS = [1, 2, 3, 4, 5];

@Injectable()
export class RatingsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly accountStatus: AccountStatusService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /* ───────────────────────── 公开 / 用户评分 ───────────────────────── */

  async listPublicRatings(shopId: number, query: RatingQueryDto, viewerId?: string) {
    await this.assertPublicShop(shopId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.user_id AS "userId", r.score, r.review,
              r.status, r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname",
              COALESCE(p.avatar_url, '') AS "userAvatarUrl"
       FROM shop_ratings r
       LEFT JOIN profiles p ON p.id = r.user_id
       WHERE r.shop_id = $1 AND r.status = 'active'
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $2 OFFSET $3`,
      [shopId, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM shop_ratings WHERE shop_id = $1 AND status = 'active'`,
      [shopId],
    );
    const total = Number(countRows[0]?.total || 0);
    const summary = await this.computeSummary(shopId, viewerId);
    return {
      list: rows.map((row: any) => this.serializePublicRating(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      averageScore: summary.averageScore,
      ratingCount: summary.ratingCount,
      distribution: summary.distribution,
    };
  }

  async getSummary(shopId: number, viewerId?: string) {
    await this.assertPublicShop(shopId);
    return this.computeSummary(shopId, viewerId);
  }

  async createRating(shopId: number, userId: string, dto: SubmitRatingDto) {
    await this.assertPublicShop(shopId);
    this.assertIntegerScore(dto.score);
    await this.assertCanRate(userId);
    await this.accountStatus.requireNickname(userId, '评分');

    const existingRows = await this.dataSource.query(
      `SELECT id, status FROM shop_ratings WHERE shop_id = $1 AND user_id = $2 LIMIT 1`,
      [shopId, userId],
    );
    if (existingRows.length) {
      throw new ConflictException('您已评价过该店铺，请修改已有评分');
    }

    const review = typeof dto.review === 'string' ? dto.review.trim() : '';
    if (review.length > 1000) throw new BadRequestException('评价最多 1000 个字符');
    let id: number;
    try {
      const inserted = await this.dataSource.query(
        `INSERT INTO shop_ratings (shop_id, user_id, score, review, status)
         VALUES ($1, $2, $3, $4, 'active')
         RETURNING id`,
        [shopId, userId, dto.score, review],
      );
      id = Number(inserted[0]?.id);
    } catch (error: any) {
      if (error?.code === '23505' || /duplicate key/i.test(String(error?.message || ''))) {
        throw new ConflictException('您已评价过该店铺，请修改已有评分');
      }
      throw error;
    }

    await this.auditService.logRating({
      shopId,
      ratingId: id,
      operatorId: userId,
      operatorRole: 'user',
      action: 'create',
      oldScore: null,
      newScore: dto.score,
      reason: '用户提交评分',
    });

    const row = await this.findRatingRowById(id);
    const summary = await this.computeSummary(shopId, userId);
    return { ...this.serializePublicRating(row), summary };
  }

  async updateRating(shopId: number, userId: string, dto: UpdateRatingDto) {
    await this.assertPublicShop(shopId);
    if (dto.score === undefined && dto.review === undefined) {
      throw new BadRequestException('请至少修改评分或评价内容');
    }
    if (dto.score !== undefined) this.assertIntegerScore(dto.score);
    await this.assertCanRate(userId);
    await this.accountStatus.requireNickname(userId, '评分');

    const rows = await this.dataSource.query(
      `SELECT id, score, review, status FROM shop_ratings WHERE shop_id = $1 AND user_id = $2 LIMIT 1`,
      [shopId, userId],
    );
    if (!rows.length) throw new NotFoundException('尚未评价该店铺，请先提交评分');
    const current = rows[0];
    if (current.status !== 'active') {
      throw new ForbiddenException('该评分已被管理员处理，无法自行修改');
    }
    const nextScore = dto.score !== undefined ? dto.score : Number(current.score);
    const nextReview = dto.review !== undefined ? dto.review.trim() : current.review || '';
    if (nextReview.length > 1000) throw new BadRequestException('评价最多 1000 个字符');

    await this.dataSource.query(
      `UPDATE shop_ratings SET score = $1, review = $2 WHERE id = $3`,
      [nextScore, nextReview, current.id],
    );
    await this.auditService.logRating({
      shopId,
      ratingId: Number(current.id),
      operatorId: userId,
      operatorRole: 'user',
      action: 'update',
      oldScore: Number(current.score),
      newScore: nextScore,
      reason: '用户修改评分',
    });
    const row = await this.findRatingRowById(Number(current.id));
    const summary = await this.computeSummary(shopId, userId);
    return { ...this.serializePublicRating(row), summary };
  }

  async deleteOwnRating(shopId: number, userId: string) {
    await this.assertPublicShop(shopId);
    await this.assertCanRate(userId);
    const rows = await this.dataSource.query(
      `SELECT id, score, status FROM shop_ratings WHERE shop_id = $1 AND user_id = $2 LIMIT 1`,
      [shopId, userId],
    );
    if (!rows.length) throw new NotFoundException('尚未评价该店铺');
    const current = rows[0];
    if (current.status !== 'active') {
      throw new ForbiddenException('该评分已被管理员处理，无法自行删除');
    }
    await this.dataSource.query(`DELETE FROM shop_ratings WHERE id = $1`, [current.id]);
    await this.dataSource.query(
      `UPDATE reports SET status = 'resolved', handled_at = NOW()
       WHERE target_type = 'rating' AND target_id = $1 AND status = 'pending'`,
      [current.id],
    );
    await this.auditService.logRating({
      shopId,
      ratingId: Number(current.id),
      operatorId: userId,
      operatorRole: 'user',
      action: 'user_delete',
      oldScore: Number(current.score),
      newScore: null,
      reason: '用户删除自己的评分',
    });
    const summary = await this.computeSummary(shopId, userId);
    return { deleted: true, shopId, summary };
  }

  /* ───────────────────────── 平台测评（公开查看） ───────────────────────── */

  async getAdminRating(shopId: number, viewerAdminId?: string) {
    await this.assertPublicShop(shopId);
    return this.computeAdminRating(shopId, viewerAdminId);
  }

  /* ───────────────────────── 管理端：评分审核 ───────────────────────── */

  async adminListRatings(query: AdminRatingsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`r.status = $${params.length}`);
    }
    if (query.shopId) {
      params.push(Number(query.shopId));
      conditions.push(`r.shop_id = $${params.length}`);
    }
    if (query.minScore !== undefined) {
      params.push(Number(query.minScore));
      conditions.push(`r.score >= $${params.length}`);
    }
    if (query.maxScore !== undefined) {
      params.push(Number(query.maxScore));
      conditions.push(`r.score <= $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      params.push(kw);
      const idx = params.length;
      conditions.push(
        `(r.review ILIKE $${idx} OR COALESCE(p.nickname, '') ILIKE $${idx} OR COALESCE(s.name, '') ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.user_id AS "userId", r.score, r.review,
              r.status, r.hidden_reason AS "hiddenReason", r.handled_by AS "handledBy",
              r.handled_at AS "handledAt", r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname",
              COALESCE(p.avatar_url, '') AS "userAvatarUrl",
              COALESCE(s.name, '') AS "shopName",
              COALESCE(NULLIF(btrim(hp.nickname), ''), '') AS "handlerName",
              (SELECT COUNT(*)::int FROM reports rp
                WHERE rp.target_type = 'rating' AND rp.target_id = r.id
                  AND rp.status = 'pending') AS "pendingReports"
       FROM shop_ratings r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN shops s ON s.id = r.shop_id
       LEFT JOIN profiles hp ON hp.id = r.handled_by
       ${where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM shop_ratings r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN shops s ON s.id = r.shop_id
       ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeAdminRating(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      summary: await this.getStats(),
    };
  }

  async adminGetRating(id: number) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.user_id AS "userId", r.score, r.review,
              r.status, r.hidden_reason AS "hiddenReason", r.handled_by AS "handledBy",
              r.handled_at AS "handledAt", r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname",
              COALESCE(p.avatar_url, '') AS "userAvatarUrl",
              COALESCE(s.name, '') AS "shopName",
              COALESCE(NULLIF(btrim(hp.nickname), ''), '') AS "handlerName",
              (SELECT COUNT(*)::int FROM reports rp
                WHERE rp.target_type = 'rating' AND rp.target_id = r.id
                  AND rp.status = 'pending') AS "pendingReports"
       FROM shop_ratings r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN shops s ON s.id = r.shop_id
       LEFT JOIN profiles hp ON hp.id = r.handled_by
       WHERE r.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('评分记录不存在');
    const audit = await this.auditService.listRatingAudit(id);
    const reports = await this.dataSource.query(
      `SELECT rp.id, rp.reporter_id AS "reporterId",
              COALESCE(NULLIF(btrim(rp2.nickname), ''), '未设置昵称') AS "reporterNickname",
              rp.reason, rp.status, rp.created_at AS "createdAt",
              rp.handled_at AS "handledAt", rp.handled_by AS "handledBy",
              COALESCE(NULLIF(btrim(hp2.nickname), ''), '') AS "handlerNickname"
       FROM reports rp
       LEFT JOIN profiles rp2 ON rp2.id = rp.reporter_id
       LEFT JOIN profiles hp2 ON hp2.id = rp.handled_by
       WHERE rp.target_type = 'rating' AND rp.target_id = $1
       ORDER BY (rp.status = 'pending') DESC, rp.created_at DESC, rp.id DESC`,
      [id],
    );
    return {
      ...this.serializeAdminRating(rows[0]),
      audit,
      reports,
      pendingReports: reports.filter((item: any) => item.status === 'pending').length,
    };
  }

  async adminHideRating(id: number, adminId: string, adminRole: string, reason: string) {
    const row = await this.findAdminRatingOrFail(id);
    if (row.status !== 'active') {
      throw new BadRequestException('仅可隐藏状态为 active 的评分');
    }
    await this.applyModeration(row, 'hidden', adminId, reason);
    await this.resolveRatingReports(id, adminId);
    await this.auditService.logRating({
      shopId: Number(row.shop_id),
      ratingId: id,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'hide',
      oldScore: Number(row.score),
      newScore: Number(row.score),
      reason,
    });
    await this.notifyRatingUser(
      row.user_id,
      '评分已被隐藏',
      `您对店铺「${row.shop_name || row.shop_id}」的评分已被管理员隐藏，原因：${reason}`,
      id,
      Number(row.shop_id),
      'hide',
      'hidden',
      '评分已隐藏',
      reason,
      row.shop_name || `店铺 #${row.shop_id}`,
    );
    return this.adminGetRating(id);
  }

  async adminDeleteRating(id: number, adminId: string, adminRole: string, reason: string) {
    const row = await this.findAdminRatingOrFail(id);
    if (row.status === 'deleted') {
      throw new BadRequestException('该评分已删除');
    }
    await this.applyModeration(row, 'deleted', adminId, reason, true);
    await this.resolveRatingReports(id, adminId);
    await this.auditService.logRating({
      shopId: Number(row.shop_id),
      ratingId: id,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'delete',
      oldScore: Number(row.score),
      newScore: null,
      reason,
    });
    await this.notifyRatingUser(
      row.user_id,
      '评分已被删除',
      `您对店铺「${row.shop_name || row.shop_id}」的评分已被管理员删除，原因：${reason}`,
      id,
      Number(row.shop_id),
      'delete',
      'deleted',
      '评分已删除',
      reason,
      row.shop_name || `店铺 #${row.shop_id}`,
    );
    return this.adminGetRating(id);
  }

  async adminRestoreRating(id: number, adminId: string, adminRole: string, reason: string) {
    const row = await this.findAdminRatingOrFail(id);
    if (row.status === 'active') {
      throw new BadRequestException('该评分当前已是正常状态');
    }
    await this.applyModeration(row, 'active', adminId, reason, true);
    await this.auditService.logRating({
      shopId: Number(row.shop_id),
      ratingId: id,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'restore',
      oldScore: Number(row.score),
      newScore: Number(row.score),
      reason,
    });
    await this.notifyRatingUser(
      row.user_id,
      '评分已恢复',
      `您对店铺「${row.shop_name || row.shop_id}」的评分已恢复展示，原因：${reason}`,
      id,
      Number(row.shop_id),
      'restore',
      'restored',
      '评分已恢复',
      reason,
      row.shop_name || `店铺 #${row.shop_id}`,
    );
    return this.adminGetRating(id);
  }

  async adminRatingAudit(id: number) {
    await this.findAdminRatingOrFail(id);
    return this.auditService.listRatingAudit(id);
  }

  async adminShopAudit(shopId: number, page = 1, pageSize = 20) {
    const shopRows = await this.dataSource.query(`SELECT id FROM shops WHERE id = $1 LIMIT 1`, [shopId]);
    if (!shopRows.length) throw new NotFoundException('店铺不存在');
    return this.auditService.listShopRatingAudit(shopId, page, pageSize);
  }

  /* ───────────────────────── 管理端：平台测评 ───────────────────────── */

  async adminGetAdminRating(shopId: number, viewerAdminId?: string) {
    const shopRows = await this.dataSource.query(`SELECT id FROM shops WHERE id = $1 LIMIT 1`, [shopId]);
    if (!shopRows.length) throw new NotFoundException('店铺不存在');
    return this.computeAdminRating(shopId, viewerAdminId);
  }

  async adminCreateAdminRating(
    shopId: number,
    adminId: string,
    adminRole: string,
    dto: AdminRatingDto,
  ) {
    const shopRows = await this.dataSource.query(`SELECT id FROM shops WHERE id = $1 LIMIT 1`, [shopId]);
    if (!shopRows.length) throw new NotFoundException('店铺不存在');
    this.assertIntegerScore(dto.score);
    const existing = await this.dataSource.query(
      `SELECT id FROM admin_shop_ratings WHERE shop_id = $1 AND admin_id = $2 LIMIT 1`,
      [shopId, adminId],
    );
    if (existing.length) throw new ConflictException('您已对该店铺完成平台测评，请使用修改接口');
    let id: number;
    try {
      const inserted = await this.dataSource.query(
        `INSERT INTO admin_shop_ratings (shop_id, admin_id, score, comment)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [shopId, adminId, dto.score, dto.comment || ''],
      );
      id = Number(inserted[0]?.id);
    } catch (error: any) {
      if (error?.code === '23505' || /duplicate key/i.test(String(error?.message || ''))) {
        throw new ConflictException('您已对该店铺完成平台测评，请使用修改接口');
      }
      throw error;
    }
    await this.auditService.logRating({
      shopId,
      ratingId: null,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'admin_rating_create',
      oldScore: null,
      newScore: dto.score,
      reason: dto.reason,
    });
    const rows = await this.dataSource.query(
      `SELECT id, shop_id AS "shopId", admin_id AS "adminId", score, comment,
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM admin_shop_ratings WHERE id = $1`,
      [id],
    );
    return this.serializeAdminRatingRow(rows[0]);
  }

  async adminUpdateAdminRating(
    shopId: number,
    adminId: string,
    adminRole: string,
    dto: UpdateAdminRatingDto,
  ) {
    const rows = await this.dataSource.query(
      `SELECT id, score, comment FROM admin_shop_ratings WHERE shop_id = $1 AND admin_id = $2 LIMIT 1`,
      [shopId, adminId],
    );
    if (!rows.length) throw new NotFoundException('尚未对该店铺提交平台测评');
    if (dto.score === undefined && dto.comment === undefined) {
      throw new BadRequestException('请至少修改评分或测评说明');
    }
    if (dto.score !== undefined) this.assertIntegerScore(dto.score);
    const current = rows[0];
    const nextScore = dto.score !== undefined ? dto.score : Number(current.score);
    const nextComment = dto.comment !== undefined ? dto.comment.trim() : current.comment || '';
    await this.dataSource.query(
      `UPDATE admin_shop_ratings SET score = $1, comment = $2 WHERE id = $3`,
      [nextScore, nextComment, current.id],
    );
    await this.auditService.logRating({
      shopId,
      ratingId: null,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'admin_rating_update',
      oldScore: Number(current.score),
      newScore: nextScore,
      reason: dto.reason,
    });
    const updated = await this.dataSource.query(
      `SELECT id, shop_id AS "shopId", admin_id AS "adminId", score, comment,
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM admin_shop_ratings WHERE id = $1`,
      [current.id],
    );
    return this.serializeAdminRatingRow(updated[0]);
  }

  async adminDeleteAdminRating(
    shopId: number,
    adminId: string,
    adminRole: string,
    reason: string,
  ) {
    const rows = await this.dataSource.query(
      `SELECT id, score FROM admin_shop_ratings WHERE shop_id = $1 AND admin_id = $2 LIMIT 1`,
      [shopId, adminId],
    );
    if (!rows.length) throw new NotFoundException('尚未对该店铺提交平台测评');
    const current = rows[0];
    await this.dataSource.query(`DELETE FROM admin_shop_ratings WHERE id = $1`, [current.id]);
    await this.auditService.logRating({
      shopId,
      ratingId: null,
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: 'admin_rating_delete',
      oldScore: Number(current.score),
      newScore: null,
      reason,
    });
    return { deleted: true, shopId, id: Number(current.id) };
  }

  /* ───────────────────────── 管理端：评分统计 / 限制评分权限 ───────────────────────── */

  async getStats() {
    const rows = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM shop_ratings) AS total,
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'active') AS active,
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'hidden') AS hidden,
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'deleted') AS deleted,
         (SELECT ROUND(AVG(score)::numeric, 2) FROM shop_ratings WHERE status = 'active') AS "averageScore",
         (SELECT COUNT(*)::int FROM admin_shop_ratings) AS "platformRatingTotal",
         (SELECT COUNT(DISTINCT shop_id)::int FROM admin_shop_ratings) AS "platformShopTotal",
         (SELECT COUNT(*)::int FROM profiles WHERE can_rate = FALSE) AS "restrictedUserTotal"`,
    );
    const row = rows[0] || {};
    return {
      total: Number(row.total || 0),
      active: Number(row.active || 0),
      hidden: Number(row.hidden || 0),
      deleted: Number(row.deleted || 0),
      averageScore: row.averageScore === null || row.averageScore === undefined ? null : Number(row.averageScore),
      platformRatingTotal: Number(row.platformRatingTotal || 0),
      platformShopTotal: Number(row.platformShopTotal || 0),
      restrictedUserTotal: Number(row.restrictedUserTotal || 0),
    };
  }

  async restrictUserRating(
    userId: string,
    canRate: boolean,
    adminId: string,
    adminRole: string,
    reason?: string,
  ) {
    const userRows = await this.dataSource.query(
      `SELECT id FROM profiles WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (!userRows.length) throw new NotFoundException('用户不存在');
    await this.dataSource.query(`UPDATE profiles SET can_rate = $1 WHERE id = $2`, [canRate, userId]);
    await this.auditService.logOperation({
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      entityType: 'profile',
      entityId: null,
      action: canRate ? 'unrestrict_rating' : 'restrict_rating',
      reason: reason || (canRate ? '恢复评分权限' : '限制评分权限'),
      detail: { userId, canRate },
    });
    return { userId, canRate };
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private async assertPublicShop(shopId: number) {
    const rows = await this.dataSource.query(
      `SELECT s.id FROM shops s
       JOIN categories c ON c.id = s.category_id
       WHERE s.id = $1 AND s.status = 'published' AND c.status = 'active' LIMIT 1`,
      [shopId],
    );
    if (!rows.length) throw new NotFoundException('店铺不存在或已下架');
    return rows[0];
  }

  private async assertCanRate(userId: string) {
    await this.accountStatus.assertCanRate(userId);
  }

  private assertIntegerScore(score: number) {
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw new BadRequestException('评分范围为 1–5 的整数');
    }
  }

  private async computeSummary(shopId: number, viewerId?: string) {
    // 读取 shop_rating_stats 预计算汇总（触发器在评分增删改时维护），避免每次请求聚合 shop_ratings
    const statsRows = await this.dataSource.query(
      `SELECT rating_count, average_score, distribution
       FROM shop_rating_stats WHERE shop_id = $1 LIMIT 1`,
      [shopId],
    );
    const stats = statsRows[0] || { rating_count: 0, average_score: null, distribution: {} };
    const rawDistribution: Record<string, any> =
      stats.distribution && typeof stats.distribution === 'object' ? stats.distribution : {};
    const distribution: Record<string, number> = {};
    for (const level of RATING_LEVELS) {
      distribution[String(level)] = Number(rawDistribution[String(level)] || 0);
    }
    const ratingCount = Number(stats.rating_count || 0);
    const averageScore =
      ratingCount && stats.average_score !== null && stats.average_score !== undefined
        ? Number(stats.average_score)
        : null;
    let currentUserRating: any = null;
    if (viewerId) {
      const ownRows = await this.dataSource.query(
        `SELECT id, shop_id AS "shopId", user_id AS "userId", score, review, status,
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM shop_ratings
         WHERE shop_id = $1 AND user_id = $2 AND status = 'active' LIMIT 1`,
        [shopId, viewerId],
      );
      if (ownRows.length) {
        currentUserRating = {
          id: Number(ownRows[0].id),
          shopId: Number(ownRows[0].shopId),
          userId: ownRows[0].userId,
          score: Number(ownRows[0].score),
          review: ownRows[0].review || '',
          status: ownRows[0].status,
          createdAt: ownRows[0].createdAt,
          updatedAt: ownRows[0].updatedAt,
        };
      }
    }
    const starDistribution = RATING_LEVELS.map((score) => ({
      score,
      count: distribution[String(score)] || 0,
    }));
    return {
      shopId,
      averageScore,
      averageRating: averageScore,
      ratingCount,
      count: ratingCount,
      distribution,
      starDistribution,
      currentUserRating,
      myRating: currentUserRating,
      user_rating: currentUserRating,
      userRating: currentUserRating,
    };
  }

  private async computeAdminRating(shopId: number, viewerAdminId?: string) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.admin_id AS "adminId", r.score, r.comment,
              r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '管理员') AS "adminName"
       FROM admin_shop_ratings r
       LEFT JOIN profiles p ON p.id = r.admin_id
       WHERE r.shop_id = $1
       ORDER BY r.updated_at DESC, r.id DESC`,
      [shopId],
    );
    const ratings = rows.map((row: any) => ({
      id: Number(row.id),
      shopId: Number(row.shopId),
      adminId: row.adminId,
      adminName: row.adminName,
      score: Number(row.score),
      comment: row.comment || '',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
    const count = ratings.length;
    const average = count
      ? Math.round((ratings.reduce((sum: number, item: any) => sum + item.score, 0) / count) * 100) / 100
      : null;
    const myRating = viewerAdminId ? ratings.find((item: any) => item.adminId === viewerAdminId) || null : null;
    return {
      shopId,
      score: average,
      averageScore: average,
      count,
      adminRatingCount: count,
      comment: ratings.length ? ratings[0].comment : '',
      ratings,
      currentAdminRating: myRating,
      myRating,
    };
  }

  private async findRatingRowById(id: number) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.user_id AS "userId", r.score, r.review,
              r.status, r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname",
              COALESCE(p.avatar_url, '') AS "userAvatarUrl"
       FROM shop_ratings r
       LEFT JOIN profiles p ON p.id = r.user_id
       WHERE r.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('评分记录不存在');
    return rows[0];
  }

  private async findAdminRatingOrFail(id: number) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id, r.user_id, r.score, r.review, r.status,
              s.name AS shop_name
       FROM shop_ratings r LEFT JOIN shops s ON s.id = r.shop_id
       WHERE r.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('评分记录不存在');
    return rows[0];
  }

  private async applyModeration(
    row: any,
    status: 'active' | 'hidden' | 'deleted',
    adminId: string,
    reason: string,
    updateReason = false,
  ) {
    if (status === 'active') {
      await this.dataSource.query(
        `UPDATE shop_ratings
         SET status = 'active', hidden_reason = '', handled_by = $1, handled_at = NOW()
         WHERE id = $2`,
        [adminId, row.id],
      );
    } else {
      await this.dataSource.query(
        `UPDATE shop_ratings
         SET status = $1, hidden_reason = $2, handled_by = $3, handled_at = NOW()
         WHERE id = $4`,
        [status, reason, adminId, row.id],
      );
    }
  }

  /** 评分被隐藏 / 删除后，将相关待处理举报标记为已处理 */
  private async resolveRatingReports(ratingId: number, adminId: string) {
    await this.dataSource.query(
      `UPDATE reports SET status = 'resolved', handled_by = $1, handled_at = NOW()
       WHERE target_type = 'rating' AND target_id = $2 AND status = 'pending'`,
      [adminId, ratingId],
    );
  }

  private async notifyRatingUser(
    userId: string,
    title: string,
    content: string,
    ratingId: number,
    shopId: number,
    action: string,
    status: string,
    result: string,
    reason: string,
    shopName: string,
  ) {
    try {
      await this.notificationsService.create({
        userId,
        type: 'rating_review',
        title,
        content,
        relatedType: 'shop_rating',
        relatedId: ratingId,
        extra: {
          ratingId,
          shopId,
          action,
          itemType: 'rating_moderation',
          itemTypeLabel: '评价处理',
          status,
          result,
          reason,
          relatedLabel: shopName,
          detailPath: `/pages/my-ratings/index?id=${ratingId}`,
          detailLabel: '查看我的评价',
        },
        eventKey: `rating_review:${ratingId}:${action}:${status}:${reason.slice(0, 40)}`,
      });
    } catch {
      // 通知失败不影响评分审核结果
    }
  }

  /** 我的评价：仅返回当前登录用户自己的评分与评价（含隐藏 / 删除与申诉状态） */
  async listMyRatings(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.shop_id AS "shopId", r.user_id AS "userId", r.score, r.review,
              r.status, r.hidden_reason AS "hiddenReason",
              r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              s.name AS "shopName", s.location AS "shopLocation",
              COALESCE(c.name, '') AS "categoryName",
              ap.id AS "appealId", ap.status AS "appealStatus",
              ap.review_note AS "appealReviewNote", ap.created_at AS "appealCreatedAt",
              ap.handled_at AS "appealHandledAt"
       FROM shop_ratings r
       LEFT JOIN shops s ON s.id = r.shop_id
       LEFT JOIN categories c ON c.id = s.category_id
       LEFT JOIN LATERAL (
         SELECT a.id, a.status, a.review_note, a.created_at, a.handled_at
         FROM rating_appeals a
         WHERE a.rating_id = r.id
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT 1
       ) ap ON TRUE
       WHERE r.user_id = $1
       ORDER BY r.updated_at DESC, r.id DESC`,
      [userId],
    );
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        shopId: Number(row.shopId),
        shopName: row.shopName || `店铺 #${row.shopId}`,
        shopLocation: row.shopLocation || '',
        categoryName: row.categoryName || '',
        score: Number(row.score),
        review: row.review || '',
        status: row.status,
        hiddenReason: row.hiddenReason || '',
        appeal: row.appealId
          ? {
              id: Number(row.appealId),
              status: row.appealStatus,
              reviewNote: row.appealReviewNote || '',
              createdAt: row.appealCreatedAt,
              handledAt: row.appealHandledAt || null,
            }
          : null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
      total: rows.length,
    };
  }

  /** 用户提交评价申诉（仅自己的隐藏 / 删除评价） */
  async createRatingAppeal(userId: string, ratingId: number, reason: string) {
    const note = String(reason || '').trim();
    if (!note) throw new BadRequestException('请填写申诉原因');
    if (note.length > 500) throw new BadRequestException('申诉原因最多 500 个字符');
    const rows = await this.dataSource.query(
      `SELECT r.id, r.user_id AS "userId", r.status, r.score, r.shop_id AS "shopId", s.name AS "shopName"
       FROM shop_ratings r LEFT JOIN shops s ON s.id = r.shop_id
       WHERE r.id = $1 LIMIT 1`,
      [ratingId],
    );
    if (!rows.length) throw new NotFoundException('评分记录不存在');
    const rating = rows[0];
    if (rating.userId !== userId) throw new ForbiddenException('只能对自己的评价提出申诉');
    if (!['hidden', 'deleted'].includes(rating.status)) {
      throw new BadRequestException('当前评价状态无需申诉');
    }
    const pending = await this.dataSource.query(
      `SELECT id FROM rating_appeals WHERE rating_id = $1 AND status = 'pending' LIMIT 1`,
      [ratingId],
    );
    if (pending.length) throw new ConflictException('该评价已有待处理的申诉');
    const inserted = await this.dataSource.query(
      `INSERT INTO rating_appeals (rating_id, user_id, reason, status, review_note, created_at, updated_at)
       VALUES ($1, $2, $3, 'pending', '', NOW(), NOW())
       RETURNING id`,
      [ratingId, userId, note],
    );
    return {
      id: Number(inserted[0].id),
      ratingId,
      shopId: Number(rating.shopId),
      shopName: rating.shopName || `店铺 #${rating.shopId}`,
      reason: note,
      status: 'pending',
    };
  }

  async listMyAppeals(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT a.id, a.rating_id AS "ratingId", a.reason, a.status,
              a.review_note AS "reviewNote", a.created_at AS "createdAt",
              a.handled_at AS "handledAt", r.shop_id AS "shopId",
              COALESCE(s.name, '') AS "shopName", r.score, r.status AS "ratingStatus"
       FROM rating_appeals a
       JOIN shop_ratings r ON r.id = a.rating_id
       LEFT JOIN shops s ON s.id = r.shop_id
       WHERE a.user_id = $1
       ORDER BY a.created_at DESC, a.id DESC`,
      [userId],
    );
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        ratingId: Number(row.ratingId),
        shopId: Number(row.shopId),
        shopName: row.shopName || `店铺 #${row.shopId}`,
        score: Number(row.score),
        ratingStatus: row.ratingStatus,
        reason: row.reason || '',
        status: row.status,
        reviewNote: row.reviewNote || '',
        createdAt: row.createdAt,
        handledAt: row.handledAt || null,
      })),
      total: rows.length,
    };
  }

  async adminListRatingAppeals(query: { status?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`a.status = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT a.id, a.rating_id AS "ratingId", a.user_id AS "userId", a.reason, a.status,
              a.review_note AS "reviewNote", a.handled_by AS "handledBy",
              a.handled_at AS "handledAt", a.created_at AS "createdAt",
              r.shop_id AS "shopId", COALESCE(s.name, '') AS "shopName",
              r.score, r.review, r.status AS "ratingStatus", r.hidden_reason AS "hiddenReason",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "userNickname",
              COALESCE(NULLIF(btrim(hp.nickname), ''), '') AS "handlerNickname"
       FROM rating_appeals a
       JOIN shop_ratings r ON r.id = a.rating_id
       LEFT JOIN shops s ON s.id = r.shop_id
       LEFT JOIN profiles p ON p.id = a.user_id
       LEFT JOIN profiles hp ON hp.id = a.handled_by
       ${where}
       ORDER BY (a.status = 'pending') DESC, a.created_at DESC, a.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM rating_appeals a ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    const countsRows = await this.dataSource.query(
      `SELECT status, COUNT(*)::int AS count FROM rating_appeals GROUP BY status`,
    );
    const counts: Record<string, number> = { pending: 0, approved: 0, rejected: 0 };
    for (const row of countsRows) counts[row.status] = Number(row.count || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        ratingId: Number(row.ratingId),
        shopId: Number(row.shopId),
        shopName: row.shopName || `店铺 #${row.shopId}`,
        userId: row.userId,
        userNickname: row.userNickname || '未设置昵称',
        score: Number(row.score),
        review: row.review || '',
        ratingStatus: row.ratingStatus,
        hiddenReason: row.hiddenReason || '',
        reason: row.reason || '',
        status: row.status,
        reviewNote: row.reviewNote || '',
        handledBy: row.handledBy || null,
        handlerNickname: row.handlerNickname || '',
        handledAt: row.handledAt || null,
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      counts,
    };
  }

  async adminHandleRatingAppeal(
    appealId: number,
    adminId: string,
    adminRole: string,
    dto: { status: 'approved' | 'rejected'; reason?: string },
  ) {
    const rows = await this.dataSource.query(
      `SELECT a.id, a.rating_id AS "ratingId", a.user_id AS "userId", a.status,
              a.reason, r.shop_id AS "shopId", r.score, COALESCE(s.name, '') AS "shopName"
       FROM rating_appeals a
       JOIN shop_ratings r ON r.id = a.rating_id
       LEFT JOIN shops s ON s.id = r.shop_id
       WHERE a.id = $1 LIMIT 1`,
      [appealId],
    );
    if (!rows.length) throw new NotFoundException('申诉记录不存在');
    const appeal = rows[0];
    if (appeal.status !== 'pending') throw new BadRequestException('该申诉已处理');
    const note = String(dto.reason || '').trim().slice(0, 500);
    if (dto.status === 'rejected' && !note) {
      throw new BadRequestException('驳回申诉必须填写原因');
    }
    const result = dto.status === 'approved' ? '申诉通过' : '申诉驳回';
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE rating_appeals
         SET status = $2, review_note = $3, handled_by = $4, handled_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND status = 'pending'`,
        [appealId, dto.status, note, adminId],
      );
      if (dto.status === 'approved') {
        await manager.query(
          `UPDATE shop_ratings
           SET status = 'active', hidden_reason = '', handled_by = $2, handled_at = NOW()
           WHERE id = $1`,
          [appeal.ratingId, adminId],
        );
      }
      await this.notificationsService.create(
        {
          userId: appeal.userId,
          type: 'rating_appeal',
          title: `评价申诉${dto.status === 'approved' ? '通过' : '被驳回'}`,
          content:
            dto.status === 'approved'
              ? `你对店铺「${appeal.shopName || appeal.shopId}」评价的申诉已通过，评价已恢复展示。${note ? `处理说明：${note}` : ''}`
              : `你对店铺「${appeal.shopName || appeal.shopId}」评价的申诉被驳回。原因：${note}`,
          relatedType: 'shop_rating',
          relatedId: Number(appeal.ratingId),
          extra: {
            appealId,
            ratingId: Number(appeal.ratingId),
            shopId: Number(appeal.shopId),
            itemType: 'rating_appeal',
            itemTypeLabel: '评价申诉',
            status: dto.status,
            result,
            reason: note,
            relatedLabel: appeal.shopName || `店铺 #${appeal.shopId}`,
            detailPath: `/pages/my-ratings/index?id=${appeal.ratingId}`,
            detailLabel: '查看我的评价',
          },
          eventKey: `rating_appeal:${appealId}:${dto.status}`,
        },
        manager,
      );
    });
    await this.auditService.logRating({
      shopId: Number(appeal.shopId),
      ratingId: Number(appeal.ratingId),
      operatorId: adminId,
      operatorRole: adminRole || 'admin',
      action: dto.status === 'approved' ? 'appeal_approved' : 'appeal_rejected',
      oldScore: Number(appeal.score),
      newScore: Number(appeal.score),
      reason: note || result,
    });
    return this.adminListRatingAppeals({ status: undefined, page: 1, pageSize: 50 }).then((res) => ({
      id: appealId,
      status: dto.status,
      ratingId: Number(appeal.ratingId),
      shopId: Number(appeal.shopId),
      result,
      reviewNote: note,
      handledAt: new Date().toISOString(),
      listTotal: res.total,
    }));
  }

  private serializePublicRating(row: any) {
    return {
      id: Number(row.id),
      shopId: Number(row.shopId),
      userId: row.userId,
      user: {
        id: row.userId,
        nickname: row.userNickname || '未设置昵称',
        avatarUrl: row.userAvatarUrl || '',
      },
      userNickname: row.userNickname || '未设置昵称',
      score: Number(row.score),
      review: row.review || '',
      status: row.status || 'active',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private serializeAdminRating(row: any) {
    return {
      ...this.serializePublicRating(row),
      shopName: row.shopName || '',
      hiddenReason: row.hiddenReason || '',
      handledBy: row.handledBy || null,
      handledAt: row.handledAt || null,
      handlerName: row.handlerName || '',
      pendingReports: Number(row.pendingReports || 0),
    };
  }

  private serializeAdminRatingRow(row: any) {
    return {
      id: Number(row.id),
      shopId: Number(row.shopId),
      adminId: row.adminId,
      score: Number(row.score),
      comment: row.comment || '',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
