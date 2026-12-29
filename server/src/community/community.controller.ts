import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CommunityService } from './community.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { QueryShopReviewsDto } from './dto/query-shop-reviews.dto';
import { VoteShopDto } from './dto/vote-shop.dto';

@ApiTags('店铺评价与投票')
@Controller('shops')
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Public()
  @Get(':id/reviews')
  @ApiOperation({
    summary: '获取已上架店铺的评价列表（分页，游客可访问）',
    description:
      '仅 published 且分类启用的店铺可访问，否则返回 404；只返回展示中（published）的评价，按提交时间倒序，同时返回平均评分与评价总数。',
  })
  listReviews(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: QueryShopReviewsDto,
  ) {
    return this.communityService.listReviewsPublic(id, query);
  }

  @Post(':id/reviews')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '提交店铺评价（需登录）',
    description:
      '需登录后提交；仅已上架店铺可评价（否则 404）；rating 为 1–5 整数，content 1–300 字，昵称由后端读取 profiles.nickname（忽略前端 nickname / deviceId）；同一账号对同一店铺每天只能评价 1 次（重复返回 400）。',
  })
  createReview(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateReviewDto,
  ) {
    return this.communityService.createReview(id, user.id, dto);
  }

  @Post(':id/vote')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '为店铺人气投票（需登录）',
    description:
      '需登录后投票；仅已上架店铺可投票（否则 404）；同一设备每天对同一店铺只能投 1 票（重复返回 400）；返回店铺累计票数、今日票数与当前设备今日是否已投。',
  })
  vote(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: VoteShopDto,
  ) {
    return this.communityService.vote(id, user.id, dto);
  }

  @Delete(':id/vote')
  @ApiBearerAuth()
  @ApiOperation({
    summary: '取消今日投票（需登录）',
    description:
      '需登录；通过 query 参数 deviceId 指定设备；只取消当天对该店铺的投票，未投票返回 404；取消后可重新投票。',
  })
  cancelVote(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
    @Query() dto: VoteShopDto,
  ) {
    return this.communityService.cancelVote(id, user.id, dto);
  }
}
