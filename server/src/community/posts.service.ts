import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { CreateCommentDto } from './dto/create-comment.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { CreateReportDto } from './dto/create-report.dto';
import {
  AdminQueryPostsDto,
  QueryCommentsDto,
  QueryPostsDto,
  QueryReportsDto,
  UpdateReportStatusDto,
} from './dto/query-community.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { ProfilesService } from '../profiles/profiles.service';
import { PostComment } from './entities/post-comment.entity';
import { PostLike } from './entities/post-like.entity';
import { Post } from './entities/post.entity';
import { Report, ReportStatus } from './entities/report.entity';

type Viewer = { id: string; role?: string } | null | undefined;

@Injectable()
export class PostsService {
  constructor(
    @InjectRepository(Post)
    private readonly postRepository: Repository<Post>,
    @InjectRepository(PostComment)
    private readonly commentRepository: Repository<PostComment>,
    @InjectRepository(PostLike)
    private readonly likeRepository: Repository<PostLike>,
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
    private readonly dataSource: DataSource,
    private readonly profilesService: ProfilesService,
  ) {}

  /* ───────────────────────── 帖子公开接口 ───────────────────────── */

  async listPublic(query: QueryPostsDto, viewer?: Viewer) {
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [viewer?.id || null];
    const countParams: any[] = [];
    let where = `p.status = 'published'`;
    let countWhere = `p.status = 'published'`;
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      params.push(kw);
      where += ` AND (p.title ILIKE $${params.length} OR p.content ILIKE $${params.length})`;
      countParams.push(kw);
      countWhere += ` AND (p.title ILIKE $${countParams.length} OR p.content ILIKE $${countParams.length})`;
    }
    const listSql = `
      ${this.postSelectSql()}
      WHERE ${where}
      ORDER BY p.created_at DESC, p.id DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;
    const rows = await this.dataSource.query(listSql, [...params, pageSize, (page - 1) * pageSize]);
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM posts p WHERE ${countWhere}`,
      countParams,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializePost(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async listMine(userId: string, query: QueryPostsDto) {
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [userId];
    let where = `p.user_id = $1`;
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      where += ` AND (p.title ILIKE $${params.length} OR p.content ILIKE $${params.length})`;
    }
    const rows = await this.dataSource.query(
      `${this.postSelectSql()}
       WHERE ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM posts p WHERE ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializePost(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOnePublic(id: number, viewer?: Viewer) {
    const rows = await this.dataSource.query(
      `${this.postSelectSql()} WHERE p.id = $2 AND p.status = 'published' LIMIT 1`,
      [viewer?.id || null, id],
    );
    if (!rows.length) throw new NotFoundException('帖子不存在或已删除');
    return this.serializePost(rows[0]);
  }

  async listComments(postId: number, query: QueryCommentsDto) {
    const { page, pageSize } = this.normalizePage(query);
    await this.assertPublishedPost(postId);
    const params: any[] = [postId];
    const where = `c.post_id = $1 AND c.status = 'published'`;
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id AS "postId", c.user_id AS "userId",
              c.author_id AS "authorId", c.author_name AS "authorName", c.content,
              c.parent_id AS "parentId", c.status, c.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(pr.nickname), ''), NULLIF(c.author_name, ''), '匿名同学') AS "authorNickname",
              COALESCE(pr.avatar_url, '') AS "authorAvatarUrl"
       FROM post_comments c
       LEFT JOIN profiles pr ON pr.id = c.user_id
       WHERE ${where}
       ORDER BY c.created_at ASC, c.id ASC
       LIMIT $2 OFFSET $3`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM post_comments c WHERE ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeComment(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /* ───────────────────────── 帖子写操作（需登录） ───────────────────────── */

  async create(userId: string, dto: CreatePostDto) {
    if (dto.shopId !== undefined && dto.shopId !== null) {
      await this.assertPublishedShop(Number(dto.shopId));
    }
    const authorName = await this.requireProfileNickname(userId, '发帖');
    const saved = await this.postRepository.save(
      this.postRepository.create({
        userId,
        authorId: userId,
        authorName,
        title: dto.title,
        content: dto.content,
        shopId: dto.shopId ?? null,
        status: 'published',
      }),
    );
    return this.findOnePublic(saved.id, { id: userId });
  }

  async update(userId: string, id: number, dto: UpdatePostDto) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post || post.status !== 'published') {
      throw new NotFoundException('帖子不存在或已删除');
    }
    if (post.userId !== userId) {
      throw new ForbiddenException('只能编辑自己的帖子');
    }
    if (dto.shopId !== undefined && dto.shopId !== null) {
      await this.assertPublishedShop(Number(dto.shopId));
    }
    const authorName = await this.requireProfileNickname(userId, '编辑帖子');
    if (dto.title !== undefined) post.title = dto.title;
    if (dto.content !== undefined) post.content = dto.content;
    if (dto.shopId !== undefined) post.shopId = dto.shopId === null ? null : Number(dto.shopId);
    post.authorId = userId;
    post.authorName = authorName;
    await this.postRepository.save(post);
    return this.findOnePublic(id, { id: userId });
  }

  async remove(userId: string, id: number) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在或已删除');
    if (post.userId !== userId) {
      throw new ForbiddenException('只能删除自己的帖子');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Report, { targetType: 'post', targetId: id } as any);
      await manager.delete(Post, id);
    });
    return { id, deleted: true };
  }

  async like(userId: string, postId: number) {
    await this.assertPublishedPost(postId);
    await this.likeRepository
      .createQueryBuilder()
      .insert()
      .into(PostLike)
      .values({ postId, userId })
      .orIgnore()
      .execute();
    const count = await this.likeRepository.count({ where: { postId } });
    return { postId, liked: true, likeCount: count };
  }

  async unlike(userId: string, postId: number) {
    await this.assertPublishedPost(postId);
    await this.likeRepository.delete({ postId, userId });
    const count = await this.likeRepository.count({ where: { postId } });
    return { postId, liked: false, likeCount: count };
  }

  async createComment(userId: string, postId: number, dto: CreateCommentDto) {
    await this.assertPublishedPost(postId);
    if (dto.parentId !== undefined && dto.parentId !== null) {
      const parent = await this.commentRepository.findOne({ where: { id: Number(dto.parentId) } });
      if (!parent || parent.postId !== postId || parent.status !== 'published') {
        throw new BadRequestException('父评论不存在或不属于该帖子');
      }
    }
    const authorName = await this.requireProfileNickname(userId, '评论');
    const saved = await this.commentRepository.save(
      this.commentRepository.create({
        postId,
        userId,
        authorId: userId,
        authorName,
        content: dto.content,
        parentId: dto.parentId ?? null,
        status: 'published',
      }),
    );
    return this.findCommentById(saved.id);
  }

  async removeComment(user: { id: string; role?: string }, commentId: number) {
    const comment = await this.commentRepository.findOne({ where: { id: commentId } });
    if (!comment || comment.status !== 'published') {
      throw new NotFoundException('评论不存在或已删除');
    }
    const isAdmin = user.role === 'admin' || user.role === 'super_admin';
    if (comment.userId !== user.id && !isAdmin) {
      throw new ForbiddenException('只能删除自己的评论');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Report, { targetType: 'comment', targetId: commentId } as any);
      await manager.delete(PostComment, commentId);
    });
    return { id: commentId, deleted: true };
  }

  /* ───────────────────────── 举报 ───────────────────────── */

  async createReport(userId: string, dto: CreateReportDto) {
    if (dto.targetType === 'post') {
      const post = await this.postRepository.findOne({ where: { id: dto.targetId } });
      if (!post || post.status !== 'published') {
        throw new NotFoundException('举报的帖子不存在或已删除');
      }
    } else {
      const comment = await this.commentRepository.findOne({ where: { id: dto.targetId } });
      if (!comment || comment.status !== 'published') {
        throw new NotFoundException('举报的评论不存在或已删除');
      }
    }
    const saved = await this.reportRepository.save(
      this.reportRepository.create({
        reporterId: userId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        reason: dto.reason,
        status: 'pending',
      }),
    );
    return this.serializeReport(saved);
  }

  /* ───────────────────────── 管理后台 ───────────────────────── */

  async adminListPosts(query: AdminQueryPostsDto) {
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [null];
    const countParams: any[] = [];
    const conditions: string[] = [];
    const countConditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`p.status = $${params.length}`);
      countParams.push(query.status);
      countConditions.push(`p.status = $${countParams.length}`);
    }
    if (query.id) {
      params.push(Number(query.id));
      conditions.push(`p.id = $${params.length}`);
      countParams.push(Number(query.id));
      countConditions.push(`p.id = $${countParams.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      params.push(kw);
      const idx = params.length;
      conditions.push(
        `(p.title ILIKE $${idx} OR p.content ILIKE $${idx} OR COALESCE(pr.nickname, '') ILIKE $${idx} OR COALESCE(p.author_name, '') ILIKE $${idx})`,
      );
      countParams.push(kw);
      const cidx = countParams.length;
      countConditions.push(
        `(p.title ILIKE $${cidx} OR p.content ILIKE $${cidx} OR COALESCE(pr.nickname, '') ILIKE $${cidx} OR COALESCE(p.author_name, '') ILIKE $${cidx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const countWhere = countConditions.length ? `WHERE ${countConditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `${this.postSelectSql(true)}
       ${where}
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM posts p LEFT JOIN profiles pr ON pr.id = p.user_id ${countWhere}`,
      countParams,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({ ...this.serializePost(row), pendingReports: Number(row.pendingReports || 0) })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminRemovePost(adminId: string, id: number) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    await this.dataSource.transaction(async (manager) => {
      await manager.update(Post, id, { status: 'hidden' });
      await manager.query(`UPDATE votes SET status = 'hidden' WHERE post_id = $1`, [id]);
      await manager.query(
        `UPDATE reports SET status = 'resolved', handled_by = $1, handled_at = NOW()
         WHERE target_type = 'post' AND target_id = $2 AND status = 'pending'`,
        [adminId, id],
      );
    });
    return { id, deleted: true, status: 'hidden' };
  }

  async adminRestorePost(id: number) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    post.status = 'published';
    await this.postRepository.save(post);
    await this.dataSource.query(`UPDATE votes SET status = 'published' WHERE post_id = $1 AND status = 'hidden'`, [id]);
    return { id, status: 'published' };
  }

  async adminListComments(query: QueryCommentsDto) {
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.postId) {
      params.push(Number(query.postId));
      conditions.push(`c.post_id = $${params.length}`);
    }
    if (query.status) {
      params.push(query.status);
      conditions.push(`c.status = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(c.content ILIKE $${idx} OR COALESCE(pr.nickname, '') ILIKE $${idx} OR COALESCE(c.author_name, '') ILIKE $${idx} OR COALESCE(p.title, '') ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id AS "postId", c.user_id AS "userId",
              c.author_id AS "authorId", c.author_name AS "authorName", c.content,
              c.parent_id AS "parentId", c.status, c.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(pr.nickname), ''), NULLIF(c.author_name, ''), '匿名同学') AS "authorNickname",
              COALESCE(pr.avatar_url, '') AS "authorAvatarUrl",
              COALESCE(p.title, '') AS "postTitle",
              (SELECT COUNT(*)::int FROM reports r
                WHERE r.target_type = 'comment' AND r.target_id = c.id AND r.status = 'pending') AS "pendingReports"
       FROM post_comments c
       LEFT JOIN profiles pr ON pr.id = c.user_id
       LEFT JOIN posts p ON p.id = c.post_id
       ${where}
       ORDER BY c.created_at DESC, c.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM post_comments c
       LEFT JOIN profiles pr ON pr.id = c.user_id
       LEFT JOIN posts p ON p.id = c.post_id
       ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => ({
        ...this.serializeComment(row),
        postTitle: row.postTitle || '',
        pendingReports: Number(row.pendingReports || 0),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async adminRemoveComment(adminId: string, id: number) {
    const comment = await this.commentRepository.findOne({ where: { id } });
    if (!comment) throw new NotFoundException('评论不存在');
    await this.dataSource.transaction(async (manager) => {
      await manager.update(PostComment, id, { status: 'hidden' });
      await manager.query(
        `UPDATE reports SET status = 'resolved', handled_by = $1, handled_at = NOW()
         WHERE target_type = 'comment' AND target_id = $2 AND status = 'pending'`,
        [adminId, id],
      );
    });
    return { id, deleted: true, status: 'hidden' };
  }

  async adminListReports(query: QueryReportsDto) {
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`r.status = $${params.length}`);
    }
    if (query.targetType) {
      params.push(query.targetType);
      conditions.push(`r.target_type = $${params.length}`);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT r.id, r.reporter_id AS "reporterId", r.target_type AS "targetType",
              r.target_id AS "targetId", r.reason, r.status,
              r.created_at AS "createdAt", r.handled_at AS "handledAt", r.handled_by AS "handledBy",
              COALESCE(pr.nickname, '匿名同学') AS "reporterNickname",
              COALESCE(pr2.nickname, '') AS "handlerNickname",
              (SELECT p.title FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postTitle",
              (SELECT LEFT(p.content, 300) FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postContent",
              (SELECT p.status FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postStatus",
              (SELECT LEFT(c.content, 300) FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentContent",
              (SELECT c.post_id FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentPostId",
              (SELECT c.status FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentStatus"
       FROM reports r
       LEFT JOIN profiles pr ON pr.id = r.reporter_id
       LEFT JOIN profiles pr2 ON pr2.id = r.handled_by
       ${where}
       ORDER BY (r.status = 'pending') DESC, r.created_at DESC, r.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM reports r ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);
    return {
      list: rows.map((row: any) => this.serializeAdminReport(row)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async updateReportStatus(adminId: string, id: number, dto: UpdateReportStatusDto) {
    const report = await this.reportRepository.findOne({ where: { id } });
    if (!report) throw new NotFoundException('举报记录不存在');
    report.status = dto.status as ReportStatus;
    report.handledBy = adminId;
    report.handledAt = new Date();
    const saved = await this.reportRepository.save(report);
    return this.serializeReport(saved);
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private postSelectSql(admin = false) {
    const adminExtra = admin
      ? `,
        (SELECT COUNT(*)::int FROM post_likes pl2 WHERE pl2.post_id = p.id) AS "totalLikes",
        (SELECT COUNT(*)::int FROM reports r WHERE r.target_type = 'post' AND r.target_id = p.id AND r.status = 'pending') AS "pendingReports"`
      : '';
    return `
      SELECT p.id, p.user_id AS "userId", p.author_id AS "authorId", p.author_name AS "authorName",
             p.title, p.content, p.shop_id AS "shopId",
             p.status, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
             COALESCE(NULLIF(btrim(pr.nickname), ''), NULLIF(p.author_name, ''), '匿名同学') AS "authorNickname",
             COALESCE(pr.avatar_url, '') AS "authorAvatarUrl",
             (SELECT COUNT(*)::int FROM post_likes pl WHERE pl.post_id = p.id) AS "likeCount",
             (SELECT COUNT(*)::int FROM post_comments pc
               WHERE pc.post_id = p.id AND pc.status = 'published') AS "commentCount",
             CASE WHEN $1::uuid IS NULL THEN false ELSE EXISTS (
               SELECT 1 FROM post_likes pl3 WHERE pl3.post_id = p.id AND pl3.user_id = $1::uuid
             ) END AS "likedByMe",
             (SELECT s.name FROM shops s JOIN categories c ON c.id = s.category_id
               WHERE s.id = p.shop_id AND s.status = 'published' AND c.status = 'active') AS "shopName",
             EXISTS (SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.status = 'published') AS "hasVote"
             ${adminExtra}
      FROM posts p
      LEFT JOIN profiles pr ON pr.id = p.user_id
    `;
  }

  private serializePost(row: any) {
    const authorId = row.authorId || row.userId;
    const authorName = row.authorNickname || row.authorName || '匿名同学';
    return {
      id: Number(row.id),
      userId: row.userId,
      authorId,
      authorName,
      title: row.title || '',
      content: row.content || '',
      shopId: row.shopId === null || row.shopId === undefined ? null : Number(row.shopId),
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      author: {
        id: authorId,
        nickname: authorName,
        avatarUrl: row.authorAvatarUrl || '',
      },
      likeCount: Number(row.likeCount || row.totalLikes || 0),
      commentCount: Number(row.commentCount || 0),
      likedByMe: Boolean(row.likedByMe),
      shop: row.shopName
        ? { id: Number(row.shopId), name: row.shopName }
        : null,
      hasVote: Boolean(row.hasVote),
    };
  }

  private serializeComment(row: any) {
    const authorId = row.authorId || row.userId;
    const authorName = row.authorNickname || row.authorName || '匿名同学';
    return {
      id: Number(row.id),
      postId: Number(row.postId),
      userId: row.userId,
      authorId,
      authorName,
      content: row.content || '',
      parentId: row.parentId === null || row.parentId === undefined ? null : Number(row.parentId),
      status: row.status,
      createdAt: row.createdAt,
      author: {
        id: authorId,
        nickname: authorName,
        avatarUrl: row.authorAvatarUrl || '',
      },
    };
  }

  private serializeReport(report: Report) {
    return {
      id: report.id,
      reporterId: report.reporterId,
      targetType: report.targetType,
      targetId: report.targetId,
      reason: report.reason,
      status: report.status,
      createdAt: report.createdAt,
      handledAt: report.handledAt || null,
      handledBy: report.handledBy || null,
    };
  }

  private serializeAdminReport(row: any) {
    const target =
      row.targetType === 'post'
        ? {
            type: 'post',
            id: Number(row.targetId),
            title: row.postTitle || '',
            content: row.postContent || '',
            status: row.postStatus || '',
          }
        : {
            type: 'comment',
            id: Number(row.targetId),
            title: row.commentPostId ? `帖子 #${row.commentPostId} 的评论` : '评论',
            content: row.commentContent || '',
            status: row.commentStatus || '',
            postId: row.commentPostId ? Number(row.commentPostId) : null,
          };
    return {
      id: Number(row.id),
      reporterId: row.reporterId,
      reporterNickname: row.reporterNickname || '匿名同学',
      targetType: row.targetType,
      targetId: Number(row.targetId),
      target,
      reason: row.reason || '',
      status: row.status,
      createdAt: row.createdAt,
      handledAt: row.handledAt || null,
      handledBy: row.handledBy || null,
      handlerNickname: row.handlerNickname || '',
    };
  }

  private async findCommentById(id: number) {
    const rows = await this.dataSource.query(
      `SELECT c.id, c.post_id AS "postId", c.user_id AS "userId",
              c.author_id AS "authorId", c.author_name AS "authorName", c.content,
              c.parent_id AS "parentId", c.status, c.created_at AS "createdAt",
              COALESCE(NULLIF(btrim(pr.nickname), ''), NULLIF(c.author_name, ''), '匿名同学') AS "authorNickname",
              COALESCE(pr.avatar_url, '') AS "authorAvatarUrl"
       FROM post_comments c
       LEFT JOIN profiles pr ON pr.id = c.user_id
       WHERE c.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('评论不存在');
    return this.serializeComment(rows[0]);
  }

  private async requireProfileNickname(userId: string, action: string): Promise<string> {
    const profile = await this.profilesService.findById(userId);
    const nickname = String(profile?.nickname || '').trim();
    if (!nickname) {
      throw new BadRequestException(`请先在个人资料中完善昵称后再${action}`);
    }
    return nickname.slice(0, 50);
  }

  private async assertPublishedPost(postId: number) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post || post.status !== 'published') {
      throw new NotFoundException('帖子不存在或已删除');
    }
    return post;
  }

  private async assertPublishedShop(shopId: number) {
    const rows = await this.dataSource.query(
      `SELECT s.id FROM shops s JOIN categories c ON c.id = s.category_id
       WHERE s.id = $1 AND s.status = 'published' AND c.status = 'active' LIMIT 1`,
      [shopId],
    );
    if (!rows.length) throw new NotFoundException('店铺不存在或未上架');
  }

  private normalizePage(query: { page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    return { page, pageSize };
  }
}
