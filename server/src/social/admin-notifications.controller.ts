import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import {
  AdminNotificationsQueryDto,
  PageQueryDto,
  PublishAnnouncementDto,
} from './dto/social.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('通知与公告管理（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/notifications')
export class AdminNotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: '查看通知发送记录（需管理员；支持类型 / 用户 ID / 关键词筛选，不含敏感信息）',
  })
  list(@Query() query: AdminNotificationsQueryDto) {
    return this.notificationsService.adminListNotifications(query);
  }

  @Get('announcements')
  @ApiOperation({ summary: '查看社区公告发布记录（需管理员）' })
  announcements(@Query() query: PageQueryDto) {
    return this.notificationsService.adminListAnnouncements(query);
  }

  @Post('announcements')
  @HttpCode(200)
  @ApiOperation({
    summary: '发布社区公告（需管理员；向未关闭公告通知的用户写入站内通知）',
  })
  publish(@CurrentUser() user: AuthUser, @Body() dto: PublishAnnouncementDto) {
    return this.notificationsService.publishAnnouncement(user.id, dto);
  }
}
