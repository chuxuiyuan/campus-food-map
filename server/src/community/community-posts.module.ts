import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminPollsController } from './admin-polls.controller';
import { CommentsController } from './comments.controller';
import { PostBoard } from './entities/post-board.entity';
import { Poll } from './entities/poll.entity';
import { PollReport } from './entities/poll-report.entity';
import { PostComment } from './entities/post-comment.entity';
import { PostLike } from './entities/post-like.entity';
import { Post } from './entities/post.entity';
import { Report } from './entities/report.entity';
import { VoteOption } from './entities/vote-option.entity';
import { VoteRecord } from './entities/vote-record.entity';
import { AdminPostBoardsController, PostBoardsController } from './post-boards.controller';
import { PostBoardsService } from './post-boards.service';
import { PollsController } from './polls.controller';
import { PollsService } from './polls.service';
import { PostsController } from './posts.controller';
import { PostsService } from './posts.service';
import { ReportsController } from './reports.controller';
import { ProfilesModule } from '../profiles/profiles.module';
import { NotificationsModule } from '../social/notifications.module';

@Module({
  imports: [
    ProfilesModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Post,
      PostComment,
      PostLike,
      Poll,
      PollReport,
      PostBoard,
      VoteOption,
      VoteRecord,
      Report,
    ]),
  ],
  controllers: [
    PostsController,
    CommentsController,
    PollsController,
    ReportsController,
    AdminModerationController,
    AdminPollsController,
    PostBoardsController,
    AdminPostBoardsController,
  ],
  providers: [PostsService, PollsService, PostBoardsService],
  exports: [PostsService, PollsService, PostBoardsService],
})
export class CommunityPostsModule {}
