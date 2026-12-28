import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AdminQueryPostsDto,
  QueryCommentsDto,
  QueryReportsDto,
  UpdateReportStatusDto,
} from './dto/query-community.dto';
import { PostsService } from './posts.service';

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

  @Delete('posts/:id')
  @ApiOperation({
    summary: '删除 / 下架违规帖子（需管理员）',
    description: '将帖子状态置为 hidden，同时下架关联投票并处理相关待处理举报；公开接口不再返回该帖子。',
  })
  removePost(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.postsService.adminRemovePost(user.id, id);
  }

  @Patch('posts/:id/restore')
  @ApiOperation({ summary: '恢复已下架帖子（需管理员）' })
  restorePost(@Param('id', ParseIntPipe) id: number) {
    return this.postsService.adminRestorePost(id);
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
    description: '支持 status（pending / resolved / rejected）、targetType（post / comment）与分页，返回举报原因、举报人与被举报内容摘要。',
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
