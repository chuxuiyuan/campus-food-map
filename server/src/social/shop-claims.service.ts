import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AdminShopClaimsQueryDto,
  CreateShopClaimDto,
} from './dto/social.dto';
import { NotificationsService } from './notifications.service';

@Injectable()
export class ShopClaimsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
  ) {}

  async create(userId: string, dto: CreateShopClaimDto) {
    const shopId = Number(dto.shopId);
    const shops = await this.dataSource.query(
      `SELECT s.id, s.name, s.status, c.status AS "categoryStatus"
       FROM shops s LEFT JOIN categories c ON c.id = s.category_id
       WHERE s.id = $1 LIMIT 1`,
      [shopId],
    );
    if (!shops.length) throw new NotFoundException('店铺不存在');
    if (shops[0].status !== 'published' || shops[0].categoryStatus !== 'active') {
      throw new BadRequestException('只能认领已上架的店铺');
    }

    const approved = await this.dataSource.query(
      `SELECT id FROM shop_claims WHERE shop_id = $1 AND status = 'approved' LIMIT 1`,
      [shopId],
    );
    if (approved.length) throw new ConflictException('该店铺已被其他用户认领');

    const duplicated = await this.dataSource.query(
      `SELECT id FROM shop_claims
       WHERE shop_id = $1 AND applicant_id = $2 AND status IN ('pending', 'approved')
       LIMIT 1`,
      [shopId, userId],
    );
    if (duplicated.length) {
      throw new ConflictException('你已提交过该店铺的认领申请，请等待管理员审核');
    }

    const contact = String(dto.contact || '').trim();
    const reason = String(dto.reason || '').trim();
    if (!contact) throw new BadRequestException('请填写联系方式');
    if (!reason) throw new BadRequestException('请填写申请人说明');

    // applicant_id 始终使用当前登录账号，忽略前端传入的 user_id / applicant_id / applicantId
    const inserted = await this.dataSource.query(
      `INSERT INTO shop_claims (shop_id, applicant_id, contact, reason, status, review_note, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'pending', '', NOW(), NOW())
       RETURNING id`,
      [shopId, userId, contact.slice(0, 100), reason.slice(0, 1000)],
    );
    return this.getClaimDetail(Number(inserted[0].id));
  }

  async listMine(userId: string) {
    const rows = await this.dataSource.query(
      `${this.claimSelectSql()}
       WHERE sc.applicant_id = $1
       ORDER BY sc.created_at DESC, sc.id DESC`,
      [userId],
    );
    return {
      list: rows.map((row: any) => this.serializeClaim(row)),
      total: rows.length,
    };
  }

  async adminList(query: AdminShopClaimsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`sc.status = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(s.name ILIKE $${idx} OR COALESCE(pa.nickname, '') ILIKE $${idx} OR sc.contact ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `${this.claimSelectSql()}
       ${where}
       ORDER BY (sc.status = 'pending') DESC, sc.created_at DESC, sc.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM shop_claims sc
       LEFT JOIN shops s ON s.id = sc.shop_id
       LEFT JOIN profiles pa ON pa.id = sc.applicant_id
       ${where}`,
      params,
    );
    const countByStatus = await this.dataSource.query(
      `SELECT status, COUNT(*)::int AS count FROM shop_claims GROUP BY status`,
    );
    const counts: Record<string, number> = { pending: 0, approved: 0, rejected: 0, revoked: 0 };
    for (const row of countByStatus) counts[row.status] = Number(row.count || 0);
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeClaim(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      counts,
    };
  }

  async approve(adminId: string, id: number, reviewNote = '') {
    const claim = await this.findClaimOrFail(id);
    if (claim.status !== 'pending') {
      throw new BadRequestException('只能审核待处理的认领申请');
    }
    const existingApproved = await this.dataSource.query(
      `SELECT id FROM shop_claims WHERE shop_id = $1 AND status = 'approved' AND id <> $2 LIMIT 1`,
      [claim.shopId, id],
    );
    if (existingApproved.length) {
      throw new ConflictException('该店铺已有有效认领者，请先解除原认领关系');
    }
    const note = String(reviewNote || '').trim().slice(0, 500);

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE shop_claims
         SET status = 'approved', review_note = $3, reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND status = 'pending'`,
        [id, adminId, note],
      );
      const rejectedResult = await manager.query(
        `UPDATE shop_claims
         SET status = 'rejected', review_note = '该店铺已由其他申请人认领',
             reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE shop_id = $1 AND id <> $3 AND status = 'pending'
         RETURNING applicant_id`,
        [claim.shopId, adminId, id],
      );
      // TypeORM UPDATE ... RETURNING 返回 [rows, rowCount]
      const rejectedOthers = Array.isArray(rejectedResult)
        && rejectedResult.length === 2
        && Array.isArray(rejectedResult[0])
        ? rejectedResult[0]
        : rejectedResult;
      await this.notificationsService.create(
        {
          userId: claim.applicantId,
          type: 'merchant_claim',
          title: '商家认领审核通过',
          content: note
            ? `你认领的店铺「${claim.shopName}」已通过审核，现在可以维护店铺基础信息。审核说明：${note}`
            : `你认领的店铺「${claim.shopName}」已通过审核，现在可以维护店铺基础信息。`,
          relatedType: 'shop_claim',
          relatedId: id,
          extra: {
            shopId: claim.shopId,
            claimId: id,
            itemType: 'merchant_claim',
            itemTypeLabel: '商家认领',
            status: 'approved',
            result: '审核通过',
            reason: note,
            relatedLabel: claim.shopName,
            detailPath: `/pages/shop-claims/index?claimId=${id}&shopId=${claim.shopId}`,
            detailLabel: '查看认领申请',
          },
          eventKey: `merchant_claim:${id}:approved`,
        },
        manager,
      );
      for (const row of rejectedOthers) {
        await this.notificationsService.create(
          {
            userId: row.applicant_id,
            type: 'merchant_claim',
            title: '商家认领未通过',
            content: `你认领的店铺「${claim.shopName}」未通过审核：该店铺已由其他申请人认领。`,
            relatedType: 'shop_claim',
            relatedId: id,
            extra: {
              shopId: claim.shopId,
              claimantId: id,
              itemType: 'merchant_claim',
              itemTypeLabel: '商家认领',
              status: 'rejected',
              result: '审核驳回',
              reason: '该店铺已由其他申请人认领',
              relatedLabel: claim.shopName,
              detailPath: '/pages/shop-claims/index',
              detailLabel: '查看认领申请',
            },
            eventKey: `merchant_claim:${id}:other_rejected:${row.applicant_id}`,
          },
          manager,
        );
      }
    });
    return this.getClaimDetail(id);
  }

  async reject(adminId: string, id: number, reviewNote: string) {
    const note = typeof reviewNote === 'string' ? reviewNote.trim() : '';
    if (!note) throw new BadRequestException('请填写驳回原因');
    const claim = await this.findClaimOrFail(id);
    if (claim.status !== 'pending') {
      throw new BadRequestException('只能驳回待处理的认领申请');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE shop_claims
         SET status = 'rejected', review_note = $3, reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND status = 'pending'`,
        [id, adminId, note.slice(0, 500)],
      );
      await this.notificationsService.create(
        {
          userId: claim.applicantId,
          type: 'merchant_claim',
          title: '商家认领审核未通过',
          content: `你认领的店铺「${claim.shopName}」未通过审核：${note.slice(0, 500)}`,
          relatedType: 'shop_claim',
          relatedId: id,
          extra: {
            shopId: claim.shopId,
            claimId: id,
            itemType: 'merchant_claim',
            itemTypeLabel: '商家认领',
            status: 'rejected',
            result: '审核驳回',
            reason: note.slice(0, 500),
            relatedLabel: claim.shopName,
            detailPath: `/pages/shop-claims/index?claimId=${id}&shopId=${claim.shopId}`,
            detailLabel: '查看认领申请',
          },
          eventKey: `merchant_claim:${id}:rejected`,
        },
        manager,
      );
    });
    return this.getClaimDetail(id);
  }

  async revoke(adminId: string, id: number) {
    const claim = await this.findClaimOrFail(id);
    if (claim.status !== 'approved') {
      throw new BadRequestException('只能解除已通过的认领关系');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE shop_claims
         SET status = 'revoked', review_note = '管理员解除认领关系',
             reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND status = 'approved'`,
        [id, adminId],
      );
      await this.notificationsService.create(
        {
          userId: claim.applicantId,
          type: 'merchant_claim',
          title: '商家认领已解除',
          content: `你认领的店铺「${claim.shopName}」已由管理员解除认领关系。`,
          relatedType: 'shop_claim',
          relatedId: id,
          extra: {
            shopId: claim.shopId,
            claimId: id,
            itemType: 'merchant_claim',
            itemTypeLabel: '商家认领',
            status: 'revoked',
            result: '已解除认领',
            reason: '管理员解除认领关系',
            relatedLabel: claim.shopName,
            detailPath: `/pages/shop-claims/index?claimId=${id}&shopId=${claim.shopId}`,
            detailLabel: '查看认领申请',
          },
          eventKey: `merchant_claim:${id}:revoked`,
        },
        manager,
      );
    });
    return this.getClaimDetail(id);
  }

  private claimSelectSql() {
    return `
      SELECT sc.id, sc.shop_id AS "shopId", sc.applicant_id AS "applicantId",
             sc.contact, sc.reason, sc.status, sc.review_note AS "reviewNote",
             sc.reviewed_by AS "reviewedBy", sc.reviewed_at AS "reviewedAt",
             sc.created_at AS "createdAt", sc.updated_at AS "updatedAt",
             s.name AS "shopName", s.location AS "shopLocation", s.price AS "shopPrice",
             s.rating AS "shopRating", s.business_hours AS "shopBusinessHours",
             s.tags AS "shopTags", s.description AS "shopDescription",
             s.image_url AS "shopImageUrl", s.status AS "shopStatus",
             s.category_id AS "shopCategoryId", c.name AS "shopCategoryName",
             COALESCE(NULLIF(btrim(pa.nickname), ''), '未设置昵称') AS "applicantNickname",
             COALESCE(pa.avatar_url, '') AS "applicantAvatarUrl",
             COALESCE(NULLIF(btrim(pr.nickname), ''), '') AS "reviewerNickname",
             (sc.status = 'approved') AS "isVerifiedMerchant"
      FROM shop_claims sc
      LEFT JOIN shops s ON s.id = sc.shop_id
      LEFT JOIN categories c ON c.id = s.category_id
      LEFT JOIN profiles pa ON pa.id = sc.applicant_id
      LEFT JOIN profiles pr ON pr.id = sc.reviewed_by
    `;
  }

  private async getClaimDetail(id: number) {
    const rows = await this.dataSource.query(
      `${this.claimSelectSql()} WHERE sc.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('认领申请不存在');
    return this.serializeClaim(rows[0]);
  }

  private async findClaimOrFail(id: number) {
    const rows = await this.dataSource.query(
      `SELECT sc.id, sc.shop_id AS "shopId", sc.applicant_id AS "applicantId", sc.status,
              s.name AS "shopName"
       FROM shop_claims sc LEFT JOIN shops s ON s.id = sc.shop_id
       WHERE sc.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('认领申请不存在');
    return rows[0];
  }

  private serializeClaim(row: any) {
    const tags = Array.isArray(row.shopTags) ? row.shopTags : [];
    return {
      id: Number(row.id),
      shopId: Number(row.shopId),
      applicantId: row.applicantId,
      contact: row.contact || '',
      reason: row.reason || '',
      status: row.status,
      reviewNote: row.reviewNote || '',
      reviewedBy: row.reviewedBy || null,
      reviewerNickname: row.reviewerNickname || '',
      reviewedAt: row.reviewedAt || null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      isVerifiedMerchant: row.status === 'approved',
      applicant: {
        id: row.applicantId,
        nickname: row.applicantNickname || '未设置昵称',
        avatarUrl: row.applicantAvatarUrl || '',
      },
      shop: {
        id: Number(row.shopId),
        name: row.shopName || '',
        location: row.shopLocation || '',
        price: row.shopPrice === null || row.shopPrice === undefined ? 0 : Number(row.shopPrice),
        rating: row.shopRating === null || row.shopRating === undefined ? 0 : Number(row.shopRating),
        businessHours: row.shopBusinessHours || '',
        tags,
        description: row.shopDescription || '',
        imageUrl: row.shopImageUrl || '',
        status: row.shopStatus || '',
        categoryId: row.shopCategoryId === null || row.shopCategoryId === undefined ? null : Number(row.shopCategoryId),
        categoryName: row.shopCategoryName || '',
        isVerifiedMerchant: row.status === 'approved',
      },
    };
  }
}
