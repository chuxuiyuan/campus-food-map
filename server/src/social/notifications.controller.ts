import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import {
  NotificationsQueryDto,
  UpdateNotificationSettingsDto,
} from './dto/social.dto';
import { NotificationsService } from './notifications.service';
import { RealtimeService } from './realtime.service';

@ApiTags('站内通知')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly realtimeService: RealtimeService,
  ) {}

  @Get()
  @ApiOperation({ summary: '我的站内通知列表（需登录，仅返回自己的通知与未读数）' })
  list(@CurrentUser() user: AuthUser, @Query() query: NotificationsQueryDto) {
    return this.notificationsService.list(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({
    summary: '查询未读数量（需登录；返回通知未读、私信未读与合计未读）',
  })
  unreadCount(@CurrentUser() user: AuthUser) {
    return this.notificationsService.unreadCount(user.id);
  }

  @Get('stream')
  @ApiOperation({
    summary: '实时提醒连接（SSE，需登录；支持 Authorization Bearer 或 ?token= 查询参数）',
    description: '连接建立后推送 notification / message / unread 事件；断线由客户端自动重连并以服务端未读数为准。',
  })
  async stream(@CurrentUser() user: AuthUser, @Req() req: any, @Res() res: any) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const send = (event: string, data: any) => {
      try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch {
        // 连接已断开
      }
    };

    const counts = await this.notificationsService.unreadCount(user.id);
    send('connected', counts);

    const unsubscribe = this.realtimeService.subscribe(user.id, (event) => {
      send(event.event, event.data);
    });
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        // ignore
      }
    }, 15000);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.on('close', cleanup);
    req.on('end', cleanup);
  }

  @Get(':id')
  @ApiOperation({ summary: '查看自己的单条通知 / 站内短信详情（需登录，仅本人可查看）' })
  detail(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.getDetail(user.id, id);
  }

  @Patch('read-all')
  @ApiOperation({ summary: '将我的全部通知标记为已读（需登录）' })
  markAllRead(@CurrentUser() user: AuthUser) {
    return this.notificationsService.markAllRead(user.id);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: '标记自己的单条通知已读（需登录）' })
  markRead(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.notificationsService.markRead(user.id, id);
  }
}

@ApiTags('站内通知')
@ApiBearerAuth()
@Controller('notification-settings')
export class NotificationSettingsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: '获取我的通知设置（需登录；系统通知始终开启，不可关闭）',
  })
  getSettings(@CurrentUser() user: AuthUser) {
    return this.notificationsService.getSettings(user.id);
  }

  @Patch()
  @ApiOperation({
    summary: '更新我的通知设置（需登录；可关闭评论 / 点赞 / 回复 / 关注 / 认领 / 公告，系统通知不可关闭）',
  })
  updateSettings(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateNotificationSettingsDto,
  ) {
    return this.notificationsService.updateSettings(user.id, dto);
  }
}
