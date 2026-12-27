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
import { AdminQueryShopsDto } from './dto/admin-query-shops.dto';
import { CreateShopDto } from './dto/create-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { UpdateShopStatusDto } from './dto/update-shop-status.dto';
import { ShopsService } from './shops.service';

@ApiTags('店铺管理')
@ApiBearerAuth()
@Controller('admin/shops')
export class AdminShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({ summary: '店铺列表（需 JWT）', description: '返回全部状态店铺，支持 keyword、categoryId、status、排序与分页。' })
  list(@Query() query: AdminQueryShopsDto) {
    return this.shopsService.list(query, {
      onlyPublished: false,
      status: query.status,
    });
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '新增店铺（需 JWT）', description: '未传 status 时默认 pending（待审核）；分类不存在返回 400。' })
  create(@Body() dto: CreateShopDto) {
    return this.shopsService.create(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: '店铺详情（需 JWT）', description: '管理端可查看任意状态店铺及其菜品；不存在返回 404。' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.findOneAdmin(id);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑店铺（需 JWT）', description: '部分更新店铺字段；传入 dishes 时整体替换菜品。' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateShopDto) {
    return this.shopsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除店铺（需 JWT）', description: '删除店铺并级联删除其菜品；不存在返回 404。管理后台会先二次确认。' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.remove(id);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '店铺上下架（需 JWT）', description: 'published 上架、offline 下架、pending 待审核；仅上架且分类启用时用户端可见。' })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateShopStatusDto,
  ) {
    return this.shopsService.updateStatus(id, dto.status);
  }
}
