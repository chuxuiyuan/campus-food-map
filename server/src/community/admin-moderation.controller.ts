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
import { Roles } from '../common/decorators/roles.decorator';
import {
  AdminQueryPostsDto,
  FeaturePostDto,
  PinPostDto,
  QueryCommentsDto,
  QueryReportsDto,
  UpdatePostFeatureDto,
  UpdatePostPinDto,
  UpdateReportStatusDto,
} from './dto/query-community.dto';
import { PostsService } from './posts.service';
import { ReviewPostDto } from './dto/review-post.dto';

@ApiTags('社区内容管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin')
export class AdminModerationController {
  constructor(private readonly postsService: PostsService) {}

  @Get('posts')
  @ApiOperation({
    summary: '帖子管理列表（需管理员）',
    description: '支持 status（published / hidden）、keyword、id 与分页，返回作者、点赞 / 评论数与待处理举报数。',
  })
  listPosts(@Query() query: AdminQueryPostsDto) {
    return this.postsService.adminListPosts(query);
  }

  @Patch('posts/:id/review')
  @ApiOperation({
    summary: '板块发帖审核（需管理员）',
    description: '仅待审核（pending）帖子可审核：approve 通过后公开，reject 驳回必填原因；结果写入站内短信与操作日志。',
  })
  reviewPost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewPostDto,
  ) {
    return this.postsService.adminReviewPost(user.id, id, dto);
  }

  @Delete('posts/:id')
  @ApiOperation({
    summary: '删除 / 下架违规帖子（需管理员）',
    description: '将帖子状态置为 hidden，同时下架关联投票并处理相关待处理举报；公开接口不再返回该帖子。',
  })
  removePost(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.adminRemovePost(
      user.id,
      id,
      { role: user.role, reason: '删除违规帖子' },
      'delete',
    );
  }

  @Patch('posts/:id/hide')
  @ApiOperation({ summary: '隐藏违规帖子（需管理员，隐藏后自动取消置顶并记录操作日志）' })
  hidePost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('reason') reason?: string,
  ) {
    return this.postsService.adminRemovePost(
      user.id,
      id,
      { role: user.role, reason: reason || '隐藏违规帖子' },
      'hide',
    );
  }

  @Patch('posts/:id/restore')
  @ApiOperation({ summary: '恢复已下架 / 隐藏帖子（需管理员）' })
  restorePost(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.adminRestorePost(id, {
      id: user.id,
      role: user.role,
      reason: '恢复帖子',
    });
  }

  @Post('posts/:id/pin')
  @HttpCode(200)
  @ApiOperation({
    summary: '置顶帖子（需管理员，支持有效期，过期自动取消）',
    description: 'body 可含 expiresAt（ISO 时间）/ pinExpiresAt / expiresInHours / expiresInDays / reason；pinned=false 等价取消置顶；被隐藏或删除的帖子不能置顶。',
  })
  createPin(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PinPostDto,
  ) {
    const pinned = dto.pinned === false ? false : true;
    const expiresAt = dto.expiresAt || dto.pinExpiresAt || null;
    let expiresInHours = dto.expiresInHours;
    if (expiresInHours === undefined && dto.expiresInDays !== undefined) {
      expiresInHours = Number(dto.expiresInDays) * 24;
    }
    return this.postsService.adminSetPinned(id, pinned, {
      expiresAt,
      expiresInHours,
      operatorId: user.id,
      operatorRole: user.role,
      reason: dto.reason,
    });
  }

  @Delete('posts/:id/pin')
  @ApiOperation({ summary: '取消置顶帖子（需管理员）' })
  unpinPost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('reason') reason?: string,
  ) {
    return this.postsService.adminSetPinned(id, false, {
      operatorId: user.id,
      operatorRole: user.role,
      reason: reason || '取消置顶',
    });
  }

  @Patch('posts/:id/pin')
  @ApiOperation({ summary: '置顶 / 取消置顶帖子（需管理员，兼容接口）' })
  pinPost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePostPinDto,
  ) {
    return this.postsService.adminSetPinned(id, dto.pinned, {
      operatorId: user.id,
      operatorRole: user.role,
    });
  }

  @Post('posts/:id/feature')
  @HttpCode(200)
  @ApiOperation({ summary: '加精帖子（需管理员，写入操作日志）' })
  createFeature(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: FeaturePostDto,
  ) {
    const featured = dto.featured === false ? false : true;
    return this.postsService.adminSetFeatured(id, featured, {
      operatorId: user.id,
      operatorRole: user.role,
      reason: dto.reason,
    });
  }

  @Delete('posts/:id/feature')
  @ApiOperation({ summary: '取消加精帖子（需管理员）' })
  unfeaturePost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('reason') reason?: string,
  ) {
    return this.postsService.adminSetFeatured(id, false, {
      operatorId: user.id,
      operatorRole: user.role,
      reason: reason || '取消加精',
    });
  }

  @Patch('posts/:id/feature')
  @ApiOperation({ summary: '加精 / 取消加精帖子（需管理员，兼容接口）' })
  featurePost(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePostFeatureDto,
  ) {
    return this.postsService.adminSetFeatured(id, dto.featured, {
      operatorId: user.id,
      operatorRole: user.role,
    });
  }

  @Get('comments')
  @ApiOperation({
    summary: '评论管理列表（需管理员）',
    description: '支持 postId、status（published / hidden）、keyword 与分页。',
  })
  listComments(@Query() query: QueryCommentsDto) {
    return this.postsService.adminListComments(query);
  }

  @Delete('comments/:id')
  @ApiOperation({
    summary: '删除 / 隐藏违规评论（需管理员）',
    description: '将评论状态置为 hidden，同时处理相关待处理举报；公开接口不再返回该评论。',
  })
  removeComment(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.adminRemoveComment(user.id, id);
  }

  @Get('reports')
  @ApiOperation({
    summary: '举报管理列表（需管理员）',
    description: '支持 status（pending / resolved / rejected）、targetType（post / comment / message / rating）与分页，返回举报原因、举报人与被举报内容摘要；私信举报不返回私信正文（管理员不能查看私信内容）；评分举报返回评分、评价、店铺与评分用户信息。',
  })
  listReports(@Query() query: QueryReportsDto) {
    return this.postsService.adminListReports(query);
  }

  @Patch('reports/:id')
  @ApiOperation({
    summary: '处理举报（需管理员）',
    description: '将举报标记为 resolved（已处理）或 rejected（驳回），记录处理人与处理时间。',
  })
  updateReport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReportStatusDto,
  ) {
    return this.postsService.updateReportStatus(user.id, id, dto);
  }
}
