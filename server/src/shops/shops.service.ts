import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { Dish } from './entities/dish.entity';
import { Shop, ShopStatus } from './entities/shop.entity';
import { QueryShopsDto } from './dto/query-shops.dto';

export interface ListShopsOptions {
  onlyPublished: boolean;
  status?: ShopStatus;
}

@Injectable()
export class ShopsService {
  constructor(
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
    @InjectRepository(Dish)
    private readonly dishRepository: Repository<Dish>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    private readonly dataSource: DataSource,
  ) {}

  /** 列表：公开接口强制 onlyPublished，管理端可按状态筛选 */
  async list(query: QueryShopsDto, options: ListShopsOptions) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 10));

    const qb = this.shopRepository
      .createQueryBuilder('shop')
      .leftJoinAndSelect('shop.category', 'category');

    if (options.onlyPublished) {
      qb.andWhere('shop.status = :published', { published: 'published' });
      qb.andWhere('category.status = :activeCategory', { activeCategory: 'active' });
    } else if (options.status) {
      qb.andWhere('shop.status = :status', { status: options.status });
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
    if (sort === 'rating') qb.orderBy('shop.rating', direction);
    else if (sort === 'price') qb.orderBy('shop.price', direction);
    else qb.orderBy('shop.createdAt', 'DESC');
    qb.addOrderBy('shop.id', 'DESC');

    qb.skip((page - 1) * pageSize).take(pageSize);
    const [shops, total] = await qb.getManyAndCount();
    const dishMap = await this.loadDishes(shops.map((s) => s.id));

    return {
      list: shops.map((shop) => this.serialize(shop, dishMap.get(shop.id) || [])),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 公开详情：仅 published 且所属分类 active */
  async findOnePublic(id: number) {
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
    const dishes = await this.loadDishes([id]);
    return this.serialize(shop, dishes.get(id) || []);
  }

  /** 管理端详情 */
  async findOneAdmin(id: number) {
    const shop = await this.shopRepository.findOne({
      where: { id },
      relations: ['category'],
    });
    if (!shop) throw new NotFoundException('店铺不存在');
    const dishes = await this.loadDishes([id]);
    return this.serialize(shop, dishes.get(id) || []);
  }

  async create(dto: CreateShopDto) {
    await this.assertCategory(dto.categoryId);
    const shop = this.shopRepository.create({
      name: dto.name,
      categoryId: dto.categoryId,
      location: dto.location ?? '',
      price: dto.price ?? 0,
      rating: dto.rating ?? 0,
      businessHours: dto.businessHours ?? '',
      tags: dto.tags ?? [],
      description: dto.description ?? '',
      imageUrl: dto.imageUrl ?? '',
      status: dto.status ?? 'pending',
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

  async update(id: number, dto: UpdateShopDto) {
    const shop = await this.shopRepository.findOne({ where: { id } });
    if (!shop) throw new NotFoundException('店铺不存在');
    if (dto.categoryId !== undefined) await this.assertCategory(dto.categoryId);

    await this.dataSource.transaction(async (manager) => {
      Object.assign(shop, {
        name: dto.name ?? shop.name,
        categoryId: dto.categoryId ?? shop.categoryId,
        location: dto.location ?? shop.location,
        price: dto.price ?? shop.price,
        rating: dto.rating ?? shop.rating,
        businessHours: dto.businessHours ?? shop.businessHours,
        tags: dto.tags ?? shop.tags,
        description: dto.description ?? shop.description,
        imageUrl: dto.imageUrl ?? shop.imageUrl,
        status: dto.status ?? shop.status,
      });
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
    const result = await this.shopRepository.delete(id);
    if (!result.affected) throw new NotFoundException('店铺不存在');
    return { deleted: true };
  }

  async updateStatus(id: number, status: ShopStatus) {
    const shop = await this.shopRepository.findOne({ where: { id } });
    if (!shop) throw new NotFoundException('店铺不存在');
    shop.status = status;
    await this.shopRepository.save(shop);
    return this.findOneAdmin(id);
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

    const status: ShopStatus = ['pending', 'published', 'offline'].includes(input?.status)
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
        createdAt: shop.createdAt,
        updatedAt: shop.updatedAt,
      };
    });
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

  private serialize(shop: Shop, dishes: Dish[]) {
    return {
      id: shop.id,
      name: shop.name,
      categoryId: shop.categoryId ?? shop.category?.id,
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
      dishes: dishes.map((d) => ({
        id: d.id,
        name: d.name,
        price: Number(d.price),
        description: d.description,
        sort: d.sort,
      })),
      createdAt: shop.createdAt,
      updatedAt: shop.updatedAt,
    };
  }
}
