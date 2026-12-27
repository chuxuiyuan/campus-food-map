import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { Shop } from '../shops/entities/shop.entity';

@ApiTags('admin-dashboard')
@ApiBearerAuth()
@Controller('admin/dashboard')
export class DashboardController {
  constructor(
    @InjectRepository(Shop) private readonly shopRepository: Repository<Shop>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  @Get()
  @ApiOperation({
    summary: '数据概览（需 JWT）',
    description:
      '返回店铺总数、已上架数、待审核数、已下架数、分类总数，以及最近新增的 5 家店铺（按创建时间倒序）。',
  })
  async overview() {
    const [shopTotal, published, pending, offline, categoryTotal, recent] =
      await Promise.all([
        this.shopRepository.count(),
        this.shopRepository.count({ where: { status: 'published' } }),
        this.shopRepository.count({ where: { status: 'pending' } }),
        this.shopRepository.count({ where: { status: 'offline' } }),
        this.categoryRepository.count(),
        this.shopRepository.find({
          order: { createdAt: 'DESC', id: 'DESC' },
          take: 5,
          relations: ['category'],
        }),
      ]);

    return {
      shopTotal,
      published,
      pending,
      offline,
      categoryTotal,
      recentShops: recent.map((shop) => ({
        id: shop.id,
        name: shop.name,
        status: shop.status,
        price: Number(shop.price),
        rating: Number(shop.rating),
        categoryName: shop.category?.name || '',
        createdAt: shop.createdAt,
        updatedAt: shop.updatedAt,
      })),
    };
  }
}
