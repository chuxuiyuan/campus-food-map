import { Logger } from '@nestjs/common';
import { Logger as TypeOrmLogger, QueryRunner } from 'typeorm';
import { recordSlowQuery, countQuery } from './metrics.store';

/**
 * TypeORM 慢查询记录器：只把超过 maxQueryExecutionTime 的 SQL 写入内存环形缓冲，
 * 并通过 Nest Logger 打印，便于 /api/admin/diagnostics/metrics 读取。
 * 不打印参数值，避免泄露用户隐私数据。
 */
export class SlowQueryLogger implements TypeOrmLogger {
  private readonly logger = new Logger('SlowSQL');

  logQuerySlow(time: number, query: string, _parameters?: any[], _queryRunner?: QueryRunner) {
    recordSlowQuery(query, time);
    if (time >= 500) {
      this.logger.warn(`慢查询 ${Math.round(time)}ms ${query.replace(/\s+/g, ' ').slice(0, 200)}`);
    }
  }

  logQuery(_query: string, _parameters?: any[], _queryRunner?: QueryRunner) {
    // 仅累计查询次数（用于计算平均每请求查询数，定位 N+1），不记录 SQL 文本
    countQuery();
  }

  logQueryError(error: string | Error, query: string, _parameters?: any[], _queryRunner?: QueryRunner) {
    const message = typeof error === 'string' ? error : error.message;
    this.logger.error(`SQL 错误：${message}｜${query.replace(/\s+/g, ' ').slice(0, 200)}`);
  }

  log(_message: any, _queryRunner?: QueryRunner) {}

  logSchemaBuild(_message: string, _queryRunner?: QueryRunner) {}

  logMigration(_message: string, _queryRunner?: QueryRunner) {}
}
