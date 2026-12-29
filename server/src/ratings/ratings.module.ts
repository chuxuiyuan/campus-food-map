import { Module } from '@nestjs/common';
import { AdminRatingsController } from './admin-ratings.controller';
import { MyRatingsController, RatingsController } from './ratings.controller';
import { RatingsService } from './ratings.service';
import { NotificationsModule } from '../social/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [RatingsController, MyRatingsController, AdminRatingsController],
  providers: [RatingsService],
  exports: [RatingsService],
})
export class RatingsModule {}
