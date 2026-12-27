import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Shop } from '../shops/entities/shop.entity';
import { AdminRankingsController } from './admin-rankings.controller';
import { RankingItem } from './entities/ranking-item.entity';
import { Ranking } from './entities/ranking.entity';
import { RankingsController } from './rankings.controller';
import { RankingsService } from './rankings.service';

@Module({
  imports: [TypeOrmModule.forFeature([Ranking, RankingItem, Shop])],
  controllers: [RankingsController, AdminRankingsController],
  providers: [RankingsService],
  exports: [RankingsService],
})
export class RankingsModule {}
