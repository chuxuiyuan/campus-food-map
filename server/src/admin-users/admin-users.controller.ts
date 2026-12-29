import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { AdminUsersService } from './admin-users.service';
import {
  AdminUsersQueryDto,
  BatchDeleteUsersDto,
  DeleteUserDto,
  TestAccountDto,
  UserMuteDto,
  UserRatingPermissionDto,
  UserReasonDto,
  UserRelationListQueryDto,
} from './dto/admin-users.dto';

@ApiTags('后台用户管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly adminUsersService: AdminUsersService) {}

  @Get()
  @ApiOperation({
    summary: '用户列表（需管理员）',
    description: '支持按昵称或用户 ID 搜索、按注册时间与账号状态筛选；不返回手机号、邮箱、密码或登录凭证。',
  })
  list(@Query() query: AdminUsersQueryDto) {
    return this.adminUsersService.list(query);
  }

  @Get('deletion-logs')
  @ApiOperation({ summary: '测试账号删除记录（需管理员，仅返回审计信息，不返回备份快照）' })
  deletionLogs(@Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.listDeletionLogs(query);
  }

  @Post('batch-delete')
  @ApiOperation({
    summary: '批量删除测试账号（需管理员，仅限明确标记且无正式内容的测试账号，删除前自动备份）',
  })
  batchDelete(@Body() dto: BatchDeleteUsersDto, @CurrentUser() admin: AuthUser) {
    return this.adminUsersService.batchDeleteTestAccounts(admin.id, admin.role, dto);
  }

  @Get(':id/delete-impact')
  @ApiOperation({
    summary: '测试账号物理删除影响范围（需管理员，返回账号资料与各类数据数量，不含手机号 / 邮箱）',
  })
  deleteImpact(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsersService.getDeleteImpact(id);
  }

  @Patch(':id/test-account')
  @ApiOperation({ summary: '标记 / 取消标记测试账号（需管理员，仅明确标记的测试账号允许物理删除）' })
  markTestAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TestAccountDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.markTestAccount(id, dto.isTestAccount, dto.reason, admin.id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: '删除测试账号（需管理员，仅限明确标记且无正式内容的测试账号，必须填写原因并二次确认）',
  })
  deleteTestAccount(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeleteUserDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.deleteTestAccount(admin.id, admin.role, id, dto);
  }

  @Get(':id')
  @ApiOperation({ summary: '用户详情（需管理员，含内容统计，不含手机号 / 邮箱 / 私信）' })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsersService.detail(id);
  }

  @Get(':id/posts')
  @ApiOperation({ summary: '用户发布的帖子（需管理员）' })
  posts(@Param('id', ParseUUIDPipe) id: string, @Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.userPosts(id, query);
  }

  @Get(':id/comments')
  @ApiOperation({ summary: '用户评论（需管理员）' })
  comments(@Param('id', ParseUUIDPipe) id: string, @Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.userComments(id, query);
  }

  @Get(':id/ratings')
  @ApiOperation({ summary: '用户评分记录（需管理员）' })
  ratings(@Param('id', ParseUUIDPipe) id: string, @Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.userRatings(id, query);
  }

  @Get(':id/reports')
  @ApiOperation({ summary: '用户举报记录（需管理员，不返回私信内容）' })
  reports(@Param('id', ParseUUIDPipe) id: string, @Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.userReports(id, query);
  }

  @Get(':id/audit')
  @ApiOperation({ summary: '用户违规记录与操作日志（需管理员）' })
  audit(@Param('id', ParseUUIDPipe) id: string, @Query() query: UserRelationListQueryDto) {
    return this.adminUsersService.userAudit(id, query);
  }

  @Patch(':id/rating-permission')
  @ApiOperation({
    summary: '禁止 / 恢复用户评分权限（需管理员，必须填写原因）',
    description: 'body：ratingAllowed / canRate（布尔）与 reason（必填）；同步 profiles.can_rate 与 user_admin_status.rating_allowed。',
  })
  setRatingPermission(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserRatingPermissionDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.setRatingPermission(id, dto, admin.id);
  }

  @Patch(':id/mute')
  @ApiOperation({
    summary: '禁言用户（需管理员，必须填写原因）',
    description: 'body：reason（必填），可选 mutedUntil / expiresAt 或 durationHours / durationDays；未填写时长则需手动解除禁言。',
  })
  mute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserMuteDto,
    @Query('reason') queryReason: string | undefined,
    @CurrentUser() admin: AuthUser,
  ) {
    if (!dto.reason && queryReason) dto.reason = queryReason;
    return this.adminUsersService.mute(id, dto, admin.id);
  }

  @Patch(':id/unmute')
  @ApiOperation({ summary: '解除禁言（需管理员，必须填写原因）' })
  unmute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserReasonDto,
    @Query('reason') queryReason: string | undefined,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.unmute(id, dto.reason || queryReason, admin.id);
  }

  @Patch(':id/ban')
  @ApiOperation({ summary: '封禁用户（需管理员，必须填写原因；被封禁用户无法登录与写入）' })
  ban(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserReasonDto,
    @Query('reason') queryReason: string | undefined,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.ban(id, dto.reason || queryReason, admin.id);
  }

  @Patch(':id/unban')
  @ApiOperation({ summary: '解除封禁（需管理员，必须填写原因）' })
  unban(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UserReasonDto,
    @Query('reason') queryReason: string | undefined,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.adminUsersService.unban(id, dto.reason || queryReason, admin.id);
  }
}
