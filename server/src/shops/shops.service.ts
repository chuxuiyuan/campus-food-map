import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { Category } from '../categories/entities/category.entity';
import { CommunityService, ShopInteractionStats } from '../community/community.service';
import { ProfilesService } from '../profiles/profiles.service';
import { NotificationsService } from '../social/notifications.service';
import { RankingItem } from '../rankings/entities/ranking-item.entity';
import { CreateShopDto } from './dto/create-shop.dto';
import { MerchantUpdateShopDto } from './dto/merchant-update-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { Dish } from './entities/dish.entity';
import { ShopReview } from './entities/shop-review.entity';
import { Shop, ShopSource, ShopStatus } from './entities/shop.entity';
import { QueryShopsDto } from './dto/query-shops.dto';
import { SubmitShopDto } from './dto/submit-shop.dto';
import { MySubmissionsQueryDto } from './dto/my-submissions-query.dto';

export interface ListShopsOptions {
  onlyPublished: boolean;
  status?: ShopStatus;
  source?: ShopSource;
}

/** 公开提交防刷：同一设备 10 分钟内最多提交 5 次 */
const SUBMIT_WINDOW_MS = 10 * 60 * 1000;
const SUBMIT_MAX_PER_WINDOW = 5;

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
    @InjectRepository(Dish)
    private readonly dishRepository: Repository<Dish>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(ShopReview)
    private readonly shopReviewRepository: Repository<ShopReview>,
    private readonly communityService: CommunityService,
    private readonly profilesService: ProfilesService,
    private readonly notificationsService: NotificationsService,
    private readonly dataSource: DataSource,
  ) {}

  private readonly submitLogger = new Logger('ShopSubmit');
  private readonly submitLog = new Map<string, number[]>();

  /** 列表：公开接口强制 onlyPublished，管理端可按状态筛选 */
  async list(query: QueryShopsDto, options: ListShopsOptions) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.shopRepository
      .createQueryBuilder('shop')
      .leftJoinAndSelect('shop.category', 'category');
    if (!options.onlyPublished) {
      qb.leftJoinAndSelect('shop.reviewedByProfile', 'reviewedByProfile');
      qb.leftJoinAndSelect('shop.submitter', 'submitter');
    }

    if (options.onlyPublished) {
      qb.andWhere('shop.status = :published', { published: 'published' });
      qb.andWhere('category.status = :activeCategory', { activeCategory: 'active' });
    } else if (options.status) {
      qb.andWhere('shop.status = :status', { status: options.status });
    }

    if (!options.onlyPublished && options.source) {
      qb.andWhere('shop.source = :source', { source: options.source });
    }

    if (query.categoryId) {
      qb.andWhere('shop.categoryId = :categoryId', { categoryId: query.categoryId });
    }

    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      qb.andWhere(
        `(shop.name ILIKE :kw OR shop.location ILIKE :kw OR shop.description ILIKE :kw
          OR shop.tags::text ILIKE :kw
          OR EXISTS (SELECT 1 FROM dishes d WHERE d.shop_id = shop.id AND d.name ILIKE :kw))`,
        { kw },
      );
    }

    const sort = query.sort || 'default';
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    if (sort === 'rating') {
      qb.addSelect(
        "COALESCE((SELECT AVG(sr.score) FROM shop_ratings sr WHERE sr.shop_id = shop.id AND sr.status = 'active'), 0)",
        'rating_sort',
      );
      qb.orderBy('rating_sort', direction);
    } else if (sort === 'price') qb.orderBy('shop.price', direction);
    else if (!options.onlyPublished && options.status === 'pending' && !query.sort) {
      // 待审核列表：用户端提交的店铺优先展示，其余按提交时间倒序
      // 注意：TypeORM 会把含 "." 的排序表达式当作 alias.property 解析并抛错，
      // 因此这里用「addSelect 计算列 + 按别名排序」的方式实现优先排序
      qb.addSelect("(CASE WHEN shop.source = 'user' THEN 0 ELSE 1 END)", 'user_priority');
      qb.orderBy('user_priority', 'ASC');
      qb.addOrderBy('shop.createdAt', 'DESC');
    } else qb.orderBy('shop.createdAt', 'DESC');
    qb.addOrderBy('shop.id', 'DESC');

    qb.skip((page - 1) * pageSize).take(pageSize);
    const [shops, total] = await qb.getManyAndCount();
    const shopIds = shops.map((s) => s.id);
    const [dishMap, statsMap, verifiedIds, ratingMap] = await Promise.all([
      this.loadDishes(shopIds),
      this.communityService.getShopStatsMap(shopIds),
      this.loadVerifiedShopIds(shopIds),
      this.loadRatingSummaryMap(shopIds),
    ]);

    return {
      list: shops.map((shop) =>
        this.serialize(
          shop,
          dishMap.get(shop.id) || [],
          !options.onlyPublished,
          statsMap.get(shop.id),
          verifiedIds.has(shop.id),
          ratingMap.get(shop.id),
        ),
      ),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 公开详情：仅 published 且所属分类 active */
  async findOnePublic(id: number, deviceId?: string) {
    const shop = await this.shopRepository.findOne({
      where: { id },
      relations: ['category'],
    });
    if (
      !shop ||
      shop.status !== 'published' ||
      !shop.category ||
      shop.category.status !== 'active'
    ) {
      throw new NotFoundException('店铺不存在或已下架');
    }
    const validDevice =
      typeof deviceId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(deviceId)
        ? deviceId
        : undefined;
    const [dishes, statsMap, verifiedIds, ratingRows] = await Promise.all([
      this.loadDishes([id]),
      this.communityService.getShopStatsMap([id]),
      this.loadVerifiedShopIds([id]),
      // 用户评分汇总读预计算表，平台测评与用户评分一次查询取回，减少远程库往返
      this.dataSource.query(
        `SELECT
           (SELECT rating_count FROM shop_rating_stats WHERE shop_id = $1) AS "userCount",
           (SELECT average_score FROM shop_rating_stats WHERE shop_id = $1) AS "userAvg",
           (SELECT COUNT(*)::int FROM admin_shop_ratings WHERE shop_id = $1) AS "platformCount",
           (SELECT ROUND(AVG(score)::numeric, 2) FROM admin_shop_ratings WHERE shop_id = $1) AS "platformAvg"`,
        [id],
      ),
    ]);
    // v0.9.0：浏览量用于人气榜计算（仅增量，不覆盖店铺其他字段）
    await this.dataSource.query(`UPDATE shops SET view_count = view_count + 1 WHERE id = $1`, [id]);
    const ratingSummaryRows = [
      { count: ratingRows[0]?.userCount || 0, avg: ratingRows[0]?.userAvg ?? null },
    ];
    const platformRatingRows = [
      { count: ratingRows[0]?.platformCount || 0, avg: ratingRows[0]?.platformAvg ?? null },
    ];
    const extra: Record<string, any> = {};
    if (validDevice) {
      const voteStats = await this.communityService.getVoteStats(id, validDevice);
      extra.hasVotedToday = voteStats.hasVotedToday;
    }
    const ratingCount = Number(ratingSummaryRows[0]?.count || 0);
    const ratingSummary = {
      averageScore: ratingCount ? Number(ratingSummaryRows[0].avg) : null,
      averageRating: ratingCount ? Number(ratingSummaryRows[0].avg) : null,
      ratingCount,
    };
    const platformCount = Number(platformRatingRows[0]?.count || 0);
    return {
      ...this.serialize(
        shop,
        dishes.get(id) || [],
        false,
        statsMap.get(id),
        verifiedIds.has(id),
        ratingSummary,
      ),
      viewCount: Number((shop as any).viewCount || 0) + 1,
      rating: ratingSummary.averageScore,
      ratingSummary,
      platformRating: {
        score: platformCount ? Number(platformRatingRows[0].avg) : null,
        averageScore: platformCount ? Number(platformRatingRows[0].avg) : null,
        count: platformCount,
      },
      ...extra,
    };
  }

  /** 管理端详情 */
  async findOneAdmin(id: number) {
    return this.loadAdminShop(id);
  }

  /** 收藏模块使用：按 ID 列表返回仍已上架的店铺详情（保持传入顺序） */
  async findPublishedByIds(ids: number[]) {
    const unique = Array.from(
      new Set((ids || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
    );
    if (!unique.length) return [];
    const shops = await this.shopRepository
      .createQueryBuilder('shop')
      .leftJoinAndSelect('shop.category', 'category')
      .where('shop.id IN (:...ids)', { ids: unique })
      .andWhere('shop.status = :status', { status: 'published' })
      .andWhere('category.status = :active', { active: 'active' })
      .getMany();
    const map = new Map(shops.map((shop) => [shop.id, shop]));
    const ordered = unique
      .map((id) => map.get(id))
      .filter((shop): shop is Shop => Boolean(shop));
    const shopIds = ordered.map((shop) => shop.id);
    const [dishMap, statsMap, verifiedIds, ratingMap] = await Promise.all([
      this.loadDishes(shopIds),
      this.communityService.getShopStatsMap(shopIds),
      this.loadVerifiedShopIds(shopIds),
      this.loadRatingSummaryMap(shopIds),
    ]);
    return ordered.map((shop) =>
      this.serialize(
        shop,
        dishMap.get(shop.id) || [],
        false,
        statsMap.get(shop.id),
        verifiedIds.has(shop.id),
        ratingMap.get(shop.id),
      ),
    );
  }

  async create(
    dto: CreateShopDto,
    options: {
      source?: ShopSource;
      submitterDeviceId?: string | null;
      submittedBy?: string | null;
    } = {},
  ) {
    await this.assertCategory(dto.categoryId);
    const shop = this.shopRepository.create({
      name: dto.name,
      categoryId: dto.categoryId,
      location: dto.location ?? '',
      price: dto.price ?? 0,
      rating: 0,
      businessHours: dto.businessHours ?? '',
      tags: dto.tags ?? [],
      description: dto.description ?? '',
      imageUrl: dto.imageUrl ?? '',
      // 新增店铺一律进入待审核，必须由管理员审核通过后才公开
      status: 'pending',
      reviewNote: '',
      reviewedAt: null,
      reviewedBy: null,
      source: options.source ?? 'admin',
      submitterDeviceId: options.submitterDeviceId ?? null,
      submittedBy: options.submittedBy ?? null,
    });
    const saved = await this.shopRepository.save(shop);
    if (dto.dishes && dto.dishes.length) {
      const dishes = dto.dishes.map((d, index) =>
        this.dishRepository.create({
          shopId: saved.id,
          name: d.name,
          price: d.price ?? 0,
          description: d.description ?? '',
          sort: d.sort ?? index,
        }),
      );
      await this.dishRepository.save(dishes);
    }
    return this.findOneAdmin(saved.id);
  }

  /**
   * 用户端提交店铺（需登录）：
   * - 新店铺固定 pending（待审核），source = user，submitted_by = 当前登录用户；
   * - 分类必须存在且启用；
   * - 同一用户 10 分钟内最多 5 次，超出返回 429 并记录脱敏日志；每次成功提交记录日志。
   */
  async submitByUser(dto: SubmitShopDto, user: AuthUser, ip?: string) {
    this.enforceSubmitRateLimit(user.id);
    const category = await this.categoryRepository.findOne({
      where: { id: dto.categoryId },
    });
    if (!category || category.status !== 'active') {
      throw new BadRequestException('分类不存在或已停用');
    }
    const created = await this.create(
      {
        name: dto.name,
        categoryId: dto.categoryId,
        location: dto.location,
        price: dto.price ?? 0,
        rating: 0,
        businessHours: dto.businessHours ?? '',
        description: dto.description ?? '',
        imageUrl: dto.imageUrl ?? '',
      },
      { source: 'user', submittedBy: user.id },
    );
    this.submitLogger.log(
      `用户提交店铺 id=${created.id} name=${created.name} user=${this.maskDeviceId(user.id)} ip=${ip || '-'} status=pending`,
    );
    return {
      id: created.id,
      name: created.name,
      status: created.status,
      source: 'user',
      createdAt: created.createdAt,
      message: '提交成功，等待审核',
    };
  }

  /** 我的提交记录：按当前登录用户返回提交的店铺、审核状态、驳回原因与审核记录 */
  async mySubmissions(userId: string, query: MySubmissionsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const [rows, total] = await this.shopRepository.findAndCount({
      where: { submittedBy: userId },
      relations: ['category'],
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const shopIds = rows.map((row) => row.id);
    const reviewMap = new Map<number, ShopReview[]>();
    if (shopIds.length) {
      const reviews = await this.shopReviewRepository.find({
        where: { shopId: In(shopIds) },
        order: { createdAt: 'DESC', id: 'DESC' },
      });
      for (const review of reviews) {
        if (!reviewMap.has(review.shopId)) reviewMap.set(review.shopId, []);
        reviewMap.get(review.shopId)!.push(review);
      }
    }
    return {
      list: rows.map((shop) => this.serializeSubmission(shop, reviewMap.get(shop.id) || [])),

      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 提交频率限制（内存滑动窗口，按用户计数） */
  private enforceSubmitRateLimit(key: string) {
    const now = Date.now();
    const windowStart = now - SUBMIT_WINDOW_MS;
    if (this.submitLog.size > 2000) {
      for (const [itemKey, hits] of this.submitLog) {
        const kept = hits.filter((t) => t > windowStart);
        if (kept.length) this.submitLog.set(itemKey, kept);
        else this.submitLog.delete(itemKey);
      }
    }
    const hits = (this.submitLog.get(key) || []).filter((t) => t > windowStart);
    if (hits.length >= SUBMIT_MAX_PER_WINDOW) {
      this.submitLogger.warn(
        `用户提交店铺过于频繁 user=${this.maskDeviceId(key)} hits=${hits.length}`,
      );
      throw new HttpException('提交过于频繁，请稍后再试', HttpStatus.TOO_MANY_REQUESTS);
    }
    hits.push(now);
    this.submitLog.set(key, hits);
  }

  /** 我的提交记录：仅返回本人提交内容与审核信息，不返回其他用户信息 */
  private serializeSubmission(shop: Shop, reviews: ShopReview[] = []) {
    return {
      id: shop.id,
      name: shop.name,
      categoryId: shop.categoryId ?? shop.category?.id ?? null,
      category: shop.category
        ? { id: shop.category.id, name: shop.category.name, icon: shop.category.icon }
        : null,
      location: shop.location,
      price: Number(shop.price),
      rating: null,
      ratingSummary: { averageScore: null, ratingCount: 0 },
      businessHours: shop.businessHours,
      description: shop.description,
      imageUrl: shop.imageUrl,
      status: shop.status,
      reviewNote: shop.status === 'rejected' ? shop.reviewNote || '' : '',
      reviewedAt: shop.reviewedAt || null,
      reviews: reviews.map((review) => ({
        id: review.id,
        status: review.status,
        reason: review.status === 'rejected' ? review.reason || '' : '',
        createdAt: review.createdAt,
      })),
      createdAt: shop.createdAt,
      updatedAt: shop.updatedAt,
    };
  }

  /** 设备标识脱敏：首 4 + **** + 末 4，长度不超过 8 时统一显示 **** */
  private maskDeviceId(raw: string | null | undefined) {
    const value = String(raw || '').trim();
    if (!value) return '';
    if (value.length <= 8) return '****';
    return `${value.slice(0, 4)}****${value.slice(-4)}`;
  }

  /**
   * 编辑店铺：
   * - 已通过（published）或已驳回（rejected）的店铺被编辑后重新进入 pending，等待再次审核；
   * - 编辑内容不会直接改变公开状态；已下架（offline）保持下架，待审核保持待审核。
   */
  async update(id: number, dto: UpdateShopDto) {
    const shop = await this.shopRepository.findOne({ where: { id } });
    if (!shop) throw new NotFoundException('店铺不存在');
    if (dto.categoryId !== undefined) await this.assertCategory(dto.categoryId);

    await this.dataSource.transaction(async (manager) => {
      const shouldResubmit = shop.status === 'published' || shop.status === 'rejected';
      Object.assign(shop, {
        name: dto.name ?? shop.name,
        categoryId: dto.categoryId ?? shop.categoryId,
        location: dto.location ?? shop.location,
        price: dto.price ?? shop.price,
        businessHours: dto.businessHours ?? shop.businessHours,
        tags: dto.tags ?? shop.tags,
        description: dto.description ?? shop.description,
        imageUrl: dto.imageUrl ?? shop.imageUrl,
      });
      if (shouldResubmit) {
        shop.status = 'pending';
        shop.reviewNote = '';
        shop.reviewedAt = null;
        shop.reviewedBy = null;
      }
      await manager.save(Shop, shop);
      if (dto.dishes !== undefined) {
        await manager.delete(Dish, { shopId: id });
        if (dto.dishes.length) {
          const dishes = dto.dishes.map((d, index) =>
            manager.create(Dish, {
              shopId: id,
              name: d.name,
              price: d.price ?? 0,
              description: d.description ?? '',
              sort: d.sort ?? index,
            }),
          );
          await manager.save(Dish, dishes);
        }
      }
    });

    return this.findOneAdmin(id);
  }

  async remove(id: number) {
    await this.dataSource.transaction(async (manager) => {
      const shop = await manager.findOne(Shop, { where: { id } });
      if (!shop) throw new NotFoundException('店铺不存在');
      // 删除店铺时同步清理榜单条目（数据库外键同样为 ON DELETE CASCADE）
      await manager.delete(RankingItem, { shopId: id });
      await manager.delete(Shop, id);
    });
    return { deleted: true };
  }

  /** 审核通过：pending / rejected → published，记录 reviewed_at、reviewed_by 并写入 shop_reviews */
  async approve(id: number, admin: AuthUser, reviewNote = '') {
    const shop = await this.findShopOrFail(id);
    if (shop.status === 'published') {
      throw new BadRequestException('该店铺已通过审核，无需重复操作');
    }
    if (shop.status === 'offline') {
      throw new BadRequestException('已下架店铺需先重新提交审核，再审核通过');
    }
    const note = String(reviewNote || '').trim().slice(0, 500);
    await this.dataSource.transaction(async (manager) => {
      shop.status = 'published';
      shop.reviewNote = '';
      shop.reviewedAt = new Date();
      shop.reviewedBy = admin.id;
      await manager.save(Shop, shop);
      const review = await manager.save(
        ShopReview,
        manager.create(ShopReview, {
          shopId: shop.id,
          status: 'approved',
          reason: note,
          reviewerId: admin.id,
        }),
      );
      if (shop.submittedBy && (shop.source || 'admin') === 'user') {
        await this.notificationsService.create(
          {
            userId: shop.submittedBy,
            type: 'shop_review',
            title: '店铺审核通过',
            content: note
              ? `你提交的店铺「${shop.name}」已通过审核并公开展示。审核说明：${note}`
              : `你提交的店铺「${shop.name}」已通过审核并公开展示。`,
            relatedType: 'shop',
            relatedId: shop.id,
            extra: {
              itemType: 'shop_review',
              itemTypeLabel: '店铺上传',
              status: 'approved',
              result: '审核通过',
              reason: note,
              relatedLabel: shop.name,
              detailPath: `/pages/detail/detail?id=${shop.id}`,
              detailLabel: '查看店铺',
            },
            eventKey: `shop_review:${shop.id}:approved:${review.id}`,
          },
          manager,
        );
      }
    });
    return this.findOneAdmin(id);
  }

  /** 审核驳回：必须填写驳回原因，记录 reviewed_at、reviewed_by 并写入 shop_reviews */
  async reject(id: number, admin: AuthUser, reviewNote: string) {
    const note = typeof reviewNote === 'string' ? reviewNote.trim() : '';
    if (!note) throw new BadRequestException('请填写驳回原因');
    const shop = await this.findShopOrFail(id);
    if (shop.status === 'published') {
      throw new BadRequestException('已上架店铺请先下架，再执行驳回');
    }
    if (shop.status === 'offline') {
      throw new BadRequestException('已下架店铺不能驳回，需先重新提交审核');
    }
    // 避免重复驳回同一原因产生重复站内短信
    if (shop.status === 'rejected' && shop.reviewNote === note) {
      return this.findOneAdmin(id);
    }
    await this.dataSource.transaction(async (manager) => {
      shop.status = 'rejected';
      shop.reviewNote = note;
      shop.reviewedAt = new Date();
      shop.reviewedBy = admin.id;
      await manager.save(Shop, shop);
      const review = await manager.save(
        ShopReview,
        manager.create(ShopReview, {
          shopId: shop.id,
          status: 'rejected',
          reason: note,
          reviewerId: admin.id,
        }),
      );
      if (shop.submittedBy && (shop.source || 'admin') === 'user') {
        await this.notificationsService.create(
          {
            userId: shop.submittedBy,
            type: 'shop_review',
            title: '店铺审核未通过',
            content: `你提交的店铺「${shop.name}」未通过审核。原因：${note}`,
            relatedType: 'shop',
            relatedId: shop.id,
            extra: {
              itemType: 'shop_review',
              itemTypeLabel: '店铺上传',
              status: 'rejected',
              result: '审核驳回',
              reason: note,
              relatedLabel: shop.name,
              detailPath: `/pages/my-submissions/index?shopId=${shop.id}`,
              detailLabel: '查看我的提交',
            },
            eventKey: `shop_review:${shop.id}:rejected:${review.id}`,
          },
          manager,
        );
      }
    });
    return this.findOneAdmin(id);
  }

  /** 下架：状态变为 offline，从公开接口隐藏 */
  async offline(id: number, admin: AuthUser) {
    const shop = await this.findShopOrFail(id);
    if (shop.status === 'offline') return this.findOneAdmin(id);
    shop.status = 'offline';
    shop.reviewedAt = new Date();
    shop.reviewedBy = admin.id;
    await this.shopRepository.save(shop);
    return this.findOneAdmin(id);
  }

  /** 重新提交审核：rejected / offline → pending；pending 幂等返回，published 无需提交 */
  async resubmit(id: number) {
    const shop = await this.findShopOrFail(id);
    if (shop.status === 'published') {
      throw new BadRequestException('已上架店铺无需重新提交审核');
    }
    if (shop.status === 'pending') return this.findOneAdmin(id);
    shop.status = 'pending';
    shop.reviewNote = '';
    shop.reviewedAt = null;
    shop.reviewedBy = null;
    await this.shopRepository.save(shop);
    return this.findOneAdmin(id);
  }

  /** 兼容旧状态接口：published → 审核通过；offline → 下架；pending → 重新提交审核 */
  async updateStatus(id: number, status: ShopStatus, admin: AuthUser) {
    if (status === 'published') return this.approve(id, admin);
    if (status === 'offline') return this.offline(id, admin);
    if (status === 'pending') return this.resubmit(id);
    throw new BadRequestException('该状态请使用对应的审核接口');
  }

  /** 供数据导入使用：按 id 更新或按名称覆盖 */
  async upsertFromImport(input: any, existing?: Shop): Promise<'created' | 'updated' | 'skipped'> {
    const name = typeof input?.name === 'string' ? input.name.trim() : '';
    if (!name) return 'skipped';

    let categoryId: number;
    const categoryName =
      typeof input?.category === 'string' && input.category.trim()
        ? input.category.trim()
        : '其他';
    const category = await this.categoryRepository.findOne({ where: { name: categoryName } });
    if (category) {
      categoryId = category.id;
    } else {
      const created = await this.categoryRepository.save(
        this.categoryRepository.create({ name: categoryName, sort: 99, status: 'active' }),
      );
      categoryId = created.id;
    }

    const status: ShopStatus = ['pending', 'published', 'rejected', 'offline'].includes(input?.status)
      ? input.status
      : 'pending';
    const tags = Array.isArray(input?.tags)
      ? input.tags.filter((t: any) => typeof t === 'string' && t.trim()).slice(0, 20)
      : [];
    const price = Number.isFinite(Number(input?.price)) ? Math.max(0, Number(input.price)) : 0;
    const ratingRaw = Number.isFinite(Number(input?.rating)) ? Number(input.rating) : 0;
    const rating = Math.min(5, Math.max(0, Math.round(ratingRaw * 10) / 10));

    const payload = {
      name,
      categoryId,
      location: typeof input?.location === 'string' ? input.location : '',
      price,
      rating,
      businessHours: typeof input?.businessHours === 'string' ? input.businessHours : '',
      tags,
      description: typeof input?.description === 'string' ? input.description : '',
      imageUrl: typeof input?.imageUrl === 'string' ? input.imageUrl : '',
      status,
    };

    let dishNames: string[] = [];
    if (Array.isArray(input?.dishes)) {
      dishNames = input.dishes
        .map((d: any) => (typeof d === 'string' ? d : d?.name))
        .filter((n: any) => typeof n === 'string' && n.trim())
        .map((n: string) => n.trim());
    } else if (Array.isArray(input?.recommendedDishes)) {
      dishNames = input.recommendedDishes
        .filter((n: any) => typeof n === 'string' && n.trim())
        .map((n: string) => n.trim());
    }

    const saved = existing
      ? await this.shopRepository.save(Object.assign(existing, payload))
      : await this.shopRepository.save(this.shopRepository.create(payload));

    if (dishNames.length) {
      await this.dishRepository.delete({ shopId: saved.id });
      await this.dishRepository.save(
        dishNames.map((n, index) =>
          this.dishRepository.create({ shopId: saved.id, name: n, price: 0, description: '', sort: index }),
        ),
      );
    }
    return existing ? 'updated' : 'created';
  }

  /** 导出为与 v0.1 JSON 兼容的数组 */
  async exportAll() {
    const shops = await this.shopRepository.find({
      relations: ['category'],
      order: { id: 'ASC' },
    });
    const dishMap = await this.loadDishes(shops.map((s) => s.id));
    return shops.map((shop) => {
      const dishes = dishMap.get(shop.id) || [];
      return {
        id: shop.id,
        name: shop.name,
        category: shop.category?.name || '其他',
        location: shop.location,
        price: Number(shop.price),
        rating: Number(shop.rating),
        businessHours: shop.businessHours,
        tags: shop.tags || [],
        recommendedDishes: dishes.map((d) => d.name),
        dishes: dishes.map((d) => ({
          name: d.name,
          price: Number(d.price),
          description: d.description,
          sort: d.sort,
        })),
        description: shop.description,
        imageUrl: shop.imageUrl,
        status: shop.status,
        source: shop.source || 'admin',
        reviewNote: shop.reviewNote || '',
        reviewedAt: shop.reviewedAt,
        reviewedBy: shop.reviewedBy,
        submittedBy: shop.submittedBy || null,
        createdAt: shop.createdAt,
        updatedAt: shop.updatedAt,
      };
    });
  }

  private async findShopOrFail(id: number) {
    const shop = await this.shopRepository.findOne({ where: { id } });
    if (!shop) throw new NotFoundException('店铺不存在');
    return shop;
  }

  private async loadAdminShop(id: number): Promise<Record<string, any>> {
    const shop = await this.shopRepository.findOne({
      where: { id },
      relations: ['category', 'reviewedByProfile', 'submitter'],
    });
    if (!shop) throw new NotFoundException('店铺不存在');
    const [dishes, statsMap, history, verifiedIds, ratingMap] = await Promise.all([
      this.loadDishes([id]),
      this.communityService.getShopStatsMap([id]),
      this.shopReviewRepository.find({
        where: { shopId: id },
        order: { createdAt: 'DESC', id: 'DESC' },
      }),
      this.loadVerifiedShopIds([id]),
      this.loadRatingSummaryMap([id]),
    ]);
    const reviewerIds = history
      .map((item) => item.reviewerId)
      .filter((item): item is string => Boolean(item));
    const profileMap = await this.profilesService.findByIds(reviewerIds);
    const base = this.serialize(
      shop,
      dishes.get(id) || [],
      true,
      statsMap.get(id),
      verifiedIds.has(id),
      ratingMap.get(id),
    );
    return {
      ...base,
      reviewHistory: history.map((item) => ({
        id: item.id,
        status: item.status,
        reason: item.reason || '',
        reviewerId: item.reviewerId || null,
        reviewerName: item.reviewerId ? profileMap.get(item.reviewerId)?.nickname || null : null,
        createdAt: item.createdAt,
      })),
    };
  }

  private async assertCategory(categoryId: number) {
    const category = await this.categoryRepository.findOne({ where: { id: categoryId } });
    if (!category) throw new BadRequestException('分类不存在');
  }

  private async loadDishes(shopIds: number[]) {
    const map = new Map<number, Dish[]>();
    if (!shopIds.length) return map;
    const dishes = await this.dishRepository
      .createQueryBuilder('dish')
      .where('dish.shopId IN (:...ids)', { ids: shopIds })
      .orderBy('dish.sort', 'ASC')
      .addOrderBy('dish.id', 'ASC')
      .getMany();
    for (const dish of dishes) {
      if (!map.has(dish.shopId)) map.set(dish.shopId, []);
      map.get(dish.shopId).push(dish);
    }
    return map;
  }

  /** 已认证商家：存在 approved 认领记录的店铺 ID 集合 */
  private async loadVerifiedShopIds(shopIds: number[]): Promise<Set<number>> {
    const ids = Array.from(new Set(shopIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (!ids.length) return new Set();
    const rows = await this.dataSource.query(
      `SELECT DISTINCT shop_id AS "shopId" FROM shop_claims
       WHERE status = 'approved' AND shop_id = ANY($1::int[])`,
      [ids],
    );
    return new Set(rows.map((row: any) => Number(row.shopId)));
  }

  /** 已认证商家维护店铺基础信息：不修改公开状态、分类与审核字段 */
  async updateByMerchant(userId: string, shopId: number, dto: MerchantUpdateShopDto) {
    const shop = await this.shopRepository.findOne({ where: { id: shopId } });
    if (!shop) throw new NotFoundException('店铺不存在');
    const claims = await this.dataSource.query(
      `SELECT id FROM shop_claims
       WHERE shop_id = $1 AND applicant_id = $2 AND status = 'approved' LIMIT 1`,
      [shopId, userId],
    );
    if (!claims.length) throw new ForbiddenException('仅该店铺已认证商家可以维护店铺信息');

    await this.dataSource.transaction(async (manager) => {
      const patch: Record<string, any> = {
        name: dto.name ?? shop.name,
        location: dto.location ?? shop.location,
        price: dto.price ?? shop.price,
        businessHours: dto.businessHours ?? shop.businessHours,
        tags: dto.tags ?? shop.tags,
        description: dto.description ?? shop.description,
        imageUrl: dto.imageUrl ?? shop.imageUrl,
      };
      await manager.update(Shop, shopId, patch);
      if (dto.dishes !== undefined) {
        await manager.delete(Dish, { shopId });
        if (dto.dishes.length) {
          const dishes = dto.dishes.map((d, index) =>
            manager.create(Dish, {
              shopId,
              name: d.name,
              price: d.price ?? 0,
              description: d.description ?? '',
              sort: d.sort ?? index,
            }),
          );
          await manager.save(Dish, dishes);
        }
      }
    });
    // 商家不能直接修改公开状态：更新前后 status 保持数据库原值，由管理员控制
    return this.findOnePublic(shopId).catch(() => this.loadAdminShop(shopId));
  }

  private async loadRatingSummaryMap(shopIds: number[]) {
    const map = new Map<number, { averageScore: number | null; ratingCount: number }>();
    const ids = Array.from(new Set(shopIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (!ids.length) return map;
    // 评分汇总已由 shop_rating_stats 预计算（触发器增量维护），避免每次列表请求做聚合
    const rows = await this.dataSource.query(
      `SELECT shop_id AS "shopId", rating_count AS count, average_score AS avg
       FROM shop_rating_stats
       WHERE shop_id = ANY($1::int[])`,
      [ids],
    );
    for (const row of rows) {
      const count = Number(row.count || 0);
      map.set(Number(row.shopId), {
        averageScore: count ? Number(row.avg) : null,
        ratingCount: count,
      });
    }
    return map;
  }

  private serialize(
    shop: Shop,
    dishes: Dish[],
    includeReview = false,
    stats?: ShopInteractionStats,
    isVerifiedMerchant = false,
    ratingSummary?: { averageScore: number | null; ratingCount: number },
  ) {
    const summary = ratingSummary || { averageScore: null, ratingCount: 0 };
    const base: Record<string, any> = {
      id: shop.id,
      name: shop.name,
      categoryId: shop.categoryId ?? shop.category?.id,
      category: shop.category
        ? { id: shop.category.id, name: shop.category.name, icon: shop.category.icon }
        : null,
      location: shop.location,
      price: Number(shop.price),
      rating: summary.ratingCount > 0 ? summary.averageScore : null,
      ratingSummary: summary,
      businessHours: shop.businessHours,
      tags: shop.tags || [],
      description: shop.description,
      imageUrl: shop.imageUrl,
      status: shop.status,
      isVerifiedMerchant,
      viewCount: Number((shop as any).viewCount || 0),
      dishes: dishes.map((d) => ({
        id: d.id,
        name: d.name,
        price: Number(d.price),
        description: d.description,
        sort: d.sort,
      })),
      voteCount: stats?.voteCount ?? 0,
      todayVoteCount: stats?.todayVoteCount ?? 0,
      reviewCount: stats?.reviewCount ?? 0,
      reviewAvg: stats?.reviewCount ? stats.reviewAvg : null,
      createdAt: shop.createdAt,
      updatedAt: shop.updatedAt,
    };
    if (includeReview) {
      base.reviewNote = shop.reviewNote || '';
      base.reviewedAt = shop.reviewedAt || null;
      base.reviewedBy = shop.reviewedBy ?? null;
      base.reviewedByName = shop.reviewedByProfile?.nickname || null;
      base.source = shop.source || 'admin';
      base.submitterDeviceId = shop.submitterDeviceId
        ? this.maskDeviceId(shop.submitterDeviceId)
        : null;
      base.submittedBy = shop.submittedBy ?? null;
      base.submitter = shop.submitter
        ? {
            id: shop.submitter.id,
            nickname: shop.submitter.nickname || '',
            avatarUrl: shop.submitter.avatarUrl || '',
          }
        : null;
    }
    return base;
  }
}
