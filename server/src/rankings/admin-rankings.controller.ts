import { Roles } from '../common/decorators/roles.decorator';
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
import { CreateRankingDto } from './dto/create-ranking.dto';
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
    description: '返回全部状态榜单，支持 status 筛选、keyword 标题/简介搜索、分页；itemCount 为榜单店铺数量。',
  })
  list(@Query() query: QueryRankingsDto) {
    return this.rankingsService.listAdmin(query);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: '新建榜单（需 JWT）',
    description: 'title 必填，description / coverImage 可选，sort 默认 0，status 默认 draft；发布需先添加已通过审核的店铺。',
  })
  create(@Body() dto: CreateRankingDto) {
    return this.rankingsService.create(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: '榜单详情（需 JWT）', description: '返回榜单信息与全部店铺条目（含店铺状态），条目按 sort 升序。' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.findOneAdmin(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑榜单（需 JWT）', description: '修改标题、简介、封面与排序值；若将状态改为 published 会执行发布校验。' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRankingDto) {
    return this.rankingsService.update(id, dto);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: '更新榜单状态（需 JWT）',
    description: 'draft / published / offline；发布时校验标题非空、至少一个店铺且所有店铺均为 published，否则返回 400。',
  })
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRankingStatusDto) {
    return this.rankingsService.updateStatus(id, dto.status);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除榜单（需 JWT）', description: '删除榜单并同步删除其全部 ranking_items；不存在返回 404。' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.remove(id);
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
