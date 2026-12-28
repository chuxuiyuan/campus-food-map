import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { Shop } from '../shops/entities/shop.entity';
import { ShopsService } from '../shops/shops.service';
import { Favorite } from './entities/favorite.entity';

@Injectable()
export class FavoritesService {
  constructor(
    @InjectRepository(Favorite)
    private readonly favoriteRepository: Repository<Favorite>,
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    private readonly shopsService: ShopsService,
  ) {}

  /** 返回当前用户全部收藏 ID + 仍已上架的店铺列表（离线/下架店铺不展示但保留收藏关系） */
  async listForUser(userId: string) {
    const rows = await this.favoriteRepository.find({
      where: { userId },
      order: { createdAt: 'DESC', shopId: 'ASC' },
    });
    const shopIds = rows.map((row) => row.shopId);
    const list = await this.shopsService.findPublishedByIds(shopIds);
    return { shopIds, list, total: shopIds.length };
  }

  async add(userId: string, shopId: number) {
    await this.assertPublishedShop(shopId);
    await this.favoriteRepository
      .createQueryBuilder()
      .insert()
      .into(Favorite)
      .values({ userId, shopId })
      .orIgnore()
      .execute();
    return { shopId, favorited: true };
  }

  async remove(userId: string, shopId: number) {
    await this.favoriteRepository.delete({ userId, shopId });
    return { shopId, favorited: false };
  }

  /** 把本地缓存中的收藏并入云端（仅保留真实存在且已上架的店铺），返回合并后的云端列表 */
  async sync(userId: string, rawShopIds: number[]) {
    const uniqueIds = Array.from(
      new Set((rawShopIds || []).map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0)),
    ).slice(0, 500);
    if (uniqueIds.length) {
      const published = await this.shopRepository
        .createQueryBuilder('shop')
        .innerJoin(Category, 'category', 'category.id = shop.categoryId')
        .where('shop.id IN (:...ids)', { ids: uniqueIds })
        .andWhere('shop.status = :status', { status: 'published' })
        .andWhere('category.status = :active', { active: 'active' })
        .select('shop.id', 'id')
        .getRawMany();
      const validIds = published
        .map((row) => Number(row.id))
        .filter((id) => Number.isInteger(id) && id > 0);
      if (validIds.length) {
        const existing = await this.favoriteRepository.find({ where: { userId } });
        const existingIds = new Set(existing.map((item) => item.shopId));
        const toInsert = validIds.filter((id) => !existingIds.has(id));
        if (toInsert.length) {
          await this.favoriteRepository
            .createQueryBuilder()
            .insert()
            .into(Favorite)
            .values(toInsert.map((shopId) => ({ userId, shopId })))
            .orIgnore()
            .execute();
        }
      }
    }
    return this.listForUser(userId);
  }

  private async assertPublishedShop(shopId: number) {
    const shop = await this.shopRepository.findOne({ where: { id: shopId } });
    if (!shop || shop.status !== 'published') {
      throw new NotFoundException('店铺不存在或已下架');
    }
    const category = await this.categoryRepository.findOne({ where: { id: shop.categoryId } });
    if (!category || category.status !== 'active') {
      throw new NotFoundException('店铺不存在或已下架');
    }
    return shop;
  }
}
