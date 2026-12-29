import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { RealtimeService } from './realtime.service';

/** 通知与实时连接基础设施：独立模块避免社区 / 评分 / 用户管理模块之间的循环依赖 */
@Module({
  providers: [NotificationsService, RealtimeService],
  exports: [NotificationsService, RealtimeService],
})
export class NotificationsModule {}
