import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CategoriesService } from './categories.service';
import { Public } from '../common/decorators/public.decorator';

@ApiTags('公开接口')
@Public()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({
    summary: '获取启用的分类（按 sort 升序）',
    description: '公开只读接口，仅返回 status=active 的分类（id、name、icon、sort）。',
  })
  list() {
    return this.categoriesService.listPublic();
  }
}
