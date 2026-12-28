import { Roles } from '../common/decorators/roles.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CommunityService } from './community.service';
import { AdminQueryReviewsDto } from './dto/admin-query-reviews.dto';
import { AdminQueryVotesDto } from './dto/admin-query-votes.dto';
import { ReplyReviewDto } from './dto/reply-review.dto';
import { UpdateReviewStatusDto } from './dto/update-review-status.dto';

@ApiTags('评价与投票管理')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin')
export class AdminCommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('reviews')
  @ApiOperation({
    summary: '评价列表（需 JWT）',
    description:
      '支持 status（published / hidden）、shopId、rating、keyword（评价内容 / 昵称 / 店铺名 / 回复）筛选与分页；返回评价、所属店铺、状态与管理员回复，设备标识已脱敏。',
  })
  listReviews(@Query() query: AdminQueryReviewsDto) {
    return this.communityService.adminListReviews(query);
  }

  @Patch('reviews/:id/status')
  @ApiOperation({
    summary: '隐藏 / 恢复展示评价（需 JWT）',
    description: 'status=hidden 后公开评价列表不再展示该评价；status=published 恢复展示。评价不存在返回 404。',
  })
  updateReviewStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateReviewStatusDto,
  ) {
    return this.communityService.adminUpdateReviewStatus(id, dto.status);
  }

  @Put('reviews/:id/reply')
  @ApiOperation({
    summary: '回复评价（需 JWT）',
    description: 'reply 0–300 字，保存后记录 repliedAt；传空字符串表示清除回复并清空 repliedAt。',
  })
  replyReview(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReplyReviewDto,
  ) {
    return this.communityService.adminReplyReview(id, dto.reply);
  }

  @Delete('reviews/:id')
  @ApiOperation({ summary: '删除评价（需 JWT）', description: '删除后不可恢复，评价不存在返回 404。' })
  removeReview(@Param('id', ParseIntPipe) id: number) {
    return this.communityService.adminRemoveReview(id);
  }

  @Get('votes/stats')
  @ApiOperation({
    summary: '店铺投票统计（需 JWT）',
    description:
      '按店铺汇总累计票数与今日票数（按 totalVotes 降序），支持 keyword 按店铺名筛选；同时返回全站累计票数、今日票数与有票店铺数。',
  })
  voteStats(@Query() query: AdminQueryVotesDto) {
    return this.communityService.adminVoteStats(query);
  }
}
