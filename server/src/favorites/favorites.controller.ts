import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AddFavoriteDto } from './dto/add-favorite.dto';
import { SyncFavoritesDto } from './dto/sync-favorites.dto';
import { FavoritesService } from './favorites.service';

@ApiTags('我的收藏（需登录）')
@ApiBearerAuth()
@Controller('favorites')
export class FavoritesController {
  constructor(private readonly favoritesService: FavoritesService) {}

  @Get()
  @ApiOperation({
    summary: '我的云端收藏列表',
    description:
      '返回当前用户全部收藏店铺 ID 与仍已上架的店铺详情（下架店铺不展示但仍保留收藏关系）。需 Supabase JWT。',
  })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  list(@CurrentUser() user: AuthUser) {
    return this.favoritesService.listForUser(user.id);
  }

  @Put('sync')
  @HttpCode(200)
  @ApiOperation({
    summary: '同步本地收藏到云端（合并）',
    description:
      '将本地收藏 ID 中仍已上架的店铺并入云端收藏（不删除云端已有收藏），返回合并后的完整收藏列表。',
  })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  sync(@CurrentUser() user: AuthUser, @Body() dto: SyncFavoritesDto) {
    return this.favoritesService.sync(user.id, dto.shopIds);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: '收藏店铺（写入云端）',
    description: '仅可收藏已上架且分类启用的店铺；重复收藏幂等返回成功。',
  })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  add(@CurrentUser() user: AuthUser, @Body() dto: AddFavoriteDto) {
    return this.favoritesService.add(user.id, dto.shopId);
  }

  @Delete(':shopId')
  @ApiOperation({
    summary: '取消收藏（云端）',
    description: '删除当前用户对指定店铺的收藏记录；未收藏时幂等返回成功。',
  })
  @ApiUnauthorizedResponse({ description: '未登录或凭证失效（code=401）' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('shopId', ParseIntPipe) shopId: number,
  ) {
    return this.favoritesService.remove(user.id, shopId);
  }
}
