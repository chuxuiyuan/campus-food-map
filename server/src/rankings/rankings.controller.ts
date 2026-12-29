import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { QueryRankingsDto } from './dto/query-rankings.dto';
import { RankingsService } from './rankings.service';

@ApiTags('公开接口')
@Public()
@Controller('rankings')
export class RankingsController {
  constructor(private readonly rankingsService: RankingsService) {}

  @Get()
  @ApiOperation({
    summary: '获取已发布榜单列表（分页）',
    description:
      '仅返回 status=published 的榜单，支持 page / pageSize 分页；默认按 sort 降序、created_at 降序，sortBy=latest 时按 created_at 降序。itemCount 为公开可见的已通过店铺数量。',
  })
  list(@Query() query: QueryRankingsDto) {
    return this.rankingsService.listPublic(query);
  }

  @Get(':id/items')
  @ApiOperation({
    summary: '获取已发布榜单条目（公开，后端计算排名）',
    description:
      '仅 status=published 的榜单可访问；自动榜单由后端按规则实时计算，只返回 status=published 且分类启用的店铺；返回 rank 名次、score 与计算指标，前端只展示后端返回的排名。',
  })
  items(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.findItemsPublic(id);
  }

  @Get(':id')
  @ApiOperation({
    summary: '获取已发布榜单详情（含店铺条目）',
    description:
      '仅 status=published 的榜单可访问，否则返回 404；自动榜单实时计算（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜），items 只包含 status=published 且分类启用的店铺，带 rank 名次与 score。',
  })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.rankingsService.findOnePublic(id);
  }
}
