import { Roles } from '../common/decorators/roles.decorator';
import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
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
    private readonly dataSource: DataSource,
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
    const extraRows = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM posts) AS "postTotal",
         (SELECT COUNT(*)::int FROM posts WHERE status = 'published') AS "publishedPosts",
         (SELECT COUNT(*)::int FROM post_comments WHERE status = 'published') AS "commentTotal",
         (SELECT COUNT(*)::int FROM reports WHERE status = 'pending') AS "pendingReports",
         (SELECT COUNT(*)::int FROM profiles) AS "userTotal",
         (SELECT COUNT(*)::int FROM user_follows) AS "followTotal",
         (SELECT COUNT(*)::int FROM shop_claims WHERE status = 'pending') AS "pendingShopClaims",
         (SELECT COUNT(*)::int FROM shop_claims WHERE status = 'approved') AS "verifiedMerchantTotal",
         (SELECT COUNT(*)::int FROM conversations) AS "conversationTotal",
         (SELECT COUNT(*)::int FROM messages) AS "messageTotal",
         (SELECT COUNT(*)::int FROM shop_ratings) AS "ratingTotal",
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'active') AS "activeRatings",
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'hidden') AS "hiddenRatings",
         (SELECT COUNT(*)::int FROM shop_ratings WHERE status = 'deleted') AS "deletedRatings",
         (SELECT COUNT(*)::int FROM admin_shop_ratings) AS "platformRatingTotal",
         (SELECT COALESCE(ROUND(AVG(score)::numeric, 2), 0) FROM shop_ratings WHERE status = 'active') AS "averageRating",
         (SELECT COUNT(*)::int FROM rankings WHERE type <> 'manual') AS "autoRankingTotal",
         (SELECT COUNT(*)::int FROM admin_operation_logs) AS "operationLogTotal"`,
    );
    const extra = extraRows[0] || {};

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
      postTotal: Number(extra.postTotal || 0),
      publishedPosts: Number(extra.publishedPosts || 0),
      commentTotal: Number(extra.commentTotal || 0),
      pendingReports: Number(extra.pendingReports || 0),
      userTotal: Number(extra.userTotal || 0),
      followTotal: Number(extra.followTotal || 0),
      pendingShopClaims: Number(extra.pendingShopClaims || 0),
      verifiedMerchantTotal: Number(extra.verifiedMerchantTotal || 0),
      conversationTotal: Number(extra.conversationTotal || 0),
      messageTotal: Number(extra.messageTotal || 0),
      ratingTotal: Number(extra.ratingTotal || 0),
      activeRatings: Number(extra.activeRatings || 0),
      hiddenRatings: Number(extra.hiddenRatings || 0),
      deletedRatings: Number(extra.deletedRatings || 0),
      platformRatingTotal: Number(extra.platformRatingTotal || 0),
      averageRating: Number(extra.averageRating || 0),
      autoRankingTotal: Number(extra.autoRankingTotal || 0),
      operationLogTotal: Number(extra.operationLogTotal || 0),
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
