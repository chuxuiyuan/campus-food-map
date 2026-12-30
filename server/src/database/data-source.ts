import 'reflect-metadata';
import { join } from 'path';
import * as dotenv from 'dotenv';
import { DataSource, DataSourceOptions } from 'typeorm';
import { Category } from '../categories/entities/category.entity';
import { Favorite } from '../favorites/entities/favorite.entity';
import { Profile } from '../profiles/entities/profile.entity';
import { ShopReview } from '../shops/entities/shop-review.entity';
import { Shop } from '../shops/entities/shop.entity';
import { Dish } from '../shops/entities/dish.entity';
import { Ranking } from '../rankings/entities/ranking.entity';
import { RankingItem } from '../rankings/entities/ranking-item.entity';
import { Review } from '../community/entities/review.entity';
import { Vote } from '../community/entities/vote.entity';
import { Post } from '../community/entities/post.entity';
import { PostComment } from '../community/entities/post-comment.entity';
import { PostLike } from '../community/entities/post-like.entity';
import { Poll } from '../community/entities/poll.entity';
import { VoteOption } from '../community/entities/vote-option.entity';
import { VoteRecord } from '../community/entities/vote-record.entity';
import { Report } from '../community/entities/report.entity';
import { PollReport } from '../community/entities/poll-report.entity';
import { PostBoard } from '../community/entities/post-board.entity';
import { SlowQueryLogger } from '../common/metrics/slow-query.logger';

// 本地开发读取 server/.env；Render 等平台通过环境变量注入，不会覆盖已有变量
dotenv.config({ path: join(__dirname, '..', '..', '.env') });

export const entities = [
  Profile,
  Category,
  Shop,
  Dish,
  ShopReview,
  Ranking,
  RankingItem,
  Review,
  Vote,
  Favorite,
  Post,
  PostComment,
  PostLike,
  Poll,
  PollReport,
  PostBoard,
  VoteOption,
  VoteRecord,
  Report,
];

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', 'host.docker.internal']);


function parseBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'require', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'disable', 'no', 'off'].includes(normalized)) return false;
  return undefined;
}

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    const matched = url.match(/@([^:/?]+)/);
    return matched ? matched[1] : '';
  }
}

/**
 * pg 8.16+ 按 libpq 语义把 sslmode=require/prefer/verify-ca 当作 verify-full，
 * 会拒绝 Supabase pooler 的自签证书链；这里统一降级为 no-verify，
 * 实际证书校验策略由下方显式传入的 ssl 配置（rejectUnauthorized: false）决定。
 */
function normalizeDatabaseUrl(url: string, useSsl: boolean): string {
  if (!useSsl) return url;
  try {
    const parsed = new URL(url);
    const mode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    if (['require', 'prefer', 'verify-ca'].includes(mode)) {
      parsed.searchParams.set('sslmode', 'no-verify');
      return parsed.toString();
    }
    return url;
  } catch {
    return url;
  }
}

/**
 * 数据库连接配置：
 * - 优先使用 DATABASE_URL（Render + Supabase 等托管 PostgreSQL）；
 * - 未配置 DATABASE_URL 时回退到本地 DB_HOST / DB_PORT / ...；
 * - 远程地址默认开启 SSL（Supabase 要求），可用 DB_SSL=false 显式关闭；
 *   本地地址默认关闭 SSL，可用 DB_SSL=true 强制开启。
 */
function buildDataSourceOptions(): DataSourceOptions {
  const databaseUrl = (process.env.DATABASE_URL || '').trim();
  const sslFlag = parseBoolean(process.env.DB_SSL);
  const poolMax = Number(process.env.DB_POOL_MAX) || 10;
  const idleTimeout = Number(process.env.DB_POOL_IDLE_MS) || 30000;
  const slowQueryMs = Number(process.env.DB_SLOW_MS) || 200;

  const shared = {
    type: 'postgres' as const,
    entities,
    migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
    synchronize: false,
    logging: false,
    // 只记录超过阈值的 SQL（不记录全部查询与参数），供性能诊断读取
    maxQueryExecutionTime: slowQueryMs,
    logger: new SlowQueryLogger(),
    extra: {
      max: poolMax,
      min: Math.min(2, poolMax),
      idleTimeoutMillis: idleTimeout,
      connectionTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 5000,
    },
  };

  if (databaseUrl) {
    const host = hostFromUrl(databaseUrl).toLowerCase();
    const useSsl = sslFlag !== undefined ? sslFlag : !LOCAL_HOSTS.has(host);
    return {
      ...shared,
      url: normalizeDatabaseUrl(databaseUrl, useSsl),
      ssl: useSsl ? { rejectUnauthorized: false } : false,
    };
  }

  const host = (process.env.DB_HOST || 'localhost').trim();
  const password = process.env.DB_PASSWORD ?? '';
  if (!password) {
    throw new Error(
      '缺少数据库连接密码：请设置 DB_PASSWORD（本地开发参考 server/.env.example，部署环境优先使用 DATABASE_URL 或平台环境变量注入）',
    );
  }
  const useSsl = sslFlag !== undefined ? sslFlag : !LOCAL_HOSTS.has(host.toLowerCase());
  return {
    ...shared,
    host,
    port: Number(process.env.DB_PORT || 5432),
    username: process.env.DB_USER || 'postgres',
    password,
    database: process.env.DB_NAME || 'campus_food',
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  };
}

export const dataSourceOptions: DataSourceOptions = buildDataSourceOptions();

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;
