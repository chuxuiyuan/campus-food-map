import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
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
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AddRankingItemDto } from './dto/add-ranking-item.dto';
import { CreateRankingDto, PublishRankingDto } from './dto/create-ranking.dto';
import { QueryRankingsDto } from './dto/query-rankings.dto';
import { UpdateRankingItemDto } from './dto/update-ranking-item.dto';
import { UpdateRankingItemsSortDto } from './dto/update-ranking-items-sort.dto';
import { UpdateRankingStatusDto } from './dto/update-ranking-status.dto';
import { UpdateRankingDto } from './dto/update-ranking.dto';
import { RankingsService } from './rankings.service';

@ApiTags('榜单管理')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/rankings')
export class AdminRankingsController {
  constructor(private readonly rankingsService: RankingsService) {}

  @Get()
  @ApiOperation({
    summary: '榜单列表（需 JWT）',
    description: '返回全部状态榜单，支持 status 筛选、keyword 标题/简介搜索、分页；itemCount 为榜单店铺数量（自动榜单为规则计算后的数量）。',
  })
  list(@Query() query: QueryRankingsDto) {
    return this.rankingsService.listAdmin(query);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: '创建自动榜单（需 JWT）',
    description: 'title 必填，type 默认 high_score（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜）；支持 ruleConfig（分类 categoryId、时间范围 timeRangeDays、最少评分人数 minRatingCount、榜单数量 limit、是否计入平台测评 includeAdminRating、权重与计算方式）；status 默认 draft；不接受手动指定店铺 / 排名。',
  })
  create(@Body() dto: CreateRankingDto, @CurrentUser() admin: AuthUser) {
    return this.rankingsService.create(dto, { id: admin.id, role: admin.role });
  }

  @Get(':id/preview')
  @ApiOperation({ summary: '自动榜单预览（需 JWT）', description: '按当前规则实时计算已发布店铺的排名，仅用于预览，不写入手工条目。' })
  preview(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.previewAdmin(id);
  }

  @Get(':id')
  @ApiOperation({ summary: '榜单详情（需 JWT）', description: '自动榜单返回规则与实时计算条目；历史手工榜单返回其条目。' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.findOneAdmin(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑榜单（需 JWT）', description: '修改标题、简介、封面、排序值、类型与规则配置；若状态为 published 会重新校验规则结果。' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRankingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.rankingsService.update(id, dto, { id: admin.id, role: admin.role });
  }

  @Patch(':id')
  @ApiOperation({ summary: '编辑榜单（PATCH 兼容，需 JWT）' })
  patch(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRankingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.rankingsService.update(id, dto, { id: admin.id, role: admin.role });
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: '更新榜单状态（需 JWT）',
    description: 'draft / published / offline；发布时自动榜单需至少一家符合条件的已上架店铺，否则返回 400。',
  })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRankingStatusDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.rankingsService.updateStatus(id, dto.status, { id: admin.id, role: admin.role });
  }

  @Post(':id/publish')
  @HttpCode(200)
  @ApiOperation({ summary: '发布榜单（需 JWT）', description: '按当前规则实时计算并发布；无符合条件的已上架店铺返回 400；写入操作日志。' })
  publish(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishRankingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.rankingsService.publish(id, {
      id: admin.id,
      role: admin.role,
      reason: dto?.reason || '发布榜单',
    });
  }

  @Post(':id/offline')
  @HttpCode(200)
  @ApiOperation({ summary: '下架榜单（需 JWT）', description: '将榜单下线，公开接口不可见；写入操作日志。' })
  offline(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PublishRankingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.rankingsService.offline(id, {
      id: admin.id,
      role: admin.role,
      reason: dto?.reason || '下架榜单',
    });
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除榜单（需 JWT）', description: '删除榜单并同步删除其全部 ranking_items；不存在返回 404。' })
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser) {
    return this.rankingsService.remove(id, { id: admin.id, role: admin.role });
  }

  @Post(':id/items')
  @HttpCode(200)
  @ApiOperation({
    summary: '添加榜单店铺（需 JWT）',
    description: 'shopId 必填，reason / sort 可选；店铺不存在返回 404，未通过审核返回 400，重复添加返回 400。',
  })
  addItem(@Param('id', ParseIntPipe) id: number, @Body() dto: AddRankingItemDto) {
    return this.rankingsService.addItem(id, dto);
  }

  @Patch(':id/items/sort')
  @ApiOperation({
    summary: '批量调整榜单店铺顺序（需 JWT）',
    description: '请求体三选一：items:[{id,sort}]、itemIds:[id...]、orderedIds:[id...]；后两者按数组顺序赋 sort=1..n。',
  })
  updateItemsSort(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRankingItemsSortDto,
  ) {
    return this.rankingsService.updateItemsSort(id, dto);
  }

  @Put(':id/items/:itemId')
  @ApiOperation({ summary: '修改榜单条目（需 JWT）', description: '可修改推荐理由 reason 与排序值 sort；条目不属于该榜单返回 404。' })
  updateItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: UpdateRankingItemDto,
  ) {
    return this.rankingsService.updateItem(id, itemId, dto);
  }

  @Delete(':id/items/:itemId')
  @ApiOperation({ summary: '移除榜单店铺（需 JWT）', description: '删除指定榜单条目；条目不存在返回 404。' })
  removeItem(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
  ) {
    return this.rankingsService.removeItem(id, itemId);
  }
}
