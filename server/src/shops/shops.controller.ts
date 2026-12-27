import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { QueryShopsDto } from './dto/query-shops.dto';
import { ShopsService } from './shops.service';

@ApiTags('公开接口')
@Public()
@Controller('shops')
export class ShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({
    summary: '获取已上架店铺（仅 published 且分类 active）',
    description: '公开只读接口，强制只返回 status=published 且所属分类 status=active 的店铺；支持关键词、分类、排序与分页。',
  })
  list(@Query() query: QueryShopsDto) {
    return this.shopsService.list(query, { onlyPublished: true });
  }

  @Get(':id')
  @ApiOperation({ summary: '获取已上架店铺详情（含菜品）', description: '仅 published 且所属分类 active 的店铺可访问，否则返回 404。' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.findOnePublic(id);
  }
}
