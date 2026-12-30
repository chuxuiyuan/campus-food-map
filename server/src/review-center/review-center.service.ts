import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { PostsService } from '../community/posts.service';
import { PollsService } from '../community/polls.service';
import { RatingsService } from '../ratings/ratings.service';
import { ShopsService } from '../shops/shops.service';
import { NotificationsService } from '../social/notifications.service';
import {
  NextReviewItemQueryDto,
  ReviewAction,
  ReviewBatchDto,
  ReviewItemActionDto,
  ReviewItemType,
  ReviewQueueQueryDto,
  SaveReviewDraftDto,
  SubmitAvgPriceSuggestionDto,
  SubmitDishSuggestionDto,
  SubmitShopEditDto,
} from './dto/review-center.dto';

const TYPE_LABELS: Record<string, string> = {
  shop: '新店铺',
  dish: '推荐菜',
  price: '人均建议',
  shop_edit: '店铺修改',
  report: '举报',
  appeal: '评价申诉',
  poll_report: '投票举报',
};

const SUBMISSION_TABLE: Record<string, string> = {
  dish: 'dish_suggestions',
  price: 'avg_price_suggestions',
  shop_edit: 'shop_edit_requests',
};

/** 审核员 / 运营 / 管理员 / 超级管理员：动作权限逐级放开 */
const REVIEW_ROLES = ['reviewer', 'operator', 'admin', 'super_admin'];
const OPERATOR_ROLES = ['operator', 'admin', 'super_admin'];

const SHOP_EDIT_FIELDS = [
  'name',
  'location',
  'price',
  'business_hours',
  'description',
  'tags',
] as const;

@Injectable()
export class ReviewCenterService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly shopsService: ShopsService,
    private readonly postsService: PostsService,
    private readonly pollsService: PollsService,
    private readonly ratingsService: RatingsService,
  ) {}

  /* ───────────────────────── 队列聚合 ───────────────────────── */

  private readonly itemsCte = `
    WITH items AS (
      SELECT 'shop'::text AS type, s.id AS record_id, s.id AS shop_id, s.name AS shop_name,
             s.submitted_by AS submitter_id, s.created_at,
             CASE s.status WHEN 'published' THEN 'approved' WHEN 'offline' THEN 'hidden' ELSE s.status END AS status,
             '店铺上传：' || s.name AS title,
             '人均 ' || to_char(s.price, 'FM9999990.00') || ' 元 · 来源 ' ||
               CASE WHEN s.source = 'user' THEN '用户提交' ELSE '管理端' END AS summary,
             s.review_note AS reason, NULL::text AS target_type, NULL::numeric AS amount, s.name AS item_name
      FROM shops s
      UNION ALL
      SELECT 'dish', d.id, d.shop_id, sh.name, d.user_id, d.created_at, d.status,
             '推荐菜：' || d.name,
             CASE WHEN d.price IS NULL THEN '未填写参考价'
                  ELSE '参考价 ' || to_char(d.price, 'FM9999990.00') || ' 元' END,
             d.note, NULL, d.price, d.name
      FROM dish_suggestions d JOIN shops sh ON sh.id = d.shop_id
      UNION ALL
      SELECT 'price', a.id, a.shop_id, sh.name, a.user_id, a.created_at, a.status,
             '人均建议：' || to_char(a.amount, 'FM9999990.00') || ' 元',
             '当前正式人均 ' || to_char(sh.price, 'FM9999990.00') || ' 元',
             a.note, NULL, a.amount, NULL
      FROM avg_price_suggestions a JOIN shops sh ON sh.id = a.shop_id
      UNION ALL
      SELECT 'shop_edit', e.id, e.shop_id, sh.name, e.user_id, e.created_at, e.status,
             '店铺修改：' || sh.name,
             left(e.payload::text, 120), e.note, NULL, NULL, NULL
      FROM shop_edit_requests e JOIN shops sh ON sh.id = e.shop_id
      UNION ALL
      SELECT 'report', r.id,
             CASE WHEN r.target_type = 'rating' THEN sr.shop_id ELSE NULL END,
             COALESCE(s.name, ''), r.reporter_id, r.created_at,
             CASE r.status WHEN 'resolved' THEN 'approved' ELSE r.status END,
             '举报：' || CASE r.target_type WHEN 'post' THEN '帖子' WHEN 'comment' THEN '评论'
                                             WHEN 'message' THEN '私信' ELSE '评价' END,
             '目标 ID ' || r.target_id::text, r.reason, r.target_type, NULL, NULL
      FROM reports r
      LEFT JOIN shop_ratings sr ON r.target_type = 'rating' AND sr.id = r.target_id
      LEFT JOIN shops s ON s.id = sr.shop_id
      UNION ALL
      SELECT 'appeal', ap.id, sr.shop_id, COALESCE(s.name, ''), ap.user_id, ap.created_at, ap.status,
             '评价申诉', '评分 ID ' || ap.rating_id::text, ap.reason, NULL, NULL, NULL
      FROM rating_appeals ap
      LEFT JOIN shop_ratings sr ON sr.id = ap.rating_id
      LEFT JOIN shops s ON s.id = sr.shop_id
      UNION ALL
      SELECT 'poll_report', pr.id, NULL, '', pr.reporter_id, pr.created_at,
             CASE WHEN pr.status IN ('accepted', 'resolved') THEN 'approved' ELSE pr.status END,
             '投票举报：' || CASE pr.target_type WHEN 'poll' THEN '投票' WHEN 'option' THEN '选项'
                                                  WHEN 'post' THEN '帖子' ELSE '评论' END,
             '目标 ID ' || pr.target_id::text, pr.reason, pr.target_type, NULL, NULL
      FROM poll_reports pr
    ),
    enriched AS (
      SELECT i.*,
             EXTRACT(EPOCH FROM (NOW() - i.created_at)) / 3600 AS age_hours,
             COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS submitter_name
      FROM items i
      LEFT JOIN profiles p ON p.id = i.submitter_id
    )
  `;

  async overview() {
    const rows = await this.dataSource.query(
      `${this.itemsCte}
       SELECT
         COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
         COUNT(*) FILTER (WHERE created_at >= date_trunc('day', NOW()))::int AS today_new,
         COUNT(*) FILTER (
           WHERE status = 'pending' AND (type IN ('report', 'appeal', 'poll_report') OR age_hours > 24)
         )::int AS high_priority,
         COUNT(*) FILTER (WHERE status = 'pending' AND age_hours > 48)::int AS overdue
       FROM enriched`,
    );
    const byTypeRows = await this.dataSource.query(
      `${this.itemsCte}
       SELECT type, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
              COUNT(*)::int AS total
       FROM enriched GROUP BY type`,
    );
    const byType = byTypeRows
      .map((row: any) => ({
        type: row.type,
        label: TYPE_LABELS[row.type] || row.type,
        pending: Number(row.pending || 0),
        total: Number(row.total || 0),
      }))
      .sort((a: any, b: any) => b.pending - a.pending);
    const stat = rows[0] || {};
    return {
      pending: Number(stat.pending || 0),
      todayNew: Number(stat.today_new || 0),
      highPriority: Number(stat.high_priority || 0),
      overdue: Number(stat.overdue || 0),
      byType,
    };
  }

  async queue(query: ReviewQueueQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 20));
    const status = query.status || 'pending';
    const conditions: string[] = [];
    const params: any[] = [];

    if (query.type && query.type !== 'all') {
      params.push(query.type);
      conditions.push(`type = $${params.length}`);
    }
    if (status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (query.shopId) {
      params.push(Number(query.shopId));
      conditions.push(`shop_id = $${params.length}`);
    }
    if (query.submitter && query.submitter.trim()) {
      params.push(`%${query.submitter.trim()}%`);
      params.push(query.submitter.trim());
      conditions.push(
        `(submitter_name ILIKE $${params.length - 1} OR submitter_id::text = $${params.length})`,
      );
    }
    if (query.from && query.from.trim()) {
      params.push(query.from.trim());
      conditions.push(`created_at >= $${params.length}::date`);
    }
    if (query.to && query.to.trim()) {
      params.push(query.to.trim());
      conditions.push(`created_at < ($${params.length}::date + INTERVAL '1 day')`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(shop_name ILIKE $${idx} OR item_name ILIKE $${idx} OR submitter_name ILIKE $${idx} OR reason ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await this.dataSource.query(
      `${this.itemsCte}
       SELECT * FROM enriched ${where}
       ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END,
                CASE WHEN type IN ('report', 'appeal', 'poll_report') AND status = 'pending' THEN 0 ELSE 1 END,
                created_at DESC, record_id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `${this.itemsCte} SELECT COUNT(*)::int AS total FROM enriched ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    const hints = await this.buildDuplicateHints(rows);
    return {
      list: rows.map((row: any) => this.serializeItem(row, hints)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async next(query: NextReviewItemQueryDto) {
    const params: any[] = [];
    let typeFilter = '';
    if (query.type && query.type !== 'all') {
      params.push(query.type);
      typeFilter = `AND type = $${params.length}`;
    }
    let shopFilter = '';
    if (query.shopId) {
      params.push(Number(query.shopId));
      shopFilter = `AND shop_id = $${params.length}`;
    }
    let cursorFilter = '';
    if (query.currentKey) {
      const [type, idRaw] = String(query.currentKey).split(':');
      const recordId = Number(idRaw);
      if (type && Number.isInteger(recordId)) {
        const cursorRows = await this.dataSource.query(
          `${this.itemsCte} SELECT created_at FROM items WHERE type = $1 AND record_id = $2 LIMIT 1`,
          [type, recordId],
        );
        if (cursorRows.length) {
          params.push(cursorRows[0].created_at);
          cursorFilter = `AND created_at < $${params.length}`;
        }
      }
    }
    const rows = await this.dataSource.query(
      `${this.itemsCte}
       SELECT * FROM enriched
       WHERE status = 'pending' ${typeFilter} ${shopFilter} ${cursorFilter}
       ORDER BY created_at DESC, record_id DESC
       LIMIT 1`,
      params,
    );
    if (!rows.length) return { item: null };
    const hints = await this.buildDuplicateHints(rows);
    return { item: this.serializeItem(rows[0], hints) };
  }

  /* ───────────────────────── 店铺聚合审核页 ───────────────────────── */

  async shopDetail(shopId: number) {
    const shopRows = await this.dataSource.query(
      `SELECT s.id, s.name, s.status, s.price, s.location, s.business_hours AS "businessHours",
              s.description, s.tags, s.image_url AS "imageUrl", s.source,
              s.review_note AS "reviewNote", s.created_at AS "createdAt",
              s.avg_price_source AS "avgPriceSource",
              COALESCE(NULLIF(btrim(c.name), ''), '') AS "categoryName",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName",
              COALESCE(NULLIF(btrim(rv.nickname), ''), '') AS "reviewerName"
       FROM shops s
       LEFT JOIN categories c ON c.id = s.category_id
       LEFT JOIN profiles p ON p.id = s.submitted_by
       LEFT JOIN profiles rv ON rv.id = s.reviewed_by
       WHERE s.id = $1 LIMIT 1`,
      [shopId],
    );
    if (!shopRows.length) throw new NotFoundException('店铺不存在');
    const shop = shopRows[0];

    const dishPending = await this.dataSource.query(
      `SELECT d.id, d.name, d.price, d.note, d.status, d.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName"
       FROM dish_suggestions d
       LEFT JOIN profiles p ON p.id = d.user_id
       WHERE d.shop_id = $1 AND d.status = 'pending'
       ORDER BY d.created_at DESC, d.id DESC`,
      [shopId],
    );
    const dishApproved = await this.dataSource.query(
      `SELECT id, name, price, description, sort FROM dishes WHERE shop_id = $1 ORDER BY sort ASC, id ASC`,
      [shopId],
    );
    const priceRows = await this.dataSource.query(
      `SELECT a.id, a.amount, a.note, a.status, a.evidence_count AS "evidenceCount",
              a.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName"
       FROM avg_price_suggestions a
       LEFT JOIN profiles p ON p.id = a.user_id
       WHERE a.shop_id = $1 AND a.status = 'pending'
       ORDER BY a.created_at DESC, a.id DESC`,
      [shopId],
    );
    const pricePending = priceRows.map((row: any) => ({
      id: Number(row.id),
      amount: Number(row.amount),
      note: row.note || '',
      status: row.status,
      evidenceCount: Number(row.evidenceCount || 0),
      createdAt: row.createdAt,
      submitterName: row.submitterName,
    }));
    const priceApproved = await this.dataSource.query(
      `SELECT a.id, a.amount, a.note, a.reviewed_at AS "reviewedAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName"
       FROM avg_price_suggestions a
       LEFT JOIN profiles p ON p.id = a.user_id
       WHERE a.shop_id = $1 AND a.status = 'approved'
       ORDER BY a.reviewed_at DESC NULLS LAST, a.id DESC
       LIMIT 10`,
      [shopId],
    );
    const priceSummary = this.summarizePriceSuggestions(pricePending, Number(shop.price || 0));

    const editRequests = await this.dataSource.query(
      `SELECT e.id, e.payload, e.note, e.status, e.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName"
       FROM shop_edit_requests e
       LEFT JOIN profiles p ON p.id = e.user_id
       WHERE e.shop_id = $1 AND e.status = 'pending'
       ORDER BY e.created_at DESC, e.id DESC`,
      [shopId],
    );

    const reports = await this.dataSource.query(
      `SELECT r.id, r.target_type AS "targetType", r.target_id AS "targetId", r.reason,
              r.status, r.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "reporterName"
       FROM reports r
       LEFT JOIN profiles p ON p.id = r.reporter_id
       LEFT JOIN shop_ratings sr ON r.target_type = 'rating' AND sr.id = r.target_id
       WHERE r.status = 'pending' AND sr.shop_id = $1
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 20`,
      [shopId],
    );

    const appeals = await this.dataSource.query(
      `SELECT ap.id, ap.rating_id AS "ratingId", ap.reason, ap.status, ap.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS "submitterName"
       FROM rating_appeals ap
       LEFT JOIN profiles p ON p.id = ap.user_id
       LEFT JOIN shop_ratings sr ON sr.id = ap.rating_id
       WHERE ap.status = 'pending' AND sr.shop_id = $1
       ORDER BY ap.created_at DESC, ap.id DESC
       LIMIT 20`,
      [shopId],
    );

    const historyRows = await this.dataSource.query(
      `SELECT 'shop_review' AS source, r.id, r.status, r.reason, r.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(p.nickname), ''), '') AS "operatorName"
       FROM shop_reviews r
       LEFT JOIN profiles p ON p.id = r.reviewer_id
       WHERE r.shop_id = $1
       UNION ALL
       SELECT 'operation_log', o.id, o.action AS status, o.reason, o.created_at,
              COALESCE(NULLIF(btrim(p.nickname), ''), '') AS "operatorName"
       FROM admin_operation_logs o
       LEFT JOIN profiles p ON p.id = o.admin_id
       WHERE o.target_type = 'shop' AND o.target_id = $1::text
       ORDER BY "createdAt" DESC
       LIMIT 20`,
      [shopId],
    );

    const pendingCounts = {
      shop: shop.status === 'pending' ? 1 : 0,
      dish: dishPending.length,
      price: pricePending.length,
      shopEdit: editRequests.length,
      report: reports.length,
      appeal: appeals.length,
    };

    return {
      shop: {
        id: Number(shop.id),
        name: shop.name,
        status: shop.status,
        price: Number(shop.price || 0),
        avgPriceSource: shop.avgPriceSource || 'admin',
        location: shop.location || '',
        businessHours: shop.businessHours || '',
        description: shop.description || '',
        tags: shop.tags || [],
        imageUrl: shop.imageUrl || '',
        source: shop.source || 'admin',
        reviewNote: shop.reviewNote || '',
        categoryName: shop.categoryName,
        submitterName: shop.submitterName,
        reviewerName: shop.reviewerName,
        createdAt: shop.createdAt,
      },
      dishPending: dishPending.map((row: any) => ({
        id: Number(row.id),
        name: row.name,
        price: row.price === null ? null : Number(row.price),
        note: row.note || '',
        createdAt: row.createdAt,
        submitterName: row.submitterName,
      })),
      dishApproved: dishApproved.map((row: any) => ({
        id: Number(row.id),
        name: row.name,
        price: Number(row.price || 0),
        description: row.description || '',
      })),
      pricePending,
      priceApproved: priceApproved.map((row: any) => ({
        id: Number(row.id),
        amount: Number(row.amount),
        note: row.note || '',
        reviewedAt: row.reviewedAt,
        submitterName: row.submitterName,
      })),
      priceSummary,
      editRequests: editRequests.map((row: any) => ({
        id: Number(row.id),
        payload: row.payload || {},
        note: row.note || '',
        status: row.status,
        createdAt: row.createdAt,
        submitterName: row.submitterName,
      })),
      reports,
      appeals,
      history: historyRows.map((row: any) => ({
        id: Number(row.id),
        source: row.source,
        status: row.status,
        reason: row.reason || '',
        operatorName: row.operatorName || '',
        createdAt: row.createdAt,
      })),
      pendingCounts,
    };
  }

  /* ───────────────────────── 单条审核 ───────────────────────── */

  async act(admin: AuthUser, type: ReviewItemType, id: number, dto: ReviewItemActionDto) {
    if (!['shop', 'dish', 'price', 'shop_edit', 'report', 'appeal', 'poll_report'].includes(type)) {
      throw new BadRequestException('不支持的审核类型');
    }
    this.assertRole(admin.role, dto.action, type);
    const reason = String(dto.reason || '').trim();
    if (dto.action === 'reject' && !reason) {
      throw new BadRequestException('驳回必须填写原因');
    }
    if (dto.action === 'merge' && !dto.mergedIntoId) {
      throw new BadRequestException('合并必须选择目标记录');
    }

    if (type === 'shop') {
      return this.actShop(admin, id, dto.action, reason);
    }
    if (type === 'report') {
      await this.postsService.updateReportStatus(admin.id, id, {
        status: dto.action === 'approve' ? 'resolved' : 'rejected',
        reason: reason || undefined,
      });
      return { type, id, status: dto.action === 'approve' ? 'approved' : 'rejected' };
    }
    if (type === 'appeal') {
      await this.ratingsService.adminHandleRatingAppeal(id, admin.id, admin.role, {
        status: dto.action === 'approve' ? 'approved' : 'rejected',
        reason: reason || undefined,
      });
      return { type, id, status: dto.action === 'approve' ? 'approved' : 'rejected' };
    }
    if (type === 'poll_report') {
      await this.pollsService.updatePollReportStatus(admin.id, id, {
        status: dto.action === 'approve' ? 'accepted' : 'rejected',
        reason: reason || undefined,
      });
      return { type, id, status: dto.action === 'approve' ? 'approved' : 'rejected' };
    }
    return this.actSubmission(admin, type, id, dto.action, reason, dto.payload, dto.mergedIntoId);
  }

  async batch(admin: AuthUser, dto: ReviewBatchDto) {
    this.assertRole(admin.role, dto.action, dto.type);
    if (dto.type === 'price' && dto.action === 'approve') {
      throw new BadRequestException('人均建议不支持批量通过，请逐条确认正式人均');
    }
    const reason = String(dto.reason || '').trim();
    if (dto.action === 'reject' && !reason) {
      throw new BadRequestException('批量驳回必须填写统一原因');
    }
    const results: any[] = [];
    for (const id of dto.ids) {
      try {
        const result = await this.act(admin, dto.type, Number(id), {
          action: dto.action,
          reason,
        } as ReviewItemActionDto);
        results.push({ id, ok: true, result });
      } catch (error: any) {
        results.push({ id, ok: false, message: error?.message || '处理失败' });
      }
    }
    return {
      total: dto.ids.length,
      success: results.filter((item) => item.ok).length,
      failed: results.filter((item) => !item.ok).length,
      results,
    };
  }

  /* ───────────────────────── 草稿与常用原因 ───────────────────────── */

  async getDraft(adminId: string, scope = 'review_center') {
    const rows = await this.dataSource.query(
      `SELECT payload, updated_at AS "updatedAt" FROM review_drafts
       WHERE admin_id = $1 AND scope = $2 LIMIT 1`,
      [adminId, scope],
    );
    return rows.length ? { payload: rows[0].payload || {}, updatedAt: rows[0].updatedAt } : { payload: null, updatedAt: null };
  }

  async saveDraft(adminId: string, dto: SaveReviewDraftDto) {
    const scope = dto.scope || 'review_center';
    const payload = JSON.stringify(dto.payload || {});
    await this.dataSource.query(
      `INSERT INTO review_drafts (admin_id, scope, payload)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (admin_id, scope)
       DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
      [adminId, scope, payload],
    );
    return this.getDraft(adminId, scope);
  }

  async rejectReasons(type?: string) {
    const params: any[] = [];
    let where = `WHERE type = 'all'`;
    if (type) {
      where = `WHERE type IN ('all', $1)`;
      params.push(type);
    }
    const rows = await this.dataSource.query(
      `SELECT id, type, reason, sort FROM review_reject_reasons ${where} ORDER BY sort ASC, id ASC`,
      params,
    );
    return rows.map((row: any) => ({
      id: Number(row.id),
      type: row.type,
      reason: row.reason,
      sort: Number(row.sort || 0),
    }));
  }

  /* ───────────────────────── 用户提交（推荐菜 / 人均 / 店铺修改） ───────────────────────── */

  async submitDishSuggestion(userId: string, shopId: number, dto: SubmitDishSuggestionDto) {
    await this.assertShopPublished(shopId);
    await this.assertNickname(userId);
    const rows = await this.dataSource.query(
      `INSERT INTO dish_suggestions (shop_id, user_id, name, price, note, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING id, status, created_at AS "createdAt"`,
      [shopId, userId, dto.name.trim(), dto.price ?? null, String(dto.note || '').trim()],
    );
    return { id: Number(rows[0].id), status: rows[0].status, createdAt: rows[0].createdAt };
  }

  async submitAvgPriceSuggestion(userId: string, shopId: number, dto: SubmitAvgPriceSuggestionDto) {
    await this.assertShopPublished(shopId);
    await this.assertNickname(userId);
    const rows = await this.dataSource.query(
      `INSERT INTO avg_price_suggestions (shop_id, user_id, amount, note, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING id, status, created_at AS "createdAt"`,
      [shopId, userId, dto.amount, String(dto.note || '').trim()],
    );
    return { id: Number(rows[0].id), status: rows[0].status, createdAt: rows[0].createdAt };
  }

  async submitShopEditRequest(userId: string, shopId: number, dto: SubmitShopEditDto) {
    await this.assertShopPublished(shopId);
    await this.assertNickname(userId);
    const payload: Record<string, any> = {};
    for (const field of SHOP_EDIT_FIELDS) {
      if (dto.payload && Object.prototype.hasOwnProperty.call(dto.payload, field)) {
        payload[field] = dto.payload[field];
      }
    }
    if (!Object.keys(payload).length) {
      throw new BadRequestException('请至少修改一项店铺信息');
    }
    const rows = await this.dataSource.query(
      `INSERT INTO shop_edit_requests (shop_id, user_id, payload, note, status)
       VALUES ($1, $2, $3::jsonb, $4, 'pending')
       RETURNING id, status, created_at AS "createdAt"`,
      [shopId, userId, JSON.stringify(payload), String(dto.note || '').trim()],
    );
    return { id: Number(rows[0].id), status: rows[0].status, createdAt: rows[0].createdAt };
  }

  /* ───────────────────────── 内部实现 ───────────────────────── */

  private assertRole(role: string, action: ReviewAction, type: string) {
    const normalized = role || 'user';
    if (!REVIEW_ROLES.includes(normalized)) {
      throw new ForbiddenException('无权进行审核操作');
    }
    if (['hide', 'delete', 'approve_with_changes'].includes(action)) {
      if (!OPERATOR_ROLES.includes(normalized)) {
        throw new ForbiddenException('审核员无权执行该操作，请联系运营或管理员');
      }
    }
    if (type === 'price' && action === 'approve' && !OPERATOR_ROLES.includes(normalized)) {
      throw new ForbiddenException('审核员无权修改正式人均');
    }
    if (type === 'shop' && action === 'delete') {
      throw new BadRequestException('店铺不支持删除，请使用下架或驳回');
    }
  }

  private async actShop(admin: AuthUser, id: number, action: ReviewAction, reason: string) {
    if (action === 'approve') {
      await this.shopsService.approve(id, admin, reason);
      await this.auditService.logOperation({
        adminId: admin.id,
        action: 'review_shop_approve',
        targetType: 'shop',
        targetId: id,
        reason,
        oldValue: { status: 'pending' },
        newValue: { status: 'published' },
      });
      return { type: 'shop', id, status: 'approved' };
    }
    if (action === 'reject') {
      await this.shopsService.reject(id, admin, reason);
      await this.auditService.logOperation({
        adminId: admin.id,
        action: 'review_shop_reject',
        targetType: 'shop',
        targetId: id,
        reason,
        oldValue: { status: 'pending' },
        newValue: { status: 'rejected' },
      });
      return { type: 'shop', id, status: 'rejected' };
    }
    if (action === 'hide') {
      await this.shopsService.offline(id, admin);
      await this.auditService.logOperation({
        adminId: admin.id,
        action: 'review_shop_hide',
        targetType: 'shop',
        targetId: id,
        reason,
        oldValue: { status: 'published' },
        newValue: { status: 'offline' },
      });
      return { type: 'shop', id, status: 'hidden' };
    }
    throw new BadRequestException('店铺审核仅支持通过、驳回与下架');
  }

  private async actSubmission(
    admin: AuthUser,
    type: ReviewItemType,
    id: number,
    action: ReviewAction,
    reason: string,
    payload?: Record<string, any>,
    mergedIntoId?: number,
  ) {
    const table = SUBMISSION_TABLE[type];
    if (!table) throw new BadRequestException('不支持的审核类型');
    const result = await this.dataSource.transaction(async (manager) => {
      const rows = await manager.query(
        `SELECT * FROM ${table} WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!rows.length) throw new NotFoundException('待审核记录不存在');
      const record = rows[0];
      if (record.status !== 'pending') {
        throw new BadRequestException('该记录已处理，无法重复操作');
      }
      const shopId = Number(record.shop_id);
      const statusByAction: Record<string, string> = {
        approve: 'approved',
        approve_with_changes: 'approved',
        reject: 'rejected',
        hide: 'hidden',
        delete: 'deleted',
        duplicate: 'duplicate',
        merge: 'merged',
      };
      let nextStatus: string = statusByAction[action] || 'pending';

      const oldValue: Record<string, any> = {
        status: record.status,
        name: record.name || null,
        amount: record.amount === undefined ? null : Number(record.amount),
        payload: record.payload || null,
      };
      const newValue: Record<string, any> = { status: nextStatus };

      if (nextStatus === 'approved') {
        if (type === 'dish') {
          const name = String(payload?.name || record.name || '').trim();
          const price = payload?.price !== undefined ? Number(payload.price) : record.price;
          if (!name) throw new BadRequestException('推荐菜名称不能为空');
          await manager.query(
            `UPDATE dish_suggestions SET name = $2, price = $3 WHERE id = $1`,
            [id, name, price === null || price === undefined ? null : Number(price)],
          );
          await manager.query(
            `INSERT INTO dishes (shop_id, name, price, description, sort)
             SELECT $1::int, $2::text, COALESCE($3::numeric, 0), '', 0
             WHERE NOT EXISTS (
               SELECT 1 FROM dishes WHERE shop_id = $1::int AND lower(btrim(name)) = lower(btrim($2::text))
             )`,
            [shopId, name, price === null || price === undefined ? null : Number(price)],
          );
          newValue.name = name;
          newValue.price = price === null || price === undefined ? null : Number(price);
        } else if (type === 'price') {
          const amount = payload?.amount !== undefined ? Number(payload.amount) : Number(record.amount);
          if (!Number.isFinite(amount) || amount <= 0) {
            throw new BadRequestException('正式人均必须大于 0');
          }
          await manager.query(
            `UPDATE avg_price_suggestions SET amount = $2 WHERE id = $1`,
            [id, amount],
          );
          const shopRows = await manager.query(
            `SELECT price FROM shops WHERE id = $1 LIMIT 1`,
            [shopId],
          );
          await manager.query(
            `UPDATE shops
             SET price = $2, avg_price_source = 'suggestion',
                 avg_price_updated_by = $3, avg_price_updated_at = NOW(), updated_at = NOW()
             WHERE id = $1`,
            [shopId, amount, admin.id],
          );
          newValue.amount = amount;
          newValue.officialPrice = amount;
          oldValue.officialPrice = shopRows.length ? Number(shopRows[0].price || 0) : null;
        } else if (type === 'shop_edit') {
          const merged = { ...(record.payload || {}), ...(payload || {}) };
          const fields: string[] = [];
          const values: any[] = [];
          for (const field of SHOP_EDIT_FIELDS) {
            if (merged[field] === undefined || merged[field] === null) continue;
            values.push(merged[field]);
            fields.push(`${field} = $${values.length}`);
          }
          if (fields.length) {
            values.push(shopId);
            await manager.query(
              `UPDATE shops SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${values.length}`,
              values,
            );
          }
          newValue.payload = merged;
        }
      }

      const patchFields: string[] = [
        'status = $2',
        'review_note = $3',
        'reviewed_by = $4',
        'reviewed_at = NOW()',
        'updated_at = NOW()',
      ];
      const patchValues: any[] = [id, nextStatus, reason, admin.id];
      if (action === 'merge' && mergedIntoId) {
        patchFields.push(`merged_into_id = $${patchValues.length + 1}`);
        patchValues.push(mergedIntoId);
        newValue.mergedIntoId = mergedIntoId;
      }
      await manager.query(
        `UPDATE ${table} SET ${patchFields.join(', ')} WHERE id = $1`,
        patchValues,
      );

      await this.auditService.logOperation(
        {
          adminId: admin.id,
          action: `review_${type}_${action}`,
          targetType: type,
          targetId: id,
          reason,
          oldValue,
          newValue: { ...newValue, status: nextStatus },
        },
        manager,
      );

      await this.notifySubmitter(manager, type, record, shopId, nextStatus, reason, admin.role);

      return { type, id, status: nextStatus };
    });
    return result;
  }

  private async notifySubmitter(
    manager: any,
    type: string,
    record: any,
    shopId: number,
    status: string,
    reason: string,
    role: string,
  ) {
    if (!record.user_id) return;
    if (['hidden', 'deleted', 'duplicate', 'merged'].includes(status)) return;
    const shopRows = await manager.query(`SELECT name FROM shops WHERE id = $1 LIMIT 1`, [shopId]);
    const shopName = shopRows.length ? shopRows[0].name : '';
    const itemLabel = TYPE_LABELS[type] || '内容';
    const resultLabel = status === 'approved' ? '审核通过' : '审核驳回';
    const detailPath = `/pages/detail/detail?id=${shopId}`;
    await this.notificationsService.create(
      {
        userId: record.user_id,
        type: 'suggestion_review',
        title: `${itemLabel}${resultLabel}`,
        content: status === 'approved'
          ? `你提交的${itemLabel}（店铺：${shopName}）已通过审核。${reason ? `说明：${reason}` : ''}`
          : `你提交的${itemLabel}（店铺：${shopName}）未通过审核。原因：${reason}`,
        relatedType: type,
        relatedId: Number(record.id),
        extra: {
          itemType: 'suggestion_review',
          itemTypeLabel: itemLabel,
          status,
          result: resultLabel,
          reason,
          relatedLabel: shopName,
          detailPath,
          detailLabel: '查看店铺',
          roleLabel: role,
        },
        eventKey: `suggestion_review:${type}:${record.id}:${status}`,
      },
      manager,
    );
  }

  private serializeItem(row: any, hints: Map<string, string[]>) {
    const key = `${row.type}:${row.record_id}`;
    const ageHours = Number(row.age_hours || 0);
    const isPending = row.status === 'pending';
    return {
      key,
      type: row.type,
      typeLabel: TYPE_LABELS[row.type] || row.type,
      recordId: Number(row.record_id),
      shopId: row.shop_id === null ? null : Number(row.shop_id),
      shopName: row.shop_name || '',
      submitterId: row.submitter_id || null,
      submitterName: row.submitter_name || '未设置昵称',
      title: row.title || '',
      summary: row.summary || '',
      reason: row.reason || '',
      targetType: row.target_type || '',
      status: row.status,
      statusLabel: this.statusLabel(row.status),
      priority: isPending && (['report', 'appeal', 'poll_report'].includes(row.type) || ageHours > 24)
        ? 'high'
        : 'normal',
      overdue: isPending && ageHours > 48,
      ageHours: Math.round(ageHours * 10) / 10,
      createdAt: row.created_at,
      duplicateHints: hints.get(key) || [],
    };
  }

  private statusLabel(status: string) {
    const map: Record<string, string> = {
      pending: '待审核',
      approved: '已通过',
      rejected: '已驳回',
      hidden: '已隐藏',
      deleted: '已删除',
      duplicate: '已标记重复',
      merged: '已合并',
    };
    return map[status] || status;
  }

  private async buildDuplicateHints(rows: any[]): Promise<Map<string, string[]>> {
    const hints = new Map<string, string[]>();
    const dishIds = rows.filter((row) => row.type === 'dish').map((row) => Number(row.record_id));
    const priceIds = rows.filter((row) => row.type === 'price').map((row) => Number(row.record_id));
    const reportIds = rows.filter((row) => row.type === 'report').map((row) => Number(row.record_id));

    if (dishIds.length) {
      const dupRows = await this.dataSource.query(
        `SELECT d.id, COUNT(*)::int AS cnt
         FROM dish_suggestions d
         JOIN dish_suggestions o
           ON o.shop_id = d.shop_id AND o.status = 'pending' AND o.id <> d.id
          AND lower(btrim(o.name)) = lower(btrim(d.name))
         WHERE d.id = ANY($1::int[])
         GROUP BY d.id`,
        [dishIds],
      );
      for (const row of dupRows) {
        this.pushHint(hints, `dish:${row.id}`, `同店已有同名推荐菜 ${row.cnt} 条`);
      }
    }
    if (priceIds.length) {
      const dupRows = await this.dataSource.query(
        `SELECT a.id, COUNT(*)::int AS cnt
         FROM avg_price_suggestions a
         JOIN avg_price_suggestions o
           ON o.shop_id = a.shop_id AND o.status = 'pending' AND o.id <> a.id
          AND ABS(o.amount - a.amount) <= 2
         WHERE a.id = ANY($1::int[])
         GROUP BY a.id`,
        [priceIds],
      );
      for (const row of dupRows) {
        this.pushHint(hints, `price:${row.id}`, `同店相近金额建议 ${row.cnt} 条`);
      }
    }
    if (reportIds.length) {
      const dupRows = await this.dataSource.query(
        `SELECT r.id, COUNT(*)::int AS cnt
         FROM reports r
         JOIN reports o
           ON o.target_type = r.target_type AND o.target_id = r.target_id
          AND o.status = 'pending' AND o.id <> r.id
         WHERE r.id = ANY($1::int[])
         GROUP BY r.id`,
        [reportIds],
      );
      for (const row of dupRows) {
        this.pushHint(hints, `report:${row.id}`, `同目标举报 ${row.cnt} 条`);
      }
    }
    return hints;
  }

  private pushHint(map: Map<string, string[]>, key: string, hint: string) {
    const list = map.get(key) || [];
    list.push(hint);
    map.set(key, list);
  }

  private summarizePriceSuggestions(items: any[], officialPrice: number) {
    if (!items.length) {
      return {
        count: 0,
        min: null,
        max: null,
        average: null,
        latestAt: null,
        evidenceCount: 0,
        officialPrice,
        differs: false,
      };
    }
    const amounts = items.map((item) => Number(item.amount));
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    const average = Math.round((amounts.reduce((sum, value) => sum + value, 0) / amounts.length) * 100) / 100;
    const evidenceCount = items.reduce((sum, item) => sum + Number(item.evidenceCount || 0), 0);
    const latestAt = items.reduce(
      (latest: string | null, item) =>
        !latest || new Date(item.createdAt).getTime() > new Date(latest).getTime() ? item.createdAt : latest,
      null,
    );
    return {
      count: items.length,
      min,
      max,
      average,
      latestAt,
      evidenceCount,
      officialPrice,
      differs: officialPrice < min || officialPrice > max,
    };
  }

  private async assertShopPublished(shopId: number) {
    const rows = await this.dataSource.query(
      `SELECT id FROM shops WHERE id = $1 AND status = 'published' LIMIT 1`,
      [shopId],
    );
    if (!rows.length) throw new NotFoundException('店铺不存在或未上架');
  }

  private async assertNickname(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(NULLIF(btrim(nickname), ''), '') AS nickname FROM profiles WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (!rows.length || !rows[0].nickname) {
      throw new BadRequestException('请先在个人资料中完善昵称后再提交');
    }
  }
}
