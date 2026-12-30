import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { RequireAuth } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  RejectReasonQueryDto,
  ReviewBatchDto,
  ReviewItemActionDto,
  ReviewItemType,
  ReviewQueueQueryDto,
  SaveReviewDraftDto,
  SubmitAvgPriceSuggestionDto,
  SubmitDishSuggestionDto,
  SubmitShopEditDto,
  NextReviewItemQueryDto,
} from './dto/review-center.dto';
import { ReviewCenterService } from './review-center.service';

@ApiTags('统一审核中心')
@ApiBearerAuth()
@Controller('admin/review')
@Roles('reviewer', 'operator', 'admin', 'super_admin')
export class ReviewCenterController {
  constructor(private readonly reviewCenter: ReviewCenterService) {}

  @Get('overview')
  @ApiOperation({
    summary: '审核工作台概览（需审核员及以上）',
    description: '返回待审核、今日新增、高优先级与已超时数量，并按审核类型给出待办数量。',
  })
  overview() {
    return this.reviewCenter.overview();
  }

  @Get('queue')
  @ApiOperation({
    summary: '统一审核队列（需审核员及以上）',
    description: '聚合新店铺、推荐菜、人均建议、店铺修改、举报、评价申诉与投票举报；支持类型 / 状态 / 店铺 / 提交时间 / 提交人 / 关键词筛选与分页。',
  })
  queue(@Query() query: ReviewQueueQueryDto) {
    return this.reviewCenter.queue(query);
  }

  @Get('next')
  @ApiOperation({
    summary: '获取下一条待审核记录（需审核员及以上）',
    description: '审核完成后调用，返回同类型下一条待审核记录，用于「审核后跳到下一条」。',
  })
  next(@Query() query: NextReviewItemQueryDto) {
    return this.reviewCenter.next(query);
  }

  @Get('reject-reasons')
  @ApiOperation({ summary: '常用驳回原因（需审核员及以上）' })
  rejectReasons(@Query() query: RejectReasonQueryDto) {
    return this.reviewCenter.rejectReasons(query.type);
  }

  @Get('draft')
  @ApiOperation({ summary: '读取当前管理员审核草稿（需审核员及以上）' })
  draft(@CurrentUser() user: AuthUser, @Query('scope') scope?: string) {
    return this.reviewCenter.getDraft(user.id, scope || 'review_center');
  }

  @Put('draft')
  @ApiOperation({ summary: '保存审核草稿（需审核员及以上）' })
  saveDraft(@CurrentUser() user: AuthUser, @Body() dto: SaveReviewDraftDto) {
    return this.reviewCenter.saveDraft(user.id, dto);
  }

  @Get('shops/:id')
  @ApiOperation({
    summary: '店铺聚合审核页（需审核员及以上）',
    description: '同一页面返回店铺信息、当前人均、待审核推荐菜、人均建议（合并统计）、店铺修改、相关举报、评价申诉与历史记录。',
  })
  shopDetail(@Param('id', ParseIntPipe) id: number) {
    return this.reviewCenter.shopDetail(id);
  }

  @Patch('items/:type/:id')
  @ApiOperation({
    summary: '处理单条审核记录（需审核员及以上）',
    description: '支持通过、驳回（原因必填）、修改后通过、隐藏、删除、标记重复与合并；同一事务内更新状态、正式数据、操作日志与站内短信。',
  })
  act(
    @CurrentUser() user: AuthUser,
    @Param('type') type: ReviewItemType,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReviewItemActionDto,
  ) {
    return this.reviewCenter.act(user, type, id, dto);
  }

  @Post('batch')
  @HttpCode(200)
  @ApiOperation({
    summary: '批量处理审核记录（需审核员及以上）',
    description: '支持批量通过、批量驳回（统一原因必填）、批量隐藏与批量标记重复；人均建议不支持批量通过。',
  })
  batch(@CurrentUser() user: AuthUser, @Body() dto: ReviewBatchDto) {
    return this.reviewCenter.batch(user, dto);
  }
}

@ApiTags('统一审核中心 · 用户提交')
@Controller('shops')
export class ShopSuggestionsController {
  constructor(private readonly reviewCenter: ReviewCenterService) {}

  @Post(':id/dish-suggestions')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '提交推荐菜建议（需登录，进入统一审核中心）',
    description: '固定写入 pending，审核通过后写入店铺推荐菜；同一店铺同一名称只保留一条有效推荐菜。',
  })
  submitDish(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitDishSuggestionDto,
  ) {
    return this.reviewCenter.submitDishSuggestion(user.id, id, dto);
  }

  @Post(':id/avg-price-suggestions')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '提交人均建议（需登录，进入统一审核中心）',
    description: '固定写入 pending；正式人均仍需管理员在审核中心确认，不自动采用平均值。',
  })
  submitAvgPrice(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitAvgPriceSuggestionDto,
  ) {
    return this.reviewCenter.submitAvgPriceSuggestion(user.id, id, dto);
  }

  @Post(':id/edit-requests')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '提交店铺修改申请（需登录，进入统一审核中心）',
    description: '仅支持名称 / 位置 / 人均 / 营业时间 / 简介 / 标签，状态与分类不可修改。',
  })
  submitShopEdit(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitShopEditDto,
  ) {
    return this.reviewCenter.submitShopEditRequest(user.id, id, dto);
  }
}
