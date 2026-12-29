import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Roles } from '../common/decorators/roles.decorator';
import { metricsSnapshot } from '../common/metrics/metrics.store';

@ApiTags('性能诊断（管理员）')
@ApiBearerAuth()
@Roles('admin', 'super_admin')
@Controller('admin/diagnostics')
export class DiagnosticsController {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  @Get('metrics')
  @ApiOperation({
    summary: '接口耗时 / 返回数据量 / 状态码与慢查询统计（需管理员）',
    description:
      '进程内统计，重启清空：requests 按路由聚合 p50 / p95 / max / 平均字节数，slowest 为最近最慢请求，slowQueries 为超过 DB_SLOW_MS（默认 200ms）的 SQL；cold / warm 用于区分冷启动与持续慢。',
  })
  metrics(@Query('slowLimit') slowLimit?: string) {
    const limit = Math.min(100, Math.max(1, Number(slowLimit) || 20));
    return metricsSnapshot({ slowQueryLimit: limit });
  }

  @Get('pool')
  @ApiOperation({ summary: '数据库连接池与表规模 / 索引使用情况（需管理员）' })
  async pool() {
    const rows = await this.dataSource.query(
      `SELECT
         (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database()) AS "totalConnections",
         (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database() AND state = 'active') AS "activeConnections",
         (SELECT count(*)::int FROM pg_stat_activity WHERE datname = current_database() AND state = 'idle') AS "idleConnections",
         (SELECT setting::int FROM pg_settings WHERE name = 'max_connections') AS "maxConnections"`,
    );
    const tables = await this.dataSource.query(
      `SELECT relname AS table,
              n_live_tup AS "liveRows",
              seq_scan AS "seqScans",
              idx_scan AS "indexScans",
              pg_size_pretty(pg_total_relation_size(relid)) AS size
       FROM pg_stat_user_tables
       WHERE schemaname = 'public'
       ORDER BY seq_scan DESC, n_live_tup DESC
       LIMIT 25`,
    );
    return {
      pool: {
        configuredMax: Number(process.env.DB_POOL_MAX) || 10,
        idleTimeoutMs: Number(process.env.DB_POOL_IDLE_MS) || 30000,
        connectionTimeoutMs: 10000,
      },
      database: rows[0],
      tables,
      note: 'seqScans 明显高于 indexScans 且 liveRows 较大的表，说明存在全表扫描风险。',
    };
  }
}
