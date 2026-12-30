import { Module } from '@nestjs/common';
import { CommunityPostsModule } from '../community/community-posts.module';
import { RatingsModule } from '../ratings/ratings.module';
import { ShopsModule } from '../shops/shops.module';
import { NotificationsModule } from '../social/notifications.module';
import { ReviewCenterController, ShopSuggestionsController } from './review-center.controller';
import { ReviewCenterService } from './review-center.service';

@Module({
  imports: [ShopsModule, CommunityPostsModule, RatingsModule, NotificationsModule],
  controllers: [ReviewCenterController, ShopSuggestionsController],
  providers: [ReviewCenterService],
  exports: [ReviewCenterService],
})
export class ReviewCenterModule {}
