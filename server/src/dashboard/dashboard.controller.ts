import { Roles } from '../common/decorators/roles.decorator';
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { CommunityService } from '../community/community.service';
import { Ranking } from '../rankings/entities/ranking.entity';
import { Shop } from '../shops/entities/shop.entity';

@ApiTags('admin-dashboard')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/dashboard')
export class DashboardController {
  constructor(
    @InjectRepository(Shop) private readonly shopRepository: Repository<Shop>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Ranking) private readonly rankingRepository: Repository<Ranking>,
    private readonly communityService: CommunityService,
  ) {}

  @Get()
  @ApiOperation({
    summary: '数据概览（需 JWT）',
    description:
      '返回店铺总数、已通过数、待审核数、已驳回数、已下架数、分类总数、榜单总数、已发布榜单数、评价总数、已隐藏评价数、累计投票数，以及最近新增的 5 家店铺（按创建时间倒序）。',
  })
  async overview() {
    const [
      shopTotal,
      published,
      pending,
      rejected,
      offline,
      categoryTotal,
      rankingTotal,
      publishedRankings,
      recent,
    ] = await Promise.all([
      this.shopRepository.count(),
      this.shopRepository.count({ where: { status: 'published' } }),
      this.shopRepository.count({ where: { status: 'pending' } }),
      this.shopRepository.count({ where: { status: 'rejected' } }),
      this.shopRepository.count({ where: { status: 'offline' } }),
      this.categoryRepository.count(),
      this.rankingRepository.count(),
      this.rankingRepository.count({ where: { status: 'published' } }),
      this.shopRepository.find({
        order: { createdAt: 'DESC', id: 'DESC' },
        take: 5,
        relations: ['category'],
      }),
    ]);
    const { reviewTotal, hiddenReviews, voteTotal } =
      await this.communityService.getDashboardCounts();

    return {
      shopTotal,
      published,
      pending,
      rejected,
      offline,
      categoryTotal,
      rankingTotal,
      publishedRankings,
      reviewTotal,
      hiddenReviews,
      voteTotal,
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
