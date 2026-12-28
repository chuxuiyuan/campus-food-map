import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { QueryCommentsDto, QueryPostsDto } from './dto/query-community.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { PostsService } from './posts.service';

@ApiTags('社区帖子')
@Controller('posts')
export class PostsController {
  constructor(private readonly postsService: PostsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: '帖子列表（游客可访问，仅返回正常状态）' })
  list(@Query() query: QueryPostsDto, @CurrentUser() user?: AuthUser) {
    return this.postsService.listPublic(query, user);
  }

  @Get('mine')
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的帖子（需登录，含隐藏状态）' })
  mine(@CurrentUser() user: AuthUser, @Query() query: QueryPostsDto) {
    return this.postsService.listMine(user.id, query);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: '帖子详情（游客可访问，仅返回正常状态）' })
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthUser) {
    return this.postsService.findOnePublic(id, user);
  }

  @Post()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '发布帖子（需登录）' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePostDto) {
    return this.postsService.create(user.id, dto);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: '编辑自己的帖子（需登录）' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePostDto,
  ) {
    return this.postsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @ApiOperation({ summary: '删除自己的帖子（需登录）' })
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.remove(user.id, id);
  }

  @Post(':id/like')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '点赞帖子（需登录，重复点赞幂等）' })
  like(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.like(user.id, id);
  }

  @Delete(':id/like')
  @ApiBearerAuth()
  @ApiOperation({ summary: '取消点赞帖子（需登录）' })
  unlike(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.unlike(user.id, id);
  }

  @Public()
  @Get(':id/comments')
  @ApiOperation({ summary: '帖子评论列表（游客可访问，仅返回正常状态）' })
  listComments(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: QueryCommentsDto,
  ) {
    return this.postsService.listComments(id, query);
  }

  @Post(':id/comments')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '发布评论（需登录）' })
  createComment(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateCommentDto,
  ) {
    return this.postsService.createComment(user.id, id, dto);
  }
}
