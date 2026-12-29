import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { AccountStatusService } from '../accounts/account-status.service';
import { Shop } from '../shops/entities/shop.entity';
import { AdminQueryReviewsDto } from './dto/admin-query-reviews.dto';
import { AdminQueryVotesDto } from './dto/admin-query-votes.dto';
import { CreateReviewDto } from './dto/create-review.dto';
import { QueryShopReviewsDto } from './dto/query-shop-reviews.dto';
import { VoteShopDto } from './dto/vote-shop.dto';
import { Review } from './entities/review.entity';
import { Vote } from './entities/vote.entity';

/** 以 Asia/Shanghai（UTC+8）自然日作为「每天」的边界 */
export function todayInShanghai(now = new Date()): string {
  return new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function startOfTodayInShanghai(now = new Date()): Date {
  return new Date(`${todayInShanghai(now)}T00:00:00+08:00`);
}

export interface ShopInteractionStats {
  voteCount: number;
  todayVoteCount: number;
  reviewCount: number;
  reviewAvg: number;
}

@Injectable()
export class CommunityService {
  constructor(
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Vote)
    private readonly voteRepository: Repository<Vote>,
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
    private readonly accountStatus: AccountStatusService,
  ) {}

  /* ───────────────────────── 公开接口：评价 ───────────────────────── */

  async listReviewsPublic(shopId: number, query: QueryShopReviewsDto) {
    await this.assertPublicShop(shopId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.reviewRepository
      .createQueryBuilder('review')
      .where('review.shopId = :shopId', { shopId })
      .andWhere('review.status = :status', { status: 'published' })
      .orderBy('review.createdAt', 'DESC')
      .addOrderBy('review.id', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const stats = await this.getReviewAggregate(shopId);

    return {
      list: rows.map((review) => this.serializeReviewPublic(review)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      averageRating: stats.averageRating,
      reviewCount: total,
    };
  }

  async createReview(shopId: number, userId: string, dto: CreateReviewDto) {
    await this.assertPublicShop(shopId);
    await this.accountStatus.assertCanWrite(userId, '评价');
    const nickname = await this.accountStatus.requireNickname(userId, '评价');

    const content = typeof dto.content === 'string' ? dto.content.trim() : '';
    if (!content) throw new BadRequestException('评价内容不能为空');
    if (content.length > 300) {
      throw new BadRequestException('评价内容最多 300 个字');
    }
    if (!Number.isInteger(dto.rating) || dto.rating < 1 || dto.rating > 5) {
      throw new BadRequestException('评分范围为 1–5 的整数');
    }

    // 同一登录账号对同一店铺每天只能提交 1 条评价（deviceId 顶部由登录用户生成）
    const identity = userId;
    const startOfToday = startOfTodayInShanghai();
    const todayCount = await this.reviewRepository.count({
      where: {
        shopId,
        deviceId: identity,
        createdAt: MoreThanOrEqual(startOfToday),
      },
    });
    if (todayCount > 0) {
      throw new BadRequestException('今天已经评价过这家店铺了，明天再来吧');
    }

    const review = this.reviewRepository.create({
      shopId,
      deviceId: identity,
      nickname: nickname.slice(0, 20),
      rating: dto.rating,
      content,
      status: 'published',
      reply: '',
      repliedAt: null,
    });
    const saved = await this.reviewRepository.save(review);
    return this.serializeReviewPublic(saved);
  }

  /* ───────────────────────── 公开接口：投票 ───────────────────────── */

  async vote(shopId: number, userId: string, dto: VoteShopDto) {
    await this.assertPublicShop(shopId);
    await this.accountStatus.assertCanWrite(userId, '投票');
    const today = todayInShanghai();

    const existing = await this.voteRepository.findOne({
      where: { shopId, deviceId: dto.deviceId, voteDate: today },
    });
    if (existing) {
      throw new BadRequestException('今天已经为这家店铺投过票了');
    }

    try {
      await this.voteRepository.save(
        this.voteRepository.create({
          shopId,
          deviceId: dto.deviceId,
          voteDate: today,
        }),
      );
    } catch (error: any) {
      // 并发重复投票由唯一约束兜底
      if (error?.code === '23505' || /duplicate key/i.test(String(error?.message || ''))) {
        throw new BadRequestException('今天已经为这家店铺投过票了');
      }
      throw error;
    }

    return this.getVoteStats(shopId, dto.deviceId);
  }

  async cancelVote(shopId: number, userId: string, dto: VoteShopDto) {
    await this.assertPublicShop(shopId);
    await this.accountStatus.assertCanWrite(userId, '投票');
    const today = todayInShanghai();

    const result = await this.voteRepository.delete({
      shopId,
      deviceId: dto.deviceId,
      voteDate: today,
    });
    if (!result.affected) {
      throw new NotFoundException('今天还没有为这家店铺投票');
    }
    return this.getVoteStats(shopId, dto.deviceId);
  }

  async getVoteStats(shopId: number, deviceId?: string) {
    const today = todayInShanghai();
    const [voteCount, todayVoteCount] = await Promise.all([
      this.voteRepository.count({ where: { shopId } }),
      this.voteRepository.count({ where: { shopId, voteDate: today } }),
    ]);
    let hasVotedToday = false;
    if (deviceId) {
      const voted = await this.voteRepository.findOne({
        where: { shopId, deviceId, voteDate: today },
      });
      hasVotedToday = Boolean(voted);
    }
    return { shopId, voteCount, todayVoteCount, hasVotedToday };
  }

  /**
   * 批量统计店铺的评价数、评价均分与投票数（供店铺列表/详情复用）
   */
  async getShopStatsMap(shopIds: number[]): Promise<Map<number, ShopInteractionStats>> {
    const map = new Map<number, ShopInteractionStats>();
    const uniqueIds = Array.from(new Set(shopIds.filter((id) => Number.isInteger(id) && id > 0)));
    uniqueIds.forEach((id) =>
      map.set(id, { voteCount: 0, todayVoteCount: 0, reviewCount: 0, reviewAvg: 0 }),
    );
    if (!uniqueIds.length) return map;

    const today = todayInShanghai();

    // 两个聚合互不依赖，并行执行可减少一次数据库往返（远程库单次往返约 180ms）
    const [voteRows, reviewRows] = await Promise.all([
      this.voteRepository
        .createQueryBuilder('vote')
        .select('vote.shop_id', 'sid')
        .addSelect('COUNT(*)', 'total')
        .addSelect('COUNT(*) FILTER (WHERE vote.vote_date = :today)', 'today')
        .where('vote.shop_id IN (:...ids)', { ids: uniqueIds })
        .setParameter('today', today)
        .groupBy('vote.shop_id')
        .getRawMany(),
      this.reviewRepository
        .createQueryBuilder('review')
        .select('review.shop_id', 'sid')
        .addSelect('COUNT(*)', 'total')
        .addSelect('AVG(review.rating)', 'avg')
        .where('review.shop_id IN (:...ids)', { ids: uniqueIds })
        .andWhere('review.status = :status', { status: 'published' })
        .groupBy('review.shop_id')
        .getRawMany(),
    ]);
    for (const row of voteRows) {
      const item = map.get(Number(row.sid));
      if (!item) continue;
      item.voteCount = Number(row.total) || 0;
      item.todayVoteCount = Number(row.today) || 0;
    }

    for (const row of reviewRows) {
      const item = map.get(Number(row.sid));
      if (!item) continue;
      item.reviewCount = Number(row.total) || 0;
      item.reviewAvg = Math.round((Number(row.avg) || 0) * 10) / 10;
    }

    return map;
  }

  /* ───────────────────────── 管理接口：评价管理 ───────────────────────── */

  async adminListReviews(query: AdminQueryReviewsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.reviewRepository
      .createQueryBuilder('review')
      .leftJoinAndSelect('review.shop', 'shop')
      .leftJoinAndSelect('shop.category', 'category');

    if (query.status) {
      qb.andWhere('review.status = :status', { status: query.status });
    }
    if (query.shopId) {
      qb.andWhere('review.shopId = :shopId', { shopId: query.shopId });
    }
    if (query.rating) {
      qb.andWhere('review.rating = :rating', { rating: query.rating });
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      qb.andWhere(
        '(review.content ILIKE :kw OR review.nickname ILIKE :kw OR review.reply ILIKE :kw OR shop.name ILIKE :kw)',
        { kw },
      );
    }

    qb.orderBy('review.createdAt', 'DESC').addOrderBy('review.id', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [rows, total] = await qb.getManyAndCount();
    return {
      list: rows.map((review) => this.serializeReviewAdmin(review)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminUpdateReviewStatus(id: number, status: 'published' | 'hidden') {
    const review = await this.findReviewAdminOrFail(id);
    if (review.status !== status) {
      review.status = status;
      await this.reviewRepository.save(review);
    }
    return this.loadAdminReview(id);
  }

  async adminReplyReview(id: number, rawReply?: string) {
    const review = await this.findReviewAdminOrFail(id);
    const reply = typeof rawReply === 'string' ? rawReply.trim() : '';
    if (reply.length > 300) {
      throw new BadRequestException('回复内容最多 300 个字');
    }
    review.reply = reply;
    review.repliedAt = reply ? new Date() : null;
    await this.reviewRepository.save(review);
    return this.loadAdminReview(id);
  }

  async adminRemoveReview(id: number) {
    const review = await this.findReviewAdminOrFail(id);
    await this.reviewRepository.remove(review);
    return { deleted: true };
  }

  /* ───────────────────────── 管理接口：投票统计 ───────────────────────── */

  async adminVoteStats(query: AdminQueryVotesDto) {
    const today = todayInShanghai();
    const shops = await this.shopRepository
      .createQueryBuilder('shop')
      .leftJoinAndSelect('shop.category', 'category')
      .orderBy('shop.id', 'ASC')
      .getMany();

    const voteRows = await this.voteRepository
      .createQueryBuilder('vote')
      .select('vote.shop_id', 'sid')
      .addSelect('COUNT(*)', 'total')
      .addSelect('COUNT(*) FILTER (WHERE vote.vote_date = :today)', 'today')
      .setParameter('today', today)
      .groupBy('vote.shop_id')
      .getRawMany();
    const voteMap = new Map<number, { total: number; today: number }>();
    for (const row of voteRows) {
      voteMap.set(Number(row.sid), {
        total: Number(row.total) || 0,
        today: Number(row.today) || 0,
      });
    }

    const all = shops
      .map((shop) => {
        const counts = voteMap.get(shop.id) || { total: 0, today: 0 };
        return {
          shopId: shop.id,
          shopName: shop.name,
          categoryName: shop.category?.name || '',
          shopStatus: shop.status,
          totalVotes: counts.total,
          todayVotes: counts.today,
        };
      })
      .sort(
        (a, b) =>
          b.totalVotes - a.totalVotes ||
          b.todayVotes - a.todayVotes ||
          a.shopId - b.shopId,
      );

    const totalVotes = all.reduce((sum, item) => sum + item.totalVotes, 0);
    const todayVotes = all.reduce((sum, item) => sum + item.todayVotes, 0);
    const votedShops = all.filter((item) => item.totalVotes > 0).length;

    const keyword = typeof query.keyword === 'string' ? query.keyword.trim().toLowerCase() : '';
    const filtered = keyword
      ? all.filter((item) => item.shopName.toLowerCase().includes(keyword))
      : all;

    return {
      list: filtered.map((item, index) => ({ rank: index + 1, ...item })),
      totalVotes,
      todayVotes,
      shopCount: all.length,
      votedShops,
      today,
    };
  }

  /* ───────────────────────── 概览统计 ───────────────────────── */

  async getDashboardCounts() {
    const [reviewTotal, hiddenReviews, voteTotal] = await Promise.all([
      this.reviewRepository.count(),
      this.reviewRepository.count({ where: { status: 'hidden' } }),
      this.voteRepository.count(),
    ]);
    return { reviewTotal, hiddenReviews, voteTotal };
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private async assertPublicShop(shopId: number) {
    const shop = await this.shopRepository.findOne({
      where: { id: shopId },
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
    return shop;
  }

  private async getReviewAggregate(shopId: number) {
    const row = await this.reviewRepository
      .createQueryBuilder('review')
      .select('COUNT(*)', 'total')
      .addSelect('AVG(review.rating)', 'avg')
      .where('review.shopId = :shopId', { shopId })
      .andWhere('review.status = :status', { status: 'published' })
      .getRawOne();
    const total = Number(row?.total) || 0;
    const avg = Number(row?.avg) || 0;
    return { reviewCount: total, averageRating: Math.round(avg * 10) / 10 };
  }

  private async findReviewAdminOrFail(id: number) {
    const review = await this.reviewRepository.findOne({
      where: { id },
      relations: ['shop', 'shop.category'],
    });
    if (!review) throw new NotFoundException('评价不存在');
    return review;
  }

  private async loadAdminReview(id: number) {
    const review = await this.findReviewAdminOrFail(id);
    return this.serializeReviewAdmin(review);
  }

  private maskDeviceId(deviceId: string) {
    const value = String(deviceId || '');
    if (value.length <= 8) return '****';
    return `${value.slice(0, 4)}****${value.slice(-4)}`;
  }

  private serializeReviewPublic(review: Review) {
    return {
      id: review.id,
      shopId: review.shopId,
      nickname: review.nickname,
      rating: review.rating,
      content: review.content,
      reply: review.reply || '',
      repliedAt: review.repliedAt || null,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  private serializeReviewAdmin(review: Review) {
    return {
      ...this.serializeReviewPublic(review),
      status: review.status,
      deviceId: this.maskDeviceId(review.deviceId),
      shop: review.shop
        ? {
            id: review.shop.id,
            name: review.shop.name,
            status: review.shop.status,
            categoryName: review.shop.category?.name || '',
          }
        : null,
    };
  }
}
