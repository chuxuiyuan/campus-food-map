/**
 * 进程内性能指标存储（不落库、不写日志文件，重启即清空）
 * - 请求：方法、路由、状态码、耗时、响应字节数、是否冷启动
 * - 慢查询：SQL 摘要、耗时、时间
 * 使用固定长度环形缓冲，避免内存无限增长。
 */

export interface RequestRecord {
  method: string;
  route: string;
  status: number;
  durationMs: number;
  bytes: number;
  cold: boolean;
  at: number;
}

export interface SlowQueryRecord {
  sql: string;
  durationMs: number;
  at: number;
}

const MAX_REQUESTS = 800;
const MAX_SLOW_QUERIES = 200;
const COLD_WINDOW_MS = 60_000;
const IDLE_WARMUP_MS = 10 * 60_000;

const startedAt = Date.now();
const requests: RequestRecord[] = [];
const slowQueries: SlowQueryRecord[] = [];
let firstRequestAt: number | null = null;
let lastRequestAt: number | null = null;
let totalQueries = 0;

export function metricsStartedAt() {
  return startedAt;
}

export function countQuery() {
  totalQueries += 1;
}

export function recordRequest(input: Omit<RequestRecord, 'cold' | 'at'>) {
  const now = Date.now();
  const idle = lastRequestAt === null || now - lastRequestAt > IDLE_WARMUP_MS;
  const cold = now - startedAt < COLD_WINDOW_MS || idle;
  if (firstRequestAt === null) firstRequestAt = now;
  lastRequestAt = now;
  requests.push({ ...input, cold, at: now });
  if (requests.length > MAX_REQUESTS) requests.splice(0, requests.length - MAX_REQUESTS);
}

export function recordSlowQuery(sql: string, durationMs: number) {
  slowQueries.push({
    sql: sql.replace(/\s+/g, ' ').trim().slice(0, 400),
    durationMs: Math.round(durationMs),
    at: Date.now(),
  });
  if (slowQueries.length > MAX_SLOW_QUERIES) {
    slowQueries.splice(0, slowQueries.length - MAX_SLOW_QUERIES);
  }
}

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarize(rows: RequestRecord[]) {
  const durations = rows.map((r) => r.durationMs).sort((a, b) => a - b);
  const bytes = rows.reduce((sum, r) => sum + r.bytes, 0);
  return {
    count: rows.length,
    p50: percentile(durations, 50),
    p95: percentile(durations, 95),
    max: durations.length ? durations[durations.length - 1] : 0,
    avgBytes: rows.length ? Math.round(bytes / rows.length) : 0,
  };
}

export function metricsSnapshot(options?: { slowQueryLimit?: number }) {
  const now = Date.now();
  const coldRows = requests.filter((r) => r.cold);
  const warmRows = requests.filter((r) => !r.cold);

  const byRoute = new Map<string, RequestRecord[]>();
  for (const row of requests) {
    const key = `${row.method} ${row.route}`;
    if (!byRoute.has(key)) byRoute.set(key, []);
    byRoute.get(key)!.push(row);
  }
  const routes = Array.from(byRoute.entries())
    .map(([key, rows]) => {
      const [method, route] = key.split(' ');
      return {
        method,
        route,
        ...summarize(rows),
        lastStatus: rows[rows.length - 1].status,
      };
    })
    .sort((a, b) => b.p95 - a.p95);

  const slowest = [...requests]
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, 15)
    .map(({ method, route, status, durationMs, bytes, cold, at }) => ({
      method,
      route,
      status,
      durationMs,
      bytes,
      cold,
      at: new Date(at).toISOString(),
    }));

  return {
    startedAt: new Date(startedAt).toISOString(),
    uptimeSec: Math.round((now - startedAt) / 1000),
    firstRequestAt: firstRequestAt ? new Date(firstRequestAt).toISOString() : null,
    lastRequestAt: lastRequestAt ? new Date(lastRequestAt).toISOString() : null,
    coldWindowSec: COLD_WINDOW_MS / 1000,
    idleWarmupSec: IDLE_WARMUP_MS / 1000,
    totalRequests: requests.length,
    totalQueries,
    avgQueriesPerRequest: requests.length ? Math.round((totalQueries / requests.length) * 10) / 10 : 0,
    cold: summarize(coldRows),
    warm: summarize(warmRows),
    routes,
    slowest,
    slowQueries: [...slowQueries]
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, options?.slowQueryLimit || 20)
      .map((row) => ({ ...row, at: new Date(row.at).toISOString() })),
  };
}

export function resetMetricsForTest() {
  requests.length = 0;
  slowQueries.length = 0;
}
