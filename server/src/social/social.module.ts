import { Module } from '@nestjs/common';
import { CommunityPostsModule } from '../community/community-posts.module';
import { AdminSocialController } from './admin-social.controller';
import { FollowsService } from './follows.service';
import { ConversationsController, MessagesController } from './messages.controller';
import { MessagesService } from './messages.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ShopClaimsController } from './shop-claims.controller';
import { ShopClaimsService } from './shop-claims.service';
import { UsersController } from './users.controller';

@Module({
  imports: [CommunityPostsModule],
  controllers: [
    ConversationsController,
    MessagesController,
    UsersController,
    NotificationsController,
    ShopClaimsController,
    AdminSocialController,
  ],
  providers: [MessagesService, FollowsService, NotificationsService, ShopClaimsService],
  exports: [MessagesService, FollowsService, NotificationsService, ShopClaimsService],
})
export class SocialModule {}
