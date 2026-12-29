import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { recordRequest } from './metrics.store';

/** 慢接口阈值（毫秒），超过时打印一条 warn 日志便于排查 */
const SLOW_REQUEST_MS = Number(process.env.SLOW_REQUEST_MS || 800);

function normalizeRoute(originalUrl: string) {
  const path = String(originalUrl || '').split('?')[0];
  return path
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
}

function payloadBytes(payload: unknown, contentLength?: string) {
  const headerBytes = Number(contentLength);
  if (Number.isFinite(headerBytes) && headerBytes > 0) return headerBytes;
  if (payload === undefined || payload === null) return 0;
  if (typeof payload === 'string') return Buffer.byteLength(payload);
  if (Buffer.isBuffer(payload)) return payload.length;
  try {
    return Buffer.byteLength(JSON.stringify(payload));
  } catch {
    return 0;
  }
}

/**
 * 记录每个接口的耗时、返回数据量与状态码（进程内环形缓冲，见 /api/admin/diagnostics/metrics）。
 * 公开探活路径不记录，避免污染统计。
 */
@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req: any = context.switchToHttp().getRequest();
    const res: any = context.switchToHttp().getResponse();
    const startedAt = process.hrtime.bigint();
    const route = normalizeRoute(req.originalUrl || req.url || '');

    return next.handle().pipe(
      tap({
        next: (payload) => {
          const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
          const status = Number(res.statusCode || 200);
          const bytes = payloadBytes(payload, res.getHeader?.('content-length'));
          recordRequest({
            method: req.method,
            route,
            status,
            durationMs: Math.round(durationMs * 10) / 10,
            bytes,
          });
          if (durationMs >= SLOW_REQUEST_MS && route !== '/health' && route !== '/api/health') {
            this.logger.warn(
              `慢接口 ${req.method} ${route} ${status} ${Math.round(durationMs)}ms ${bytes}B`,
            );
          }
        },
      }),
    );
  }
}
