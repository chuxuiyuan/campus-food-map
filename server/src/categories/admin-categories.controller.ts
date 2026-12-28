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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Roles } from '../common/decorators/roles.decorator';

@ApiTags('分类管理')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/categories')
export class AdminCategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: '分类列表（需 JWT）', description: '返回全部分类（含停用）及每个分类下的店铺数量。' })
  list() {
    return this.categoriesService.listAdmin();
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '新增分类（需 JWT）', description: '分类名称唯一，重复时返回 409；默认启用、排序 0。' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: '编辑分类（需 JWT）', description: '可修改名称、图标、排序与状态（active / inactive）；分类不存在返回 404。' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateCategoryDto) {
    return this.categoriesService.update(id, dto);
  }

  @Delete(':id')
  @Roles('super_admin')
  @ApiOperation({ summary: '删除分类（仅 super_admin）', description: '分类下仍有店铺时返回 409；非 super_admin 角色返回 403。' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.categoriesService.remove(id);
  }
}
