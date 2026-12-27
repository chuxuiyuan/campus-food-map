import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Shop } from '../shops/entities/shop.entity';
import { AddRankingItemDto } from './dto/add-ranking-item.dto';
import { CreateRankingDto } from './dto/create-ranking.dto';
import { QueryRankingsDto } from './dto/query-rankings.dto';
import { UpdateRankingItemDto } from './dto/update-ranking-item.dto';
import { UpdateRankingItemsSortDto } from './dto/update-ranking-items-sort.dto';
import { UpdateRankingDto } from './dto/update-ranking.dto';
import { RankingItem } from './entities/ranking-item.entity';
import { Ranking, RankingStatus } from './entities/ranking.entity';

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
    const counts = await this.countVisibleItems(rows.map((r) => r.id));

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
    const items = await this.loadItems(id, true);
    return {
      ...this.serializeRanking(ranking, items.length),
      items: items.map((item) => this.serializeItem(item)),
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
    const counts = await this.countAllItems(rows.map((r) => r.id));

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

  async create(dto: CreateRankingDto) {
    const status: RankingStatus = dto.status || 'draft';
    if (status === 'published') {
      throw new BadRequestException('新建榜单请先保存为草稿并添加店铺后再发布');
    }
    const ranking = this.rankingRepository.create({
      title: dto.title,
      description: dto.description ?? '',
      coverImage: dto.coverImage ?? '',
      sort: dto.sort ?? 0,
      status,
    });
    const saved = await this.rankingRepository.save(ranking);
    return this.loadAdminDetail(saved.id);
  }

  async update(id: number, dto: UpdateRankingDto) {
    const ranking = await this.findRankingOrFail(id);
    const nextTitle = dto.title ?? ranking.title;
    const nextStatus = dto.status ?? ranking.status;
    if (nextStatus === 'published') {
      const items = await this.loadItems(id, false);
      this.assertPublishable(nextTitle, items);
    }
    Object.assign(ranking, {
      title: nextTitle,
      description: dto.description ?? ranking.description,
      coverImage: dto.coverImage ?? ranking.coverImage,
      sort: dto.sort ?? ranking.sort,
      status: nextStatus,
    });
    await this.rankingRepository.save(ranking);
    return this.loadAdminDetail(id);
  }

  async updateStatus(id: number, status: RankingStatus) {
    const ranking = await this.findRankingOrFail(id);
    if (status === 'published') {
      const items = await this.loadItems(id, false);
      this.assertPublishable(ranking.title, items);
    }
    ranking.status = status;
    await this.rankingRepository.save(ranking);
    return this.loadAdminDetail(id);
  }

  async remove(id: number) {
    await this.dataSource.transaction(async (manager) => {
      const ranking = await manager.findOne(Ranking, { where: { id } });
      if (!ranking) throw new NotFoundException('榜单不存在');
      await manager.delete(RankingItem, { rankingId: id });
      await manager.delete(Ranking, id);
    });
    return { deleted: true };
  }

  async addItem(rankingId: number, dto: AddRankingItemDto) {
    await this.findRankingOrFail(rankingId);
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
    await this.findRankingOrFail(rankingId);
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
    await this.findRankingOrFail(rankingId);
    const item = await this.itemRepository.findOne({ where: { id: itemId, rankingId } });
    if (!item) throw new NotFoundException('榜单条目不存在');
    await this.itemRepository.delete({ id: itemId, rankingId });
    return { deleted: true };
  }

  async updateItemsSort(rankingId: number, dto: UpdateRankingItemsSortDto) {
    await this.findRankingOrFail(rankingId);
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

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private async loadAdminDetail(id: number) {
    const ranking = await this.findRankingOrFail(id);
    const items = await this.loadItems(id, false);
    return {
      ...this.serializeRanking(ranking, items.length),
      items: items.map((item) => this.serializeItem(item)),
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

  private serializeRanking(ranking: Ranking, itemCount: number) {
    return {
      id: ranking.id,
      title: ranking.title,
      coverImage: ranking.coverImage || '',
      description: ranking.description || '',
      status: ranking.status,
      sort: ranking.sort,
      itemCount,
      createdAt: ranking.createdAt,
      updatedAt: ranking.updatedAt,
    };
  }

  private serializeItem(item: RankingItem) {
    const shop = item.shop;
    return {
      id: item.id,
      rankingId: item.rankingId,
      shopId: item.shopId,
      reason: item.reason || '',
      sort: item.sort,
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
            rating: Number(shop.rating),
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
