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
import { Public, RequireAuth } from '../common/decorators/public.decorator';
import { CreateRatingAppealDto, RatingQueryDto, SubmitRatingDto, UpdateRatingDto } from './dto/ratings.dto';
import { RatingsService } from './ratings.service';

@ApiTags('店铺评分与平台测评')
@ApiBearerAuth()
@Controller('ratings')
export class MyRatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Get('mine')
  @ApiOperation({ summary: '我的评价列表（需登录，仅返回自己的评分与评价）' })
  mine(@CurrentUser() user: AuthUser) {
    return this.ratingsService.listMyRatings(user.id);
  }

  @Get('appeals/mine')
  @ApiOperation({ summary: '我的评价申诉列表（需登录，仅返回自己的申诉）' })
  myAppeals(@CurrentUser() user: AuthUser) {
    return this.ratingsService.listMyAppeals(user.id);
  }

  @Post(':id/appeal')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '对隐藏或删除的评价提交申诉（需登录，仅可申诉自己的评价）' })
  createAppeal(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateRatingAppealDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.createRatingAppeal(user.id, id, dto.reason);
  }
}

@ApiTags('店铺评分与平台测评')
@Public()
@Controller('shops')
export class RatingsController {
  constructor(private readonly ratingsService: RatingsService) {}

  @Get(':id/ratings')
  @ApiOperation({
    summary: '查看店铺评分与评价列表（公开，游客可访问）',
    description: '仅 published 且分类 active 的店铺可访问；只返回 status=active 的评分与评价，支持分页；返回平均分、评分人数与星级分布。',
  })
  listRatings(
    @Param('id', ParseIntPipe) id: number,
    @Query() query: RatingQueryDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.ratingsService.listPublicRatings(id, query, user?.id);
  }

  @Get(':id/rating-summary')
  @ApiOperation({
    summary: '店铺评分汇总（公开）：平均分 / 评分人数 / 星级分布 / 当前用户评分',
    description: '平均分由后端实时按 status=active 的评分计算；携带 Token 时返回当前用户评分 currentUserRating。',
  })
  summary(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthUser) {
    return this.ratingsService.getSummary(id, user?.id);
  }

  @Get(':id/admin-rating')
  @ApiOperation({
    summary: '查看店铺平台测评（公开，与普通用户评分分开存储）',
    description: '返回管理员平台测评的平均分、人数、说明与列表；无平台测评时 score 为 null。',
  })
  adminRating(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthUser) {
    return this.ratingsService.getAdminRating(id, user?.id);
  }

  @Patch(':id/ratings/me')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '修改我的评分与评价（需登录，等价于 PATCH /shops/:id/ratings）',
    description: '只能修改当前登录用户自己的评分；body 可只含 score、只含 review 或同时包含；评分被管理员隐藏或删除后不可自行修改。',
  })
  updateMine(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRatingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.updateRating(id, user.id, dto);
  }

  @Delete(':id/ratings/me')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '删除我的评分与评价（需登录，等价于 DELETE /shops/:id/ratings）',
    description: '仅可删除当前登录用户自己的评分；删除后重新计算平均分、评分人数与星级分布，页面恢复为暂无评分。',
  })
  removeMine(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.deleteOwnRating(id, user.id);
  }

  @Post(':id/ratings')
  @RequireAuth()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '提交店铺评分与评价（需登录）',
    description: 'body 仅接受 score（1–5 的整数）与 review（可选）；同一用户对同一店铺只能有一条有效评分，重复返回 409；前端不得传入 rating / ranking / author_name（白名单拒绝）。',
  })
  create(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitRatingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.createRating(id, user.id, dto);
  }

  @Patch(':id/ratings')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '修改自己的评分与评价（需登录）',
    description: '只能修改当前登录用户自己的评分；body 可含 score / review；评分被管理员隐藏或删除后不可自行修改。',
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRatingDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.updateRating(id, user.id, dto);
  }

  @Delete(':id/ratings')
  @RequireAuth()
  @ApiBearerAuth()
  @ApiOperation({
    summary: '删除自己的评分与评价（需登录）',
    description: '仅可删除当前登录用户自己的评分；删除后重新计算平均分、评分人数与星级分布。',
  })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: AuthUser,
  ) {
    return this.ratingsService.deleteOwnRating(id, user.id);
  }
}
