import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../categories/entities/category.entity';
import { CommunityModule } from '../community/community.module';
import { ProfilesModule } from '../profiles/profiles.module';
import { NotificationsModule } from '../social/notifications.module';
import { AdminShopsController } from './admin-shops.controller';
import { Dish } from './entities/dish.entity';
import { ShopReview } from './entities/shop-review.entity';
import { Shop } from './entities/shop.entity';
import { ShopsController } from './shops.controller';
import { ShopsService } from './shops.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Shop, Dish, Category, ShopReview]),
    CommunityModule,
    ProfilesModule,
    NotificationsModule,
  ],
  controllers: [ShopsController, AdminShopsController],
  providers: [ShopsService],
  exports: [ShopsService],
})
export class ShopsModule {}
