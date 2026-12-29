import { Module } from '@nestjs/common';
import { CommunityPostsModule } from '../community/community-posts.module';
import { AdminNotificationsController } from './admin-notifications.controller';
import { AdminSocialController } from './admin-social.controller';
import { FollowsService } from './follows.service';
import { ConversationsController, MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import {
  NotificationSettingsController,
  NotificationsController,
} from './notifications.controller';
import { NotificationsModule } from './notifications.module';
import { ShopClaimsController } from './shop-claims.controller';
import { ShopClaimsService } from './shop-claims.service';
import { UsersController } from './users.controller';

@Module({
  imports: [CommunityPostsModule, NotificationsModule],
  controllers: [
    ConversationsController,
    MessagesController,
    UsersController,
    NotificationsController,
    NotificationSettingsController,
    ShopClaimsController,
    AdminSocialController,
    AdminNotificationsController,
  ],
  providers: [MessagesService, FollowsService, ShopClaimsService],
  exports: [MessagesService, FollowsService, ShopClaimsService],
})
export class SocialModule {}
