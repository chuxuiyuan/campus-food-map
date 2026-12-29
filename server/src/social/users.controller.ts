import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Public, RequireAuth } from '../common/decorators/public.decorator';
import { QueryPostsDto } from '../community/dto/query-community.dto';
import { PostsService } from '../community/posts.service';
import { PageQueryDto } from './dto/social.dto';
import { FollowsService } from './follows.service';

@ApiTags('用户主页与关注')
@Public()
@Controller('users')
export class UsersController {
  constructor(
    private readonly followsService: FollowsService,
    private readonly postsService: PostsService,
  ) {}

  @Get(':id/following')
  @ApiOperation({ summary: '查看用户的关注列表（公开）' })
  following(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQueryDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.followsService.listFollowing(id, query, user?.id);
  }

  @Get(':id/followers')
  @ApiOperation({ summary: '查看用户的粉丝列表（公开）' })
  followers(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQueryDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.followsService.listFollowers(id, query, user?.id);
  }

  @Get(':id/posts')
  @ApiOperation({ summary: '查看用户发布的公开帖子（公开）' })
  posts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryPostsDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.postsService.listByUser(id, query, user);
  }

  @Post(':id/follow')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '关注用户（需登录，不能关注自己）' })
  follow(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.followsService.follow(user.id, id);
  }

  @Delete(':id/follow')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({ summary: '取消关注用户（需登录）' })
  unfollow(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.followsService.unfollow(user.id, id);
  }

  @Get(':id')
  @ApiOperation({ summary: '查看公开个人主页信息（公开，含关注数、粉丝数、帖子数与是否已关注）' })
  profile(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: AuthUser) {
    return this.followsService.getPublicProfile(id, user?.id);
  }
}
