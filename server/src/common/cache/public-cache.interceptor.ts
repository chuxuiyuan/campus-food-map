import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, of, tap } from 'rxjs';

/**
 * 公开只读接口短期缓存（进程内，默认 30 秒）：
 * - 仅缓存匿名 GET：店铺列表 / 分类 / 榜单 / 投票列表等高频读接口；
 * - 任何写请求（POST/PATCH/PUT/DELETE）立即清空缓存，保证后台改完及时生效；
 * - 可用 PUBLIC_CACHE_TTL_MS=0 关闭。
 */
const DEFAULT_TTL_MS = Number(process.env.PUBLIC_CACHE_TTL_MS ?? 30000);
const CACHEABLE_PREFIXES = ['/api/shops', '/api/categories', '/api/rankings', '/api/votes'];

interface CacheEntry {
  expireAt: number;
  value: unknown;
}

@Injectable()
export class PublicCacheInterceptor implements NestInterceptor {
  private readonly store = new Map<string, CacheEntry>();

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http' || DEFAULT_TTL_MS <= 0) return next.handle();
    const req: any = context.switchToHttp().getRequest();
    const method = String(req.method || '').toUpperCase();

    if (method !== 'GET') {
      const hadEntries = this.store.size > 0;
      this.store.clear();
      return next.handle().pipe(
        tap({
          next: () => {
            if (hadEntries) this.store.clear();
          },
        }),
      );
    }

    const url = String(req.originalUrl || req.url || '');
    const path = url.split('?')[0];
    if (!CACHEABLE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
      return next.handle();
    }
    // 带登录态的请求（可能包含个人数据）不缓存
    if (req.headers?.authorization) return next.handle();

    const key = `${path}?${new URLSearchParams(req.query || {}).toString()}`;
    const hit = this.store.get(key);
    if (hit && hit.expireAt > Date.now()) {
      return of(hit.value);
    }
    return next.handle().pipe(
      tap({
        next: (value) => {
          this.store.set(key, { expireAt: Date.now() + DEFAULT_TTL_MS, value });
          if (this.store.size > 300) {
            const now = Date.now();
            for (const [k, entry] of this.store) {
              if (entry.expireAt <= now) this.store.delete(k);
            }
          }
        },
      }),
    );
  }
}
