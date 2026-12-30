import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AccountsModule } from './accounts/accounts.module';
import { AdminUsersModule } from './admin-users/admin-users.module';
import { AuthModule } from './auth/auth.module';
import { CategoriesModule } from './categories/categories.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { DataModule } from './data/data.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { RankingsModule } from './rankings/rankings.module';
import { AuditModule } from './audit/audit.module';
import { RatingsModule } from './ratings/ratings.module';
import { ReviewCenterModule } from './review-center/review-center.module';
import { CommunityModule } from './community/community.module';
import { CommunityPostsModule } from './community/community-posts.module';
import { FavoritesModule } from './favorites/favorites.module';
import { ProfilesModule } from './profiles/profiles.module';
import { dataSourceOptions } from './database/data-source';
import { ShopsModule } from './shops/shops.module';
import { SocialModule } from './social/social.module';
import { UploadModule } from './upload/upload.module';
import { DiagnosticsModule } from './diagnostics/diagnostics.module';
import { MetricsInterceptor } from './common/metrics/metrics.interceptor';
import { PublicCacheInterceptor } from './common/cache/public-cache.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot(dataSourceOptions),
    ThrottlerModule.forRoot([
      { ttl: 60000, limit: Number(process.env.THROTTLE_LIMIT || 120) },
    ]),
    AccountsModule,
    AuthModule,
    ProfilesModule,
    FavoritesModule,
    CategoriesModule,
    ShopsModule,
    UploadModule,
    DataModule,
    DashboardModule,
    AuditModule,
    RankingsModule,
    RatingsModule,
    ReviewCenterModule,
    AdminUsersModule,
    CommunityModule,
    CommunityPostsModule,
    SocialModule,
    DiagnosticsModule,
  ],
  controllers: [AppController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    // 顺序：耗时采集（最外层）→ 公开接口短缓存 → 统一响应包装
    { provide: APP_INTERCEPTOR, useClass: MetricsInterceptor },
    { provide: APP_INTERCEPTOR, useClass: PublicCacheInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
