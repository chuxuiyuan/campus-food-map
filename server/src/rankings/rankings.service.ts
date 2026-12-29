import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Shop } from '../shops/entities/shop.entity';
import { AddRankingItemDto } from './dto/add-ranking-item.dto';
import { CreateRankingDto, RankingRuleConfigDto } from './dto/create-ranking.dto';
import { QueryRankingsDto } from './dto/query-rankings.dto';
import { UpdateRankingItemDto } from './dto/update-ranking-item.dto';
import { UpdateRankingItemsSortDto } from './dto/update-ranking-items-sort.dto';
import { UpdateRankingDto } from './dto/update-ranking.dto';
import { RankingItem } from './entities/ranking-item.entity';
import { Ranking, RankingStatus, RankingType } from './entities/ranking.entity';

const AUTO_TYPES: RankingType[] = ['high_score', 'popular', 'recent_good', 'editor_pick'];

@Injectable()
export class RankingsService {
  constructor(
    @InjectRepository(Ranking)
    private readonly rankingRepository: Repository<Ranking>,
    @InjectRepository(RankingItem)
    private readonly itemRepository: Repository<RankingItem>,
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /* ───────────────────────── 公开接口 ───────────────────────── */

  async listPublic(query: QueryRankingsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.rankingRepository
      .createQueryBuilder('ranking')
      .where('ranking.status = :published', { published: 'published' });

    if (query.sortBy === 'latest') {
      qb.orderBy('ranking.createdAt', 'DESC');
    } else {
      qb.orderBy('ranking.sort', 'DESC').addOrderBy('ranking.createdAt', 'DESC');
    }
    qb.addOrderBy('ranking.id', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const manualCounts = await this.countVisibleItems(
      rows.filter((r) => !this.isAutoRanking(r)).map((r) => r.id),
    );
    const counts = new Map<number, number>(manualCounts);
    for (const ranking of rows) {
      if (this.isAutoRanking(ranking)) {
        const items = await this.computeAutoItems(ranking);
        counts.set(ranking.id, items.length);
      }
    }

    return {
      list: rows.map((ranking) => this.serializeRanking(ranking, counts.get(ranking.id) || 0)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOnePublic(id: number) {
    const ranking = await this.rankingRepository.findOne({ where: { id } });
    if (!ranking || ranking.status !== 'published') {
      throw new NotFoundException('榜单不存在或未发布');
    }
    const items = await this.loadSerializedItems(ranking, true);
    return {
      ...this.serializeRanking(ranking, items.length),
      items,
    };
  }

  async findItemsPublic(id: number) {
    const ranking = await this.rankingRepository.findOne({ where: { id } });
    if (!ranking || ranking.status !== 'published') {
      throw new NotFoundException('榜单不存在或未发布');
    }
    const items = await this.loadSerializedItems(ranking, true);
    return {
      rankingId: ranking.id,
      type: ranking.type || 'manual',
      calculationNote: ranking.calculationNote || '',
      calculationRule: ranking.calculationNote || '',
      total: items.length,
      list: items,
    };
  }

  /* ───────────────────────── 管理接口 ───────────────────────── */

  async listAdmin(query: QueryRankingsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.rankingRepository.createQueryBuilder('ranking');
    if (query.status) {
      qb.andWhere('ranking.status = :status', { status: query.status });
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      qb.andWhere('(ranking.title ILIKE :kw OR ranking.description ILIKE :kw)', { kw });
    }
    qb.orderBy('ranking.sort', 'DESC')
      .addOrderBy('ranking.createdAt', 'DESC')
      .addOrderBy('ranking.id', 'DESC');
    qb.skip((page - 1) * pageSize).take(pageSize);

    const [rows, total] = await qb.getManyAndCount();
    const manualCounts = await this.countAllItems(
      rows.filter((r) => !this.isAutoRanking(r)).map((r) => r.id),
    );
    const counts = new Map<number, number>(manualCounts);
    for (const ranking of rows) {
      if (this.isAutoRanking(ranking)) {
        const items = await this.computeAutoItems(ranking);
        counts.set(ranking.id, items.length);
      }
    }

    return {
      list: rows.map((ranking) => this.serializeRanking(ranking, counts.get(ranking.id) || 0)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOneAdmin(id: number) {
    return this.loadAdminDetail(id);
  }

  async previewAdmin(id: number) {
    const ranking = await this.findRankingOrFail(id);
    const items = await this.loadSerializedItems(ranking, true);
    return {
      ...this.serializeRanking(ranking, items.length),
      preview: true,
      items,
    };
  }

  async create(dto: CreateRankingDto, operator?: { id?: string; role?: string }) {
    const status: RankingStatus = dto.status || 'draft';
    if (status === 'published') {
      throw new BadRequestException('新建榜单请先保存为草稿并配置规则后再发布');
    }
    const type: RankingType = (dto.type || 'high_score') as RankingType;
    if (!AUTO_TYPES.includes(type)) {
      throw new BadRequestException('v0.9.0 起榜单仅支持自动榜单类型（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜），不能手动指定店铺与名次');
    }
    const ruleConfig = this.buildRuleConfig(type, undefined, dto);
    const calculationNote = this.resolveCalculationNote(type, ruleConfig, dto.calculationNote);
    const ranking = this.rankingRepository.create({
      title: dto.title,
      description: dto.description ?? '',
      coverImage: dto.coverImage ?? '',
      sort: dto.sort ?? 0,
      status,
      type,
      ruleConfig,
      calculationNote,
    });
    const saved = await this.rankingRepository.save(ranking);
    await this.auditService.logOperation({
      operatorId: operator?.id || null,
      operatorRole: operator?.role || 'admin',
      entityType: 'ranking',
      entityId: saved.id,
      action: 'create',
      reason: dto.reason || '创建榜单',
      detail: { type, ruleConfig, calculationNote },
    });
    return this.loadAdminDetail(saved.id);
  }

  async update(id: number, dto: UpdateRankingDto, operator?: { id?: string; role?: string }) {
    const ranking = await this.findRankingOrFail(id);
    const nextTitle = dto.title ?? ranking.title;
    const existingType: RankingType = (ranking.type || 'manual') as RankingType;
    const requestedType = dto.type as RankingType | undefined;
    if (requestedType === 'manual' && existingType !== 'manual') {
      throw new BadRequestException('不能将自动榜单改为手工榜单，自动榜单不支持手动指定店铺与名次');
    }
    const nextType: RankingType = requestedType || existingType;
    const hasRuleInput =
      dto.ruleConfig !== undefined ||
      dto.categoryId !== undefined ||
      dto.minRatingCount !== undefined ||
      dto.limit !== undefined ||
      dto.timeRangeDays !== undefined ||
      dto.includeAdminRating !== undefined ||
      dto.calculationNote !== undefined;
    let nextRuleConfig = ranking.ruleConfig || {};
    if (nextType !== 'manual' && (hasRuleInput || requestedType)) {
      nextRuleConfig = this.buildRuleConfig(nextType, existingType === nextType ? ranking.ruleConfig : undefined, dto);
    } else if (nextType === 'manual' && dto.ruleConfig) {
      nextRuleConfig = { ...(ranking.ruleConfig || {}), ...(dto.ruleConfig as any) };
    }
    const customCalculationNote =
      dto.calculationNote !== undefined
        ? dto.calculationNote
        : hasRuleInput || requestedType
          ? undefined
          : ranking.calculationNote;
    const nextCalculationNote =
      nextType === 'manual'
        ? ''
        : this.resolveCalculationNote(nextType, nextRuleConfig, customCalculationNote);
    const nextStatus = dto.status ?? ranking.status;

    Object.assign(ranking, {
      title: nextTitle,
      description: dto.description ?? ranking.description,
      coverImage: dto.coverImage ?? ranking.coverImage,
      sort: dto.sort ?? ranking.sort,
      type: nextType,
      ruleConfig: nextRuleConfig,
      calculationNote: nextCalculationNote,
      status: nextStatus,
    });
    if (nextStatus === 'published') {
      if (nextType === 'manual') {
        const items = await this.loadItems(id, false);
        this.assertPublishable(nextTitle, items);
      } else {
        const autoItems = await this.computeAutoItems(ranking);
        this.assertAutoPublishable(nextTitle, autoItems);
      }
    }
    await this.rankingRepository.save(ranking);
    await this.auditService.logOperation({
      operatorId: operator?.id || null,
      operatorRole: operator?.role || 'admin',
      entityType: 'ranking',
      entityId: id,
      action: 'update',
      reason: dto.reason || '编辑榜单',
      detail: { type: nextType, status: nextStatus, ruleConfig: nextRuleConfig },
    });
    return this.loadAdminDetail(id);
  }

  async updateStatus(
    id: number,
    status: RankingStatus,
    operator?: { id?: string; role?: string; reason?: string },
  ) {
    const ranking = await this.findRankingOrFail(id);
    const type: RankingType = (ranking.type || 'manual') as RankingType;
    if (status === 'published') {
      if (type === 'manual') {
        const items = await this.loadItems(id, false);
        this.assertPublishable(ranking.title, items);
      } else {
        const autoItems = await this.computeAutoItems(ranking);
        this.assertAutoPublishable(ranking.title, autoItems);
      }
    }
    ranking.status = status;
    await this.rankingRepository.save(ranking);
    await this.auditService.logOperation({
      operatorId: operator?.id || null,
      operatorRole: operator?.role || 'admin',
      entityType: 'ranking',
      entityId: id,
      action: status === 'published' ? 'publish' : status === 'offline' ? 'offline' : 'status',
      reason: operator?.reason || (status === 'published' ? '发布榜单' : status === 'offline' ? '下架榜单' : '更新榜单状态'),
      detail: { status },
    });
    return this.loadAdminDetail(id);
  }

  async publish(id: number, operator?: { id?: string; role?: string; reason?: string }) {
    return this.updateStatus(id, 'published', operator);
  }

  async offline(id: number, operator?: { id?: string; role?: string; reason?: string }) {
    return this.updateStatus(id, 'offline', operator);
  }

  async remove(id: number, operator?: { id?: string; role?: string }) {
    const ranking = await this.findRankingOrFail(id);
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(RankingItem, { rankingId: id });
      await manager.delete(Ranking, id);
    });
    await this.auditService.logOperation({
      operatorId: operator?.id || null,
      operatorRole: operator?.role || 'admin',
      entityType: 'ranking',
      entityId: id,
      action: 'delete',
      reason: '删除榜单',
      detail: { title: ranking.title, type: ranking.type },
    });
    return { deleted: true };
  }

  async addItem(rankingId: number, dto: AddRankingItemDto) {
    const ranking = await this.findRankingOrFail(rankingId);
    this.assertManualRanking(ranking);
    const shop = await this.shopRepository.findOne({ where: { id: dto.shopId } });
    if (!shop) throw new NotFoundException('店铺不存在');
    if (shop.status !== 'published') {
      throw new BadRequestException('仅已通过审核（published）的店铺可以加入榜单');
    }
    const existing = await this.itemRepository.findOne({
      where: { rankingId, shopId: dto.shopId },
    });
    if (existing) {
      throw new BadRequestException('该店铺已在榜单中，不能重复添加');
    }
    const item = this.itemRepository.create({
      rankingId,
      shopId: dto.shopId,
      reason: dto.reason ?? '',
      sort: dto.sort ?? 0,
    });
    const saved = await this.itemRepository.save(item);
    const full = await this.itemRepository.findOne({
      where: { id: saved.id },
      relations: ['shop', 'shop.category'],
    });
    return this.serializeItem(full as RankingItem);
  }

  async updateItem(rankingId: number, itemId: number, dto: UpdateRankingItemDto) {
    const ranking = await this.findRankingOrFail(rankingId);
    this.assertManualRanking(ranking);
    const item = await this.itemRepository.findOne({
      where: { id: itemId, rankingId },
      relations: ['shop', 'shop.category'],
    });
    if (!item) throw new NotFoundException('榜单条目不存在');
    if (dto.reason !== undefined) item.reason = dto.reason;
    if (dto.sort !== undefined) item.sort = dto.sort;
    await this.itemRepository.save(item);
    return this.serializeItem(item);
  }

  async removeItem(rankingId: number, itemId: number) {
    const ranking = await this.findRankingOrFail(rankingId);
    this.assertManualRanking(ranking);
    const item = await this.itemRepository.findOne({ where: { id: itemId, rankingId } });
    if (!item) throw new NotFoundException('榜单条目不存在');
    await this.itemRepository.delete({ id: itemId, rankingId });
    return { deleted: true };
  }

  async updateItemsSort(rankingId: number, dto: UpdateRankingItemsSortDto) {
    const ranking = await this.findRankingOrFail(rankingId);
    this.assertManualRanking(ranking);
    const items = await this.itemRepository.find({ where: { rankingId } });
    if (!items.length) throw new BadRequestException('榜单暂无店铺条目，无法调整顺序');
    const itemMap = new Map(items.map((item) => [item.id, item]));

    let updates: { id: number; sort: number }[] = [];
    if (dto.items && dto.items.length) {
      for (const entry of dto.items) {
        if (!itemMap.has(entry.id)) {
          throw new BadRequestException(`条目 ${entry.id} 不属于该榜单`);
        }
      }
      updates = dto.items.map((entry) => ({ id: entry.id, sort: entry.sort }));
    } else {
      const ordered = dto.itemIds || dto.orderedIds;
      if (!ordered || !ordered.length) {
        throw new BadRequestException('请提供 items、itemIds 或 orderedIds');
      }
      const seen = new Set<number>();
      for (const id of ordered) {
        if (!itemMap.has(id)) throw new BadRequestException(`条目 ${id} 不属于该榜单`);
        if (seen.has(id)) throw new BadRequestException('排序列表中存在重复条目');
        seen.add(id);
      }
      updates = ordered.map((id, index) => ({ id, sort: index + 1 }));
    }

    await this.dataSource.transaction(async (manager) => {
      for (const entry of updates) {
        await manager.update(RankingItem, { id: entry.id, rankingId }, { sort: entry.sort });
      }
    });

    return this.loadAdminDetail(rankingId);
  }

  /* ───────────────────────── 自动榜单计算 ───────────────────────── */

  private isAutoRanking(ranking: Ranking) {
    return AUTO_TYPES.includes((ranking.type || 'manual') as RankingType);
  }

  private assertManualRanking(ranking: Ranking) {
    if (this.isAutoRanking(ranking)) {
      throw new BadRequestException(
        '自动榜单由系统按规则实时计算，不能手动添加店铺、调整排序或指定第一名',
      );
    }
  }

  private buildRuleConfig(
    type: RankingType,
    existing: Record<string, any> | undefined,
    dto: CreateRankingDto | UpdateRankingDto,
  ): RankingRuleConfigDto {
    const merged: any = { ...(existing || {}), ...((dto.ruleConfig as any) || {}) };
    const top: Record<string, any> = {};
    for (const key of [
      'categoryId',
      'minRatingCount',
      'limit',
      'timeRangeDays',
      'includeAdminRating',
      'calculationNote',
      'userWeight',
      'adminWeight',
      'favoriteWeight',
      'viewWeight',
      'ratingWeight',
    ]) {
      if ((dto as any)[key] !== undefined) top[key] = (dto as any)[key];
    }
    Object.assign(merged, top);

    if (type === 'editor_pick') {
      merged.includeAdminRating = true;
    }
    if (merged.includeAdminRating === undefined) merged.includeAdminRating = false;
    if (merged.minRatingCount === undefined) {
      merged.minRatingCount = type === 'popular' ? 0 : 1;
    }
    if (merged.limit === undefined) merged.limit = 10;
    if (type === 'recent_good' && merged.timeRangeDays === undefined) merged.timeRangeDays = 30;
    if (type === 'high_score') {
      if (merged.includeAdminRating) {
        if (merged.userWeight === undefined) merged.userWeight = 0.7;
        if (merged.adminWeight === undefined) merged.adminWeight = 0.3;
      }
    }
    if (type === 'popular') {
      if (merged.favoriteWeight === undefined) merged.favoriteWeight = 3;
      if (merged.viewWeight === undefined) merged.viewWeight = 1;
      if (merged.ratingWeight === undefined) merged.ratingWeight = 2;
    }
    if (merged.limit !== undefined) {
      const n = Number(merged.limit);
      if (!Number.isInteger(n) || n < 1 || n > 50) {
        throw new BadRequestException('榜单数量 limit 需为 1–50 的整数');
      }
    }
    if (merged.minRatingCount !== undefined) {
      const n = Number(merged.minRatingCount);
      if (!Number.isInteger(n) || n < 0) {
        throw new BadRequestException('最少评分人数 minRatingCount 需为非负整数');
      }
    }
    if (type === 'high_score' && merged.includeAdminRating) {
      const uw = Number(merged.userWeight);
      const aw = Number(merged.adminWeight);
      if (!Number.isFinite(uw) || !Number.isFinite(aw) || uw < 0 || aw < 0 || uw + aw <= 0) {
        throw new BadRequestException('综合分权重配置不合法：userWeight / adminWeight 需为非负数且不同时为 0');
      }
    }
    if (type === 'recent_good' && merged.timeRangeDays !== undefined) {
      const n = Number(merged.timeRangeDays);
      if (!Number.isInteger(n) || n < 1) {
        throw new BadRequestException('时间范围 timeRangeDays 需为正整数');
      }
    }
    return merged;
  }

  private resolveCalculationNote(type: RankingType, config: RankingRuleConfigDto, custom?: string) {
    const trimmed = String(custom ?? config.calculationNote ?? '').trim();
    if (trimmed) return trimmed.slice(0, 500);
    if (type === 'high_score') {
      if (config.includeAdminRating) {
        const uw = Number(config.userWeight ?? 0.7);
        const aw = Number(config.adminWeight ?? 0.3);
        const total = uw + aw || 1;
        const uPct = Math.round((uw / total) * 100);
        const aPct = 100 - uPct;
        return `综合分 = 学生有效评分均分 × ${uPct}% + 平台测评均分 × ${aPct}%（仅统计 status=active 的评分；平台测评未评时按学生均分计；评分人数不足 ${config.minRatingCount ?? 1} 人的店铺不进入榜单）`;
      }
      return `按学生有效评分（status=active）均分从高到低排序；至少 ${config.minRatingCount ?? 1} 人评分；评分人数不足的店铺不进入榜单`;
    }
    if (type === 'editor_pick') {
      return `编辑推荐榜按平台测评均分从高到低排序（平台测评与用户评分分开存储，不直接采用用户评分；管理员不能直接指定第一名）`;
    }
    if (type === 'popular') {
      return `热度 = 收藏数 × ${config.favoriteWeight ?? 3} + 浏览量 × ${config.viewWeight ?? 1} + 评价数 × ${config.ratingWeight ?? 2}（评价数含有效评分与已发布评价；仅统计已上架店铺）`;
    }
    if (type === 'recent_good') {
      return `按近 ${config.timeRangeDays ?? 30} 天内的有效评分（status=active）均分从高到低排序；至少 ${config.minRatingCount ?? 1} 人评分`;
    }
    return '';
  }

  private async computeAutoItems(ranking: Ranking): Promise<any[]> {
    const type = (ranking.type || 'high_score') as RankingType;
    const config: any = ranking.ruleConfig || {};
    const categoryId = config.categoryId ? Number(config.categoryId) : null;
    const timeRangeDays = Math.max(1, Number(config.timeRangeDays || 30));
    const minRatingCount = Number(
      config.minRatingCount ?? (type === 'popular' ? 0 : 1),
    );
    const limit = Math.min(50, Math.max(1, Number(config.limit || 10)));

    const rows = await this.dataSource.query(
      `SELECT s.id, s.name, s.category_id, s.location, s.price, s.rating,
              s.business_hours, s.tags, s.description, s.image_url, s.status,
              s.view_count, s.created_at, s.updated_at,
              c.id AS cat_id, c.name AS cat_name, c.icon AS cat_icon,
              COALESCE(ur.rating_count, 0) AS user_count,
              COALESCE(ur.avg_score, 0) AS user_avg,
              COALESCE(ar.admin_count, 0) AS admin_count,
              COALESCE(ar.avg_score, 0) AS admin_avg,
              COALESCE(fv.favorite_count, 0) AS favorite_count,
              COALESCE(lr.review_count, 0) AS legacy_review_count,
              COALESCE(rr.recent_count, 0) AS recent_count,
              COALESCE(rr.recent_avg, 0) AS recent_avg
       FROM shops s
       JOIN categories c ON c.id = s.category_id
       LEFT JOIN (
         SELECT shop_id, COUNT(*)::int AS rating_count, AVG(score) AS avg_score
         FROM shop_ratings WHERE status = 'active' GROUP BY shop_id
       ) ur ON ur.shop_id = s.id
       LEFT JOIN (
         SELECT shop_id, COUNT(*)::int AS admin_count, AVG(score) AS avg_score
         FROM admin_shop_ratings GROUP BY shop_id
       ) ar ON ar.shop_id = s.id
       LEFT JOIN (
         SELECT shop_id, COUNT(*)::int AS favorite_count FROM favorites GROUP BY shop_id
       ) fv ON fv.shop_id = s.id
       LEFT JOIN (
         SELECT shop_id, COUNT(*)::int AS review_count
         FROM reviews WHERE status = 'published' GROUP BY shop_id
       ) lr ON lr.shop_id = s.id
       LEFT JOIN (
         SELECT shop_id, COUNT(*)::int AS recent_count, AVG(score) AS recent_avg
         FROM shop_ratings
         WHERE status = 'active' AND created_at >= NOW() - ($2::int * INTERVAL '1 day')
         GROUP BY shop_id
       ) rr ON rr.shop_id = s.id
       WHERE s.status = 'published' AND c.status = 'active'
         AND ($1::int IS NULL OR s.category_id = $1::int)`,
      [categoryId, timeRangeDays],
    );

    const candidates: any[] = [];
    for (const row of rows) {
      const userCount = Number(row.user_count || 0);
      const userAvg = this.round2(Number(row.user_avg || 0));
      const adminCount = Number(row.admin_count || 0);
      const adminAvg = this.round2(Number(row.admin_avg || 0));
      const favoriteCount = Number(row.favorite_count || 0);
      const viewCount = Number(row.view_count || 0);
      const legacyReviewCount = Number(row.legacy_review_count || 0);
      const totalReviewCount = userCount + legacyReviewCount;
      const recentCount = Number(row.recent_count || 0);
      const recentAvg = this.round2(Number(row.recent_avg || 0));

      let score = 0;
      let eligible = false;
      let reason = '';
      let metrics: Record<string, any> = {
        userAverage: userAvg,
        userRatingCount: userCount,
        adminAverage: adminAvg,
        adminRatingCount: adminCount,
        favoriteCount,
        viewCount,
        reviewCount: totalReviewCount,
        recentAverage: recentAvg,
        recentRatingCount: recentCount,
      };

      if (type === 'high_score') {
        eligible = userCount >= minRatingCount && userCount > 0;
        if (eligible) {
          if (config.includeAdminRating && adminCount > 0) {
            const uw = Number(config.userWeight ?? 0.7);
            const aw = Number(config.adminWeight ?? 0.3);
            const totalWeight = uw + aw || 1;
            score = this.round2((userAvg * uw + adminAvg * aw) / totalWeight);
            reason = `学生评分 ${userAvg.toFixed(1)}（${userCount} 人）+ 平台测评 ${adminAvg.toFixed(1)}，综合分 ${score.toFixed(2)}`;
          } else {
            score = userAvg;
            reason = `学生评分 ${userAvg.toFixed(1)}（${userCount} 人评分）`;
          }
          metrics = { ...metrics, compositeScore: score };
        }
      } else if (type === 'editor_pick') {
        eligible = adminCount >= Math.max(1, minRatingCount) && adminCount > 0;
        if (eligible) {
          score = adminAvg;
          reason = `平台测评 ${adminAvg.toFixed(1)}（${adminCount} 位管理员测评）`;
        }
      } else if (type === 'popular') {
        if (minRatingCount > 0) {
          eligible = userCount >= minRatingCount;
        } else {
          eligible = true;
        }
        const fw = Number(config.favoriteWeight ?? 3);
        const vw = Number(config.viewWeight ?? 1);
        const rw = Number(config.ratingWeight ?? 2);
        score = this.round2(favoriteCount * fw + viewCount * vw + totalReviewCount * rw);
        if (score <= 0) eligible = false;
        reason = `收藏 ${favoriteCount} · 浏览 ${viewCount} · 评价 ${totalReviewCount}`;
        metrics = { ...metrics, heatScore: score };
      } else if (type === 'recent_good') {
        eligible = recentCount >= minRatingCount && recentCount > 0;
        if (eligible) {
          score = recentAvg;
          reason = `近 ${timeRangeDays} 天评分 ${recentAvg.toFixed(1)}（${recentCount} 人评分）`;
        }
      }
      if (!eligible) continue;

      candidates.push({
        rankingId: ranking.id,
        shopId: Number(row.id),
        score,
        reason,
        metrics,
        secondaryCount:
          type === 'high_score'
            ? userCount
            : type === 'editor_pick'
              ? adminCount
              : type === 'recent_good'
                ? recentCount
                : favoriteCount,
        row,
      });
    }

    candidates.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.secondaryCount !== a.secondaryCount) return b.secondaryCount - a.secondaryCount;
      if (type === 'popular') {
        if (b.metrics.viewCount !== a.metrics.viewCount) {
          return b.metrics.viewCount - a.metrics.viewCount;
        }
      }
      return a.shopId - b.shopId;
    });

    return candidates.slice(0, limit).map((candidate, index) => {
      const row = candidate.row;
      const rank = index + 1;
      return {
        id: candidate.shopId,
        rankingId: ranking.id,
        shopId: candidate.shopId,
        rank,
        score: candidate.score,
        averageScore:
          type === 'recent_good' ? candidate.metrics.recentAverage : candidate.metrics.userAverage,
        userAverage: candidate.metrics.userAverage,
        ratingCount: candidate.metrics.userRatingCount,
        adminAverageScore: candidate.metrics.adminAverage,
        adminRatingCount: candidate.metrics.adminRatingCount,
        favoriteCount: candidate.metrics.favoriteCount,
        viewCount: candidate.metrics.viewCount,
        reviewCount: candidate.metrics.reviewCount,
        reason: candidate.reason,
        sort: rank,
        auto: true,
        metrics: candidate.metrics,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        shop: {
          id: Number(row.id),
          name: row.name,
          categoryId: Number(row.category_id),
          category: {
            id: Number(row.cat_id),
            name: row.cat_name,
            icon: row.cat_icon || '',
          },
          location: row.location || '',
          price: Number(row.price),
          rating: candidate.metrics.userRatingCount > 0 ? candidate.metrics.userAverage : null,
          ratingSummary: {
            averageScore: candidate.metrics.userRatingCount > 0 ? candidate.metrics.userAverage : null,
            ratingCount: candidate.metrics.userRatingCount,
          },
          businessHours: row.business_hours || '',
          tags: row.tags || [],
          description: row.description || '',
          imageUrl: row.image_url || '',
          status: row.status,
          viewCount: Number(row.view_count || 0),
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        },
      };
    });
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private round2(value: number) {
    return Math.round(value * 100) / 100;
  }

  private async loadSerializedItems(ranking: Ranking, onlyPublishedShops: boolean) {
    if (this.isAutoRanking(ranking)) {
      return this.computeAutoItems(ranking);
    }
    const items = await this.loadItems(ranking.id, onlyPublishedShops);
    const ratingMap = await this.loadUserRatingMap(items.map((item) => item.shopId));
    return items.map((item, index) => ({
      ...this.serializeItem(item, ratingMap.get(item.shopId)),
      rank: index + 1,
    }));
  }

  private async loadUserRatingMap(shopIds: number[]) {
    const map = new Map<number, { averageScore: number | null; ratingCount: number }>();
    const ids = Array.from(new Set(shopIds.filter((id) => Number.isInteger(id) && id > 0)));
    if (!ids.length) return map;
    const rows = await this.dataSource.query(
      `SELECT shop_id AS "shopId", COUNT(*)::int AS count, ROUND(AVG(score)::numeric, 2) AS avg
       FROM shop_ratings WHERE status = 'active' AND shop_id = ANY($1::int[])
       GROUP BY shop_id`,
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

  private async loadAdminDetail(id: number) {
    const ranking = await this.findRankingOrFail(id);
    const items = await this.loadSerializedItems(ranking, true);
    return {
      ...this.serializeRanking(ranking, items.length),
      items,
      preview: this.isAutoRanking(ranking),
    };
  }

  private async findRankingOrFail(id: number) {
    const ranking = await this.rankingRepository.findOne({ where: { id } });
    if (!ranking) throw new NotFoundException('榜单不存在');
    return ranking;
  }

  private async loadItems(rankingId: number, onlyPublishedShops: boolean) {
    const qb = this.itemRepository
      .createQueryBuilder('item')
      .innerJoinAndSelect('item.shop', 'shop')
      .leftJoinAndSelect('shop.category', 'category')
      .where('item.rankingId = :rankingId', { rankingId })
      .orderBy('item.sort', 'ASC')
      .addOrderBy('item.id', 'ASC');
    if (onlyPublishedShops) {
      qb.andWhere('shop.status = :published', { published: 'published' });
      qb.andWhere('category.status = :active', { active: 'active' });
    }
    return qb.getMany();
  }

  private async countVisibleItems(rankingIds: number[]) {
    const map = new Map<number, number>();
    if (!rankingIds.length) return map;
    const rows = await this.itemRepository
      .createQueryBuilder('item')
      .innerJoin('item.shop', 'shop')
      .leftJoin('shop.category', 'category')
      .select('item.rankingId', 'rankingId')
      .addSelect('COUNT(*)', 'count')
      .where('item.rankingId IN (:...ids)', { ids: rankingIds })
      .andWhere('shop.status = :published', { published: 'published' })
      .andWhere('category.status = :active', { active: 'active' })
      .groupBy('item.rankingId')
      .getRawMany();
    for (const row of rows) {
      map.set(Number(row.rankingId), Number(row.count));
    }
    return map;
  }

  private async countAllItems(rankingIds: number[]) {
    const map = new Map<number, number>();
    if (!rankingIds.length) return map;
    const rows = await this.itemRepository
      .createQueryBuilder('item')
      .select('item.rankingId', 'rankingId')
      .addSelect('COUNT(*)', 'count')
      .where('item.rankingId IN (:...ids)', { ids: rankingIds })
      .groupBy('item.rankingId')
      .getRawMany();
    for (const row of rows) {
      map.set(Number(row.rankingId), Number(row.count));
    }
    return map;
  }

  private assertPublishable(title: string, items: RankingItem[]) {
    if (!String(title || '').trim()) {
      throw new BadRequestException('榜单标题不能为空，无法发布');
    }
    if (!items.length) {
      throw new BadRequestException('榜单至少需要添加一个店铺后才能发布');
    }
    const invalid = items.filter((item) => !item.shop || item.shop.status !== 'published');
    if (invalid.length) {
      const names = invalid.map((item) => item.shop?.name || `店铺#${item.shopId}`).join('、');
      throw new BadRequestException(
        `榜单包含未通过审核或已下架的店铺（${names}），请先移除或重新审核后再发布`,
      );
    }
  }

  private assertAutoPublishable(title: string, items: any[]) {
    if (!String(title || '').trim()) {
      throw new BadRequestException('榜单标题不能为空，无法发布');
    }
    if (!items.length) {
      throw new BadRequestException('当前榜单规则下暂无符合条件的已上架店铺，无法发布');
    }
  }

  private serializeRanking(ranking: Ranking, itemCount: number) {
    const type = (ranking.type || 'manual') as RankingType;
    return {
      id: ranking.id,
      title: ranking.title,
      coverImage: ranking.coverImage || '',
      description: ranking.description || '',
      status: ranking.status,
      type,
      isAuto: type !== 'manual',
      auto: type !== 'manual',
      ruleConfig: ranking.ruleConfig || {},
      calculationNote: ranking.calculationNote || '',
      calculationRule: ranking.calculationNote || '',
      sort: ranking.sort,
      itemCount,
      createdAt: ranking.createdAt,
      updatedAt: ranking.updatedAt,
    };
  }

  private serializeItem(
    item: RankingItem,
    ratingSummary?: { averageScore: number | null; ratingCount: number },
  ) {
    const shop = item.shop;
    const summary = ratingSummary || { averageScore: null, ratingCount: 0 };
    return {
      id: item.id,
      rankingId: item.rankingId,
      shopId: item.shopId,
      reason: item.reason || '',
      sort: item.sort,
      auto: false,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      shop: shop
        ? {
            id: shop.id,
            name: shop.name,
            categoryId: shop.categoryId,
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
            createdAt: shop.createdAt,
            updatedAt: shop.updatedAt,
          }
        : null,
    };
  }
}
