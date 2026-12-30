import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Public } from './common/decorators/public.decorator';
import { metricsSnapshot, metricsStartedAt } from './common/metrics/metrics.store';

export function buildHealthPayload() {
  return {
    status: 'ok',
    service: 'campus-food-map-server',
    version: '0.9.8',
    time: new Date().toISOString(),
    uptimeSec: Math.round((Date.now() - metricsStartedAt()) / 1000),
    startedAt: new Date(metricsStartedAt()).toISOString(),
  };
}

/**
 * 健康检查：除基础探活字段外，返回数据库往返耗时与连接池配置，
 * 用于区分「冷启动（进程刚启动 / 长时间空闲后首个请求）」与「持续慢（库往返 / 查询慢）」。
 */
export async function buildDeepHealthPayload(dataSource?: DataSource) {
  const base = buildHealthPayload();
  const poolConfig = {
    max: Number(process.env.DB_POOL_MAX) || 10,
    idleTimeoutMs: Number(process.env.DB_POOL_IDLE_MS) || 30000,
    connectionTimeoutMs: 10000,
    keepAlive: true,
  };
  if (!dataSource || !dataSource.isInitialized) {
    return { ...base, database: { status: 'unavailable', latencyMs: null }, pool: poolConfig };
  }
  const startedAt = process.hrtime.bigint();
  try {
    await dataSource.query('SELECT 1');
    const latencyMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 10) / 10;
    const snapshot = metricsSnapshot({ slowQueryLimit: 3 });
    return {
      ...base,
      database: { status: 'ok', latencyMs },
      pool: poolConfig,
      coldWindowSec: snapshot.coldWindowSec,
      totalRequests: snapshot.totalRequests,
      totalQueries: snapshot.totalQueries,
      avgQueriesPerRequest: snapshot.avgQueriesPerRequest,
      recent: { cold: snapshot.cold, warm: snapshot.warm },
    };
  } catch (error: any) {
    return {
      ...base,
      status: 'degraded',
      database: { status: 'error', latencyMs: null, message: String(error?.message || '').slice(0, 120) },
      pool: poolConfig,
    };
  }
}

@ApiTags('公开接口')
@Controller('health')
export class AppController {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: '健康检查（同时提供根路径 /health 供平台探活使用）',
    description: '返回进程运行时长、数据库往返耗时、连接池配置与最近请求耗时分布，可用于冷启动预热。',
  })
  health() {
    return buildDeepHealthPayload(this.dataSource);
  }
}
