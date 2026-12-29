import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditService } from '../audit/audit.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AdminRatingAppealsQueryDto,
  AdminRatingDto,
  AdminRatingsQueryDto,
  DeleteAdminRatingDto,
  HandleRatingAppealDto,
  OperationLogsQueryDto,
  ReasonDto,
  UpdateAdminRatingDto,
} from './dto/ratings.dto';
import { RatingsService } from './ratings.service';

@ApiTags('评分与平台测评管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin')
export class AdminRatingsController {
  constructor(
    private readonly ratingsService: RatingsService,
    private readonly auditService: AuditService,
  ) {}

  @Get('ratings/stats')
  @ApiOperation({ summary: '评分统计（需管理员）' })
  ratingStats() {
    return this.ratingsService.getStats();
  }

  @Get('rating-appeals')
  @ApiOperation({ summary: '评分申诉列表（需管理员）' })
  listRatingAppeals(@Query() query: AdminRatingAppealsQueryDto) {
    return this.ratingsService.adminListRatingAppeals(query);
  }

  @Patch('rating-appeals/:id')
  @ApiOperation({ summary: '处理评分申诉（需管理员，驳回必须填写原因，处理结果通过站内短信通知用户）' })
  handleRatingAppeal(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: HandleRatingAppealDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminHandleRatingAppeal(id, admin.id, admin.role, dto);
  }

  @Get('ratings')
  @ApiOperation({
    summary: '评分审核列表（需管理员）',
    description: '支持 status（active / hidden / deleted）、shopId、score 区间、keyword 与分页；返回评分、用户、店铺、处理原因与处理人。',
  })
  listRatings(@Query() query: AdminRatingsQueryDto) {
    return this.ratingsService.adminListRatings(query);
  }

  @Get('ratings/:id/audit')
  @ApiOperation({ summary: '单条评分审计记录（需管理员）' })
  ratingAudit(@Param('id', ParseIntPipe) id: number) {
    return this.ratingsService.adminRatingAudit(id);
  }

  @Get('ratings/:id')
  @ApiOperation({ summary: '评分详情（需管理员，含审计记录）' })
  ratingDetail(@Param('id', ParseIntPipe) id: number) {
    return this.ratingsService.adminGetRating(id);
  }

  @Patch('ratings/:id/hide')
  @ApiOperation({
    summary: '隐藏疑似恶意评分（需管理员，必须填写原因，写入审计表并通知用户）',
    description: '仅可将 active 评分置为 hidden；不能直接修改用户评分分值。',
  })
  hideRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminHideRating(id, admin.id, admin.role, dto.reason);
  }

  @Patch('ratings/:id/restore')
  @ApiOperation({
    summary: '恢复误处理评分（需管理员，必须填写原因，写入审计表并通知用户）',
    description: '可将 hidden / deleted 评分恢复为 active，并重新计入平均分与榜单。',
  })
  restoreRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminRestoreRating(id, admin.id, admin.role, dto.reason);
  }

  @Delete('ratings/:id')
  @ApiOperation({
    summary: '删除疑似恶意评分（需管理员，必须填写原因，二次确认由管理后台执行）',
    description: '软删除评分（status=deleted），保留审计记录，可恢复；不能直接修改用户评分分值。',
  })
  deleteRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminDeleteRating(id, admin.id, admin.role, dto.reason);
  }

  @Get('shops/:id/rating-audit')
  @ApiOperation({ summary: '店铺评分审计记录（需管理员）' })
  shopAudit(
    @Param('id', ParseIntPipe) id: number,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.ratingsService.adminShopAudit(id, Number(page) || 1, Number(pageSize) || 20);
  }

  @Get('shops/:id/admin-rating')
  @ApiOperation({ summary: '管理员查看店铺平台测评详情（含当前管理员自己的测评）' })
  adminGetPlatformRating(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminGetAdminRating(id, admin.id);
  }

  @Post('shops/:id/admin-rating')
  @HttpCode(200)
  @ApiOperation({
    summary: '管理员设置平台测评（需填写原因并写入审计表，与用户评分分开存储）',
    description: 'body：score（1–5 整数）、comment（可选）、reason（必填）；同一管理员对同一店铺仅一条平台测评。',
  })
  createPlatformRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminRatingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminCreateAdminRating(id, admin.id, admin.role, dto);
  }

  @Patch('shops/:id/admin-rating')
  @ApiOperation({
    summary: '管理员修改平台测评（需填写原因并写入审计表）',
    description: '仅修改当前管理员对店铺的平台测评，不影响普通用户评分。',
  })
  updatePlatformRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAdminRatingDto,
    @CurrentUser() admin: AuthUser,
  ) {
    return this.ratingsService.adminUpdateAdminRating(id, admin.id, admin.role, dto);
  }

  @Delete('shops/:id/admin-rating')
  @ApiOperation({
    summary: '管理员删除平台测评（需填写原因并写入审计表）',
    description: 'reason 可放在请求体或 query 参数中；仅删除当前管理员自己的平台测评。',
  })
  deletePlatformRating(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeleteAdminRatingDto,
    @Query('reason') queryReason: string | undefined,
    @CurrentUser() admin: AuthUser,
  ) {
    const reason = String(dto?.reason || queryReason || '').trim();
    if (!reason) throw new BadRequestException('必须填写操作原因');
    if (reason.length > 500) throw new BadRequestException('原因最多 500 个字符');
    return this.ratingsService.adminDeleteAdminRating(id, admin.id, admin.role, reason);
  }

  @Get('operation-logs')
  @ApiOperation({
    summary: '操作日志（需管理员）',
    description: '合并展示评分审计记录（shop_rating_audit）与管理操作日志（admin_operation_logs），支持 action / entityType / keyword 筛选与分页。',
  })
  operationLogs(@Query() query: OperationLogsQueryDto) {
    return this.auditService.listOperationLogs(query);
  }

  @Get('logs')
  @ApiOperation({ summary: '操作日志别名（需管理员）' })
  logs(@Query() query: OperationLogsQueryDto) {
    return this.auditService.listOperationLogs(query);
  }
}
