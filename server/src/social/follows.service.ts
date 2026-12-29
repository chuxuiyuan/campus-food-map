import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AdminFollowsQueryDto, PageQueryDto } from './dto/social.dto';
import { NotificationsService } from './notifications.service';

@Injectable()
export class FollowsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** 公开个人主页信息（不暴露邮箱） */
  async getPublicProfile(targetId: string, viewerId?: string | null) {
    const rows = await this.dataSource.query(
      `SELECT id, COALESCE(NULLIF(btrim(nickname), ''), '未设置昵称') AS nickname,
              COALESCE(avatar_url, '') AS "avatarUrl", created_at AS "createdAt"
       FROM profiles WHERE id = $1 LIMIT 1`,
      [targetId],
    );
    if (!rows.length) throw new NotFoundException('用户不存在');
    const row = rows[0];
    const counts = await this.getCounts(targetId);
    const isFollowing = viewerId && viewerId !== targetId
      ? await this.isFollowing(viewerId, targetId)
      : false;
    return {
      id: row.id,
      nickname: row.nickname,
      avatarUrl: row.avatarUrl,
      followersCount: counts.followersCount,
      followingCount: counts.followingCount,
      postCount: counts.postCount,
      isFollowing,
      isSelf: Boolean(viewerId && viewerId === targetId),
      createdAt: row.createdAt,
    };
  }

  async follow(userId: string, targetId: string) {
    if (userId === targetId) throw new BadRequestException('不能关注自己');
    await this.assertProfile(targetId);
    const inserted = await this.dataSource.query(
      `INSERT INTO user_follows (follower_id, following_id, created_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (follower_id, following_id) DO NOTHING
       RETURNING id`,
      [userId, targetId],
    );
    if (inserted.length > 0) {
      const rows = await this.dataSource.query(
        `SELECT COALESCE(NULLIF(btrim(nickname), ''), '未设置昵称') AS nickname
         FROM profiles WHERE id = $1 LIMIT 1`,
        [userId],
      );
      const nickname = rows[0]?.nickname || '未设置昵称';
      await this.notificationsService.create({
        userId: targetId,
        type: 'follow',
        title: '有新的关注者',
        content: `${nickname} 关注了你`,
        relatedType: 'user',
        relatedUuid: userId,
        extra: { userId },
        eventKey: `follow:${userId}:${targetId}`,
      });
    }
    const counts = await this.getCounts(targetId);
    return {
      userId: targetId,
      following: true,
      followersCount: counts.followersCount,
      followingCount: counts.followingCount,
    };
  }

  async unfollow(userId: string, targetId: string) {
    await this.assertProfile(targetId);
    await this.dataSource.query(
      `DELETE FROM user_follows WHERE follower_id = $1 AND following_id = $2`,
      [userId, targetId],
    );
    const counts = await this.getCounts(targetId);
    return {
      userId: targetId,
      following: false,
      followersCount: counts.followersCount,
      followingCount: counts.followingCount,
    };
  }

  /** 公开：某用户的关注列表 */
  async listFollowing(targetId: string, query: PageQueryDto, viewerId?: string | null) {
    await this.assertProfile(targetId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const viewer = viewerId || null;
    const rows = await this.dataSource.query(
      `SELECT p.id, COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS nickname,
              COALESCE(p.avatar_url, '') AS "avatarUrl", uf.created_at AS "followedAt",
              CASE WHEN $2::uuid IS NULL OR $2::uuid = p.id THEN FALSE ELSE EXISTS (
                SELECT 1 FROM user_follows vf
                WHERE vf.follower_id = $2::uuid AND vf.following_id = p.id
              ) END AS "isFollowing"
       FROM user_follows uf
       JOIN profiles p ON p.id = uf.following_id
       WHERE uf.follower_id = $1
       ORDER BY uf.created_at DESC, uf.id DESC
       LIMIT $3 OFFSET $4`,
      [targetId, viewer, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM user_follows WHERE follower_id = $1`,
      [targetId],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: row.id,
        nickname: row.nickname,
        avatarUrl: row.avatarUrl,
        followedAt: row.followedAt,
        isFollowing: Boolean(row.isFollowing),
        isSelf: Boolean(viewerId && row.id === viewerId),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 公开：某用户的粉丝列表 */
  async listFollowers(targetId: string, query: PageQueryDto, viewerId?: string | null) {
    await this.assertProfile(targetId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const viewer = viewerId || null;
    const rows = await this.dataSource.query(
      `SELECT p.id, COALESCE(NULLIF(btrim(p.nickname), ''), '未设置昵称') AS nickname,
              COALESCE(p.avatar_url, '') AS "avatarUrl", uf.created_at AS "followedAt",
              CASE WHEN $2::uuid IS NULL OR $2::uuid = p.id THEN FALSE ELSE EXISTS (
                SELECT 1 FROM user_follows vf
                WHERE vf.follower_id = $2::uuid AND vf.following_id = p.id
              ) END AS "isFollowing"
       FROM user_follows uf
       JOIN profiles p ON p.id = uf.follower_id
       WHERE uf.following_id = $1
       ORDER BY uf.created_at DESC, uf.id DESC
       LIMIT $3 OFFSET $4`,
      [targetId, viewer, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM user_follows WHERE following_id = $1`,
      [targetId],
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: row.id,
        nickname: row.nickname,
        avatarUrl: row.avatarUrl,
        followedAt: row.followedAt,
        isFollowing: Boolean(row.isFollowing),
        isSelf: Boolean(viewerId && row.id === viewerId),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /** 管理员查看关注关系 */
  async adminListFollows(query: AdminFollowsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 20));
    const params: any[] = [];
    let where = '';
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      where = `WHERE (COALESCE(pf.nickname, '') ILIKE $${idx} OR COALESCE(pg.nickname, '') ILIKE $${idx})`;
    }
    const rows = await this.dataSource.query(
      `SELECT uf.id, uf.created_at AS "createdAt",
              pf.id AS "followerId", COALESCE(NULLIF(btrim(pf.nickname), ''), '未设置昵称') AS "followerNickname",
              COALESCE(pf.avatar_url, '') AS "followerAvatarUrl",
              pg.id AS "followingId", COALESCE(NULLIF(btrim(pg.nickname), ''), '未设置昵称') AS "followingNickname",
              COALESCE(pg.avatar_url, '') AS "followingAvatarUrl"
       FROM user_follows uf
       LEFT JOIN profiles pf ON pf.id = uf.follower_id
       LEFT JOIN profiles pg ON pg.id = uf.following_id
       ${where}
       ORDER BY uf.created_at DESC, uf.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM user_follows uf
       LEFT JOIN profiles pf ON pf.id = uf.follower_id
       LEFT JOIN profiles pg ON pg.id = uf.following_id
       ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        id: Number(row.id),
        follower: {
          id: row.followerId,
          nickname: row.followerNickname || '未设置昵称',
          avatarUrl: row.followerAvatarUrl || '',
        },
        following: {
          id: row.followingId,
          nickname: row.followingNickname || '未设置昵称',
          avatarUrl: row.followingAvatarUrl || '',
        },
        createdAt: row.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private async assertProfile(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT id FROM profiles WHERE id = $1 LIMIT 1`,
      [userId],
    );
    if (!rows.length) throw new NotFoundException('用户不存在');
  }

  private async isFollowing(followerId: string, followingId: string) {
    const rows = await this.dataSource.query(
      `SELECT 1 FROM user_follows WHERE follower_id = $1 AND following_id = $2 LIMIT 1`,
      [followerId, followingId],
    );
    return rows.length > 0;
  }

  private async getCounts(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM user_follows WHERE following_id = $1) AS "followersCount",
         (SELECT COUNT(*)::int FROM user_follows WHERE follower_id = $1) AS "followingCount",
         (SELECT COUNT(*)::int FROM posts WHERE user_id = $1 AND status = 'published') AS "postCount"`,
      [userId],
    );
    return {
      followersCount: Number(rows[0]?.followersCount || 0),
      followingCount: Number(rows[0]?.followingCount || 0),
      postCount: Number(rows[0]?.postCount || 0),
    };
  }
}
