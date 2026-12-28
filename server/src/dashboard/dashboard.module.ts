import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../categories/entities/category.entity';
import { CommunityModule } from '../community/community.module';
import { Ranking } from '../rankings/entities/ranking.entity';
import { Shop } from '../shops/entities/shop.entity';
import { DashboardController } from './dashboard.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Shop, Category, Ranking]), CommunityModule],
  controllers: [DashboardController],
})
export class DashboardModule {}
