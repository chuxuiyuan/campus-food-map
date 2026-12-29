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
import { Roles } from '../common/decorators/roles.decorator';
import {
  DeletePollDto,
  PollActionReasonDto,
  PollDeleteImpactQueryDto,
  QueryPollReportsDto,
  UpdatePollReportDto,
} from './dto/poll-reports.dto';
import { PollsService } from './polls.service';

@ApiTags('投票举报管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin')
export class AdminPollsController {
  constructor(private readonly pollsService: PollsService) {}

  @Get('poll-reports')
  @ApiOperation({
    summary: '投票举报列表（需管理员）',
    description:
      '支持 status（pending / accepted / resolved / rejected）、targetType（poll / option / post / comment）、pollId 与 keyword 筛选；返回投票、选项、所属帖子、举报人、举报状态与处理结果。',
  })
  listPollReports(@Query() query: QueryPollReportsDto) {
    return this.pollsService.adminListPollReports(query);
  }

  @Patch('poll-reports/:id')
  @ApiOperation({
    summary: '受理 / 驳回投票举报（需管理员）',
    description: 'body：{ status: accepted | rejected, reason? }；驳回必须填写原因；同一事务更新工单并发送站内短信。',
  })
  updatePollReport(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePollReportDto,
  ) {
    return this.pollsService.updatePollReportStatus(user.id, id, dto);
  }

  @Post('polls/:id/hide')
  @HttpCode(200)
  @ApiOperation({ summary: '隐藏投票（需管理员，必填原因，关联待处理举报一并处理并通知）' })
  hidePoll(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PollActionReasonDto,
  ) {
    return this.pollsService.hidePoll(user.id, id, dto.reason);
  }

  @Post('polls/:id/restore')
  @HttpCode(200)
  @ApiOperation({ summary: '恢复投票展示（需管理员，记录操作日志）' })
  restorePoll(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PollActionReasonDto,
  ) {
    return this.pollsService.restorePoll(user.id, id, dto.reason);
  }

  @Delete('polls/:id')
  @ApiOperation({
    summary: '删除投票（需管理员，必填原因并二次确认）',
    description: '事务内处理投票选项、投票记录与举报记录，不删除所属帖子；关联待处理举报一并处理并发送站内短信。',
  })
  deletePoll(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeletePollDto,
  ) {
    return this.pollsService.deletePoll(user.id, id, dto.reason, dto.confirm);
  }

  @Delete('polls/:pollId/options/:optionId')
  @ApiOperation({
    summary: '删除单个投票选项（需管理员，必填原因并二次确认）',
    description: '同步删除该选项对应的投票记录，不删除投票本身与其他选项。',
  })
  deletePollOption(
    @CurrentUser() user: AuthUser,
    @Param('pollId', ParseIntPipe) pollId: number,
    @Param('optionId', ParseIntPipe) optionId: number,
    @Body() dto: DeletePollDto,
  ) {
    return this.pollsService.deletePollOption(user.id, pollId, optionId, dto.reason, dto.confirm);
  }

  @Delete('polls/:pollId/post')
  @ApiOperation({
    summary: '删除投票所属帖子（需管理员，必填原因并二次确认）',
    description: '下架所属帖子并隐藏关联投票，不物理删除帖子、评论与投票历史数据。',
  })
  deletePollPost(
    @CurrentUser() user: AuthUser,
    @Param('pollId', ParseIntPipe) pollId: number,
    @Body() dto: DeletePollDto,
  ) {
    return this.pollsService.deletePollPost(user.id, pollId, dto.reason, dto.confirm);
  }

  @Get('polls/delete-impact')
  @ApiOperation({ summary: '删除投票 / 选项 / 所属帖子前的影响范围（需管理员）' })
  deleteImpact(@Query() query: PollDeleteImpactQueryDto) {
    return this.pollsService.getDeleteImpact(query);
  }
}
