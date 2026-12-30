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
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  CreateBoardDto,
  DeleteBoardDto,
  ReorderBoardsDto,
  UpdateBoardDto,
} from './dto/board.dto';
import { PostBoardsService } from './post-boards.service';

@ApiTags('帖子板块')
@Public()
@Controller('post-boards')
export class PostBoardsController {
  constructor(private readonly boardsService: PostBoardsService) {}

  @Get()
  @ApiOperation({
    summary: '启用中的帖子板块（游客可访问）',
    description: '仅返回 status=active 的板块，按 sort_order 倒序；附各板块已发布帖子数，可用于社区筛选与发帖选择。',
  })
  list() {
    return this.boardsService.listActive();
  }
}

@ApiTags('帖子板块管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/post-boards')
export class AdminPostBoardsController {
  constructor(private readonly boardsService: PostBoardsService) {}

  @Get()
  @ApiOperation({ summary: '板块列表（含停用板块与关联帖子数，需管理员）' })
  list(@Query('status') status?: string, @Query('keyword') keyword?: string) {
    return this.boardsService.adminList({ status, keyword });
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: '新增板块（需管理员）' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBoardDto) {
    return this.boardsService.create(user.id, dto);
  }

  @Patch('reorder')
  @ApiOperation({ summary: '调整板块顺序（需管理员，按 ids 顺序重排）' })
  reorder(@CurrentUser() user: AuthUser, @Body() dto: ReorderBoardsDto) {
    return this.boardsService.reorder(user.id, dto);
  }

  @Get(':id/delete-impact')
  @ApiOperation({ summary: '删除板块前的影响范围（需管理员）' })
  deleteImpact(@Param('id', ParseIntPipe) id: number) {
    return this.boardsService.deleteImpact(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: '编辑板块名称 / 简介 / 图标 / 排序 / 状态（需管理员）',
    description: '改名、启停、排序等变更写入管理员操作记录；历史帖子保留发帖时的板块名称快照。',
  })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBoardDto,
  ) {
    return this.boardsService.update(user.id, id, dto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: '删除空板块（需管理员，必填原因并二次确认）',
    description: '板块下存在任意帖子时禁止删除，返回 400，只能停用。',
  })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeleteBoardDto,
  ) {
    return this.boardsService.remove(user.id, id, dto);
  }
}
