import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { CreatePollDto } from './dto/create-poll.dto';
import { CreatePollReportDto } from './dto/poll-reports.dto';
import { QueryPollsDto } from './dto/query-community.dto';
import { PollsService } from './polls.service';

@ApiTags('社区投票')
@Controller('votes')
export class PollsController {
  constructor(private readonly pollsService: PollsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: '投票列表（游客可访问，仅返回正常状态与结果）' })
  list(@Query() query: QueryPollsDto, @CurrentUser() user?: AuthUser) {
    return this.pollsService.listPublic(query, user);
  }

  @Get('reports/mine')
  @ApiBearerAuth()
  @ApiOperation({ summary: '我的投票举报记录（仅返回当前登录用户自己的举报）' })
  myReports(@CurrentUser() user: AuthUser, @Query('pollId') pollId?: string) {
    const parsed = pollId && /^\d+$/.test(String(pollId)) ? Number(pollId) : undefined;
    return this.pollsService.listMyReports(user.id, parsed);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: '投票详情与结果（游客可访问）' })
  detail(@Param('id', ParseIntPipe) id: number, @CurrentUser() user?: AuthUser) {
    return this.pollsService.findOnePublic(id, user);
  }

  @Post()
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: '创建投票（需登录，可关联自己的帖子）' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePollDto) {
    return this.pollsService.create(user, dto);
  }

  @Post('reports')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '举报投票 / 投票选项 / 所属帖子 / 投票评论（需登录，同一对象仅允许一条有效举报）',
  })
  createReport(@CurrentUser() user: AuthUser, @Body() dto: CreatePollReportDto) {
    return this.pollsService.createReport(user, dto);
  }

  @Post(':id/options/:optionId')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({
    summary: '为投票选项投票（需登录，同一用户同一投票只能投一次）',
  })
  vote(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Param('optionId', ParseIntPipe) optionId: number,
  ) {
    return this.pollsService.vote(user, id, optionId);
  }
}
