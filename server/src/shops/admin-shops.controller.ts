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
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AdminQueryShopsDto } from './dto/admin-query-shops.dto';
import { CreateShopDto } from './dto/create-shop.dto';
import { ApproveShopDto } from './dto/approve-shop.dto';
import { RejectShopDto } from './dto/reject-shop.dto';
import { UpdateShopDto } from './dto/update-shop.dto';
import { UpdateShopStatusDto } from './dto/update-shop-status.dto';
import { ShopsService } from './shops.service';

@ApiTags('店铺管理')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/shops')
export class AdminShopsController {
  constructor(private readonly shopsService: ShopsService) {}

  @Get()
  @ApiOperation({
    summary: '店铺列表（需 JWT）',
    description:
      '返回全部状态店铺，支持 keyword、categoryId、status、source 筛选、排序与分页；status=pending 时用户端提交的店铺优先展示。',
  })
  list(@Query() query: AdminQueryShopsDto) {
    return this.shopsService.list(query, {
      onlyPublished: false,
      status: query.status,
      source: query.source,
    });
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '新增店铺（需 JWT）', description: '新增店铺默认且固定为 pending（待审核），不会直接公开；分类不存在返回 400。' })
  create(@Body() dto: CreateShopDto) {
    return this.shopsService.create(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: '店铺详情（需 JWT）', description: '管理端可查看任意状态店铺及其菜品；不存在返回 404。' })
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.findOneAdmin(id);
  }

  @Put(':id')
  @ApiOperation({
    summary: '编辑店铺（需 JWT）',
    description:
      '部分更新店铺字段；传入 dishes 时整体替换菜品。已通过（published）或已驳回（rejected）的店铺编辑后自动重新进入 pending，等待再次审核。',
  })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateShopDto) {
    return this.shopsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除店铺（需 JWT）', description: '删除店铺并级联删除其菜品；不存在返回 404。管理后台会先二次确认。' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.remove(id);
  }

  @Patch(':id/approve')
  @ApiOperation({
    summary: '审核通过店铺（需 JWT）',
    description: 'pending / rejected → published，记录 reviewed_at 与 reviewed_by，之后公开接口可见；可选 reviewNote 通过说明；用户提交的店铺会收到站内短信。',
  })
  approve(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApproveShopDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.shopsService.approve(id, admin, dto?.reviewNote || '');
  }

  @Patch(':id/reject')
  @ApiOperation({
    summary: '审核驳回店铺（需 JWT）',
    description: 'reviewNote 必填（驳回原因）；pending / rejected → rejected，记录驳回原因、reviewed_at 与 reviewed_by。',
  })
  reject(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RejectShopDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.shopsService.reject(id, admin, dto.reviewNote);
  }

  @Patch(':id/offline')
  @ApiOperation({
    summary: '下架店铺（需 JWT）',
    description: '状态变为 offline，立即从公开接口隐藏；管理端仍可查看，可重新提交审核。',
  })
  offline(@Param('id', ParseIntPipe) id: number, @CurrentUser() admin: AuthUser) {
    return this.shopsService.offline(id, admin);
  }

  @Patch(':id/resubmit')
  @ApiOperation({
    summary: '重新提交审核（需 JWT）',
    description: 'rejected / offline → pending，清空驳回信息，等待管理员再次审核。',
  })
  resubmit(@Param('id', ParseIntPipe) id: number) {
    return this.shopsService.resubmit(id);
  }

  @Patch(':id/status')
  @ApiOperation({
    summary: '店铺状态兼容接口（需 JWT）',
    description:
      '兼容旧版：published 等同审核通过、offline 等同下架、pending 等同重新提交审核；驳回请使用 /reject 接口。',
  })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateShopStatusDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.shopsService.updateStatus(id, dto.status, admin);
  }
}
