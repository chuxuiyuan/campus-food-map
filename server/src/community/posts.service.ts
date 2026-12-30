import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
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
import { ReviewPostDto } from './dto/review-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { AccountStatusService } from '../accounts/account-status.service';
import { AuditService } from '../audit/audit.service';
import { ProfilesService } from '../profiles/profiles.service';
import { NotificationsService } from '../social/notifications.service';
import { PostComment } from './entities/post-comment.entity';
import { PostLike } from './entities/post-like.entity';
import { Post } from './entities/post.entity';
import { PostBoardsService } from './post-boards.service';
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
    private readonly auditService: AuditService,
    private readonly accountStatus: AccountStatusService,
    private readonly notificationsService: NotificationsService,
    private readonly postBoardsService: PostBoardsService,
  ) {}

  /* ───────────────────────── 帖子公开接口 ───────────────────────── */

  async listPublic(query: QueryPostsDto, viewer?: Viewer) {
    await this.expirePins();
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [viewer?.id || null];
    const countParams: any[] = [];
    let where = `p.status = 'published'`;
    let countWhere = `p.status = 'published'`;

    if (query.feed === 'following') {
      if (!viewer?.id) throw new UnauthorizedException('请先登录查看关注内容');
      where += ` AND EXISTS (
        SELECT 1 FROM user_follows uf
        WHERE uf.follower_id = $1 AND uf.following_id = p.user_id
      )`;
      countParams.push(viewer.id);
      countWhere += ` AND EXISTS (
        SELECT 1 FROM user_follows uf
        WHERE uf.follower_id = $${countParams.length} AND uf.following_id = p.user_id
      )`;
    }
    if (query.category) {
      params.push(query.category);
      where += ` AND p.category = $${params.length}`;
      countParams.push(query.category);
      countWhere += ` AND p.category = $${countParams.length}`;
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      params.push(kw);
      where += ` AND (p.title ILIKE $${params.length} OR p.content ILIKE $${params.length})`;
      countParams.push(kw);
      countWhere += ` AND (p.title ILIKE $${countParams.length} OR p.content ILIKE $${countParams.length})`;
    }
    if (query.boardId) {
      params.push(Number(query.boardId));
      where += ` AND p.board_id = $${params.length}`;
      countParams.push(Number(query.boardId));
      countWhere += ` AND p.board_id = $${countParams.length}`;
    }

    const hotScore = `(
      (SELECT COUNT(*)::int FROM post_likes plx WHERE plx.post_id = p.id) * 2
      + (SELECT COUNT(*)::int FROM post_comments pcx
          WHERE pcx.post_id = p.id AND pcx.status = 'published') * 3
    )`;
    let orderBy = 'p.created_at DESC, p.id DESC';
    if (query.sort === 'hot') {
      orderBy = `p.is_pinned DESC, ${hotScore} DESC, p.created_at DESC, p.id DESC`;
    } else if (query.sort === 'recommended') {
      orderBy = `p.is_pinned DESC, p.is_featured DESC, ${hotScore} DESC, p.created_at DESC, p.id DESC`;
    } else {
      orderBy = 'p.is_pinned DESC, p.created_at DESC, p.id DESC';
    }

    const listSql = `
      ${this.postSelectSql()}
      WHERE ${where}
      ORDER BY ${orderBy}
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

  /** 公开：指定用户发布的正常状态帖子（个人主页） */
  async listByUser(userId: string, query: QueryPostsDto, viewer?: Viewer) {
    await this.expirePins();
    const profile = await this.profilesService.findById(userId);
    if (!profile) throw new NotFoundException('用户不存在');
    const { page, pageSize } = this.normalizePage(query);
    const params: any[] = [viewer?.id || null, userId];
    const countParams: any[] = [userId];
    let where = `p.status = 'published' AND p.user_id = $2`;
    let countWhere = `p.status = 'published' AND p.user_id = $1`;
    if (query.category) {
      params.push(query.category);
      where += ` AND p.category = $${params.length}`;
      countParams.push(query.category);
      countWhere += ` AND p.category = $${countParams.length}`;
    }
    if (query.keyword && query.keyword.trim()) {
      const kw = `%${query.keyword.trim()}%`;
      params.push(kw);
      where += ` AND (p.title ILIKE $${params.length} OR p.content ILIKE $${params.length})`;
      countParams.push(kw);
      countWhere += ` AND (p.title ILIKE $${countParams.length} OR p.content ILIKE $${countParams.length})`;
    }
    const rows = await this.dataSource.query(
      `${this.postSelectSql()}
       WHERE ${where}
       ORDER BY p.is_pinned DESC, p.created_at DESC, p.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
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
      user: {
        id: profile.id,
        nickname: profile.nickname || '',
        avatarUrl: profile.avatarUrl || '',
      },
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
    await this.expirePins();
    const rows = await this.dataSource.query(
      `${this.postSelectSql()} WHERE p.id = $2 LIMIT 1`,
      [viewer?.id || null, id],
    );
    if (!rows.length) throw new NotFoundException('帖子不存在或已删除');
    const row = rows[0];
    // 公开可见仅限 published；待审核 / 已驳回仅作者本人与管理员可查看
    if (row.status !== 'published') {
      const isOwner = viewer?.id && String(row.userId) === String(viewer.id);
      const isAdmin = viewer?.role === 'admin' || viewer?.role === 'super_admin';
      if (!isOwner && !isAdmin) throw new NotFoundException('帖子不存在或已删除');
    }
    return this.serializePost(row);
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
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "authorNickname",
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
    await this.accountStatus.assertCanWrite(userId, '发帖');
    if (dto.shopId !== undefined && dto.shopId !== null) {
      await this.assertPublishedShop(Number(dto.shopId));
    }
    // 必须选择启用中的板块；板块名称由后端写入快照，前端只提交 boardId
    const board = await this.postBoardsService.requireActiveBoard(Number(dto.boardId));
    const authorName = await this.requireProfileNickname(userId, '发帖');
    const saved = await this.postRepository.save(
      this.postRepository.create({
        userId,
        authorId: userId,
        authorName,
        title: dto.title,
        content: dto.content,
        shopId: dto.shopId ?? null,
        images: this.normalizeImages(dto.images),
        category: dto.category || 'food',
        boardId: board.id,
        boardNameSnapshot: board.name,
        isPinned: false,
        isFeatured: false,
        // 板块开启「发帖需要审核」时进入待审核队列，审核通过后才公开
        status: board.requireApproval ? 'pending' : 'published',
      }),
    );
    // 待审核帖子不对粉丝推送，避免公开未审核内容
    if (saved.status === 'published') {
      await this.notifyFollowers(userId, authorName, saved.title, saved.id);
    }
    return this.findOnePublic(saved.id, { id: userId });
  }

  async update(userId: string, id: number, dto: UpdatePostDto) {
    const post = await this.postRepository.findOne({ where: { id } });
    // 已发布、待审核、已驳回的帖子均可由作者编辑；被管理员隐藏的帖子不可自行修改
    if (!post || !['published', 'pending', 'rejected'].includes(post.status)) {
      throw new NotFoundException('帖子不存在或已删除');
    }
    if (post.userId !== userId) {
      throw new ForbiddenException('只能编辑自己的帖子');
    }
    await this.accountStatus.assertCanWrite(userId, '编辑帖子');
    if (dto.shopId !== undefined && dto.shopId !== null) {
      await this.assertPublishedShop(Number(dto.shopId));
    }
    const authorName = await this.requireProfileNickname(userId, '编辑帖子');
    if (dto.title !== undefined) post.title = dto.title;
    if (dto.content !== undefined) post.content = dto.content;
    if (dto.shopId !== undefined) post.shopId = dto.shopId === null ? null : Number(dto.shopId);
    if (dto.images !== undefined) post.images = this.normalizeImages(dto.images);
    if (dto.category !== undefined) post.category = dto.category;
    let reviewBoard: { requireApproval: boolean } | null = null;
    if (dto.boardId !== undefined && Number(dto.boardId) !== Number(post.boardId)) {
      const board = await this.postBoardsService.requireActiveBoard(Number(dto.boardId));
      post.boardId = board.id;
      post.boardNameSnapshot = board.name;
      reviewBoard = board;
    }
    // 编辑内容后：板块需要审核则重新进入待审核；帖子此前被驳回也重新提交审核
    if (!reviewBoard) {
      const currentRows = await this.dataSource.query(
        `SELECT require_approval AS "requireApproval" FROM post_boards WHERE id = $1 LIMIT 1`,
        [post.boardId],
      );
      reviewBoard = { requireApproval: Boolean(currentRows[0]?.requireApproval) };
    }
    const contentChanged =
      dto.title !== undefined || dto.content !== undefined || dto.images !== undefined;
    if (reviewBoard.requireApproval && (contentChanged || post.status === 'rejected')) {
      post.status = 'pending';
      post.reviewNote = '';
      post.reviewedBy = null;
      post.reviewedAt = null;
    }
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
    const post = await this.assertPublishedPost(postId);
    const inserted = await this.dataSource.query(
      `INSERT INTO post_likes (post_id, user_id, created_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (post_id, user_id) DO NOTHING
       RETURNING id`,
      [postId, userId],
    );
    const count = await this.likeRepository.count({ where: { postId } });
    if (inserted.length > 0 && post.userId !== userId) {
      const likerName = await this.getNicknameOrFallback(userId);
      await this.notificationsService.create({
        userId: post.userId,
        type: 'like',
        title: '有人赞了你的帖子',
        content: `${likerName} 赞了你的帖子《${post.title}》`,
        relatedType: 'post',
        relatedId: postId,
        extra: { postId },
        eventKey: `like:${postId}:${userId}`,
      });
    }
    return { postId, liked: true, likeCount: count };
  }

  async unlike(userId: string, postId: number) {
    await this.assertPublishedPost(postId);
    await this.likeRepository.delete({ postId, userId });
    const count = await this.likeRepository.count({ where: { postId } });
    return { postId, liked: false, likeCount: count };
  }

  async createComment(userId: string, postId: number, dto: CreateCommentDto) {
    await this.accountStatus.assertCanWrite(userId, '评论');
    const post = await this.assertPublishedPost(postId);
    let parent: PostComment | null = null;
    if (dto.parentId !== undefined && dto.parentId !== null) {
      parent = await this.commentRepository.findOne({ where: { id: Number(dto.parentId) } });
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

    // 评论 / 回复通知：同一评论事件只生成一条通知
    const excerpt = String(dto.content || '').replace(/\s+/g, ' ').slice(0, 80);
    if (parent) {
      if (parent.userId !== userId) {
        await this.notificationsService.create({
          userId: parent.userId,
          type: 'reply',
          title: '有人回复了你的评论',
          content: `${authorName} 回复了你在《${post.title}》下的评论：${excerpt}`,
          relatedType: 'post',
          relatedId: postId,
          extra: { postId, commentId: saved.id, parentCommentId: parent.id },
          eventKey: `reply:${saved.id}`,
        });
      }
    } else if (post.userId !== userId) {
      await this.notificationsService.create({
        userId: post.userId,
        type: 'comment',
        title: '有人评论了你的帖子',
        content: `${authorName} 评论了你的帖子《${post.title}》：${excerpt}`,
        relatedType: 'post',
        relatedId: postId,
        extra: { postId, commentId: saved.id },
        eventKey: `comment:${saved.id}`,
      });
    }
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
    } else if (dto.targetType === 'comment') {
      const comment = await this.commentRepository.findOne({ where: { id: dto.targetId } });
      if (!comment || comment.status !== 'published') {
        throw new NotFoundException('举报的评论不存在或已删除');
      }
    } else if (dto.targetType === 'rating') {
      // 评分举报：仅可举报公开店铺下他人处于 active 状态的评分
      const rows = await this.dataSource.query(
        `SELECT r.id, r.user_id AS "userId"
         FROM shop_ratings r
         JOIN shops s ON s.id = r.shop_id
         JOIN categories c ON c.id = s.category_id
         WHERE r.id = $1 AND r.status = 'active'
           AND s.status = 'published' AND c.status = 'active'
         LIMIT 1`,
        [dto.targetId],
      );
      if (!rows.length) {
        throw new NotFoundException('举报的评分不存在或已删除');
      }
      if (rows[0].userId === userId) {
        throw new BadRequestException('不能举报自己的评分');
      }
    } else {
      // 私信举报：只能举报自己参与的会话中的消息，普通用户无法举报他人私信
      const rows = await this.dataSource.query(
        `SELECT m.id FROM messages m
         JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id
         WHERE m.id = $1 AND cp.user_id = $2 LIMIT 1`,
        [dto.targetId, userId],
      );
      if (!rows.length) {
        throw new NotFoundException('举报的私信不存在或无权访问');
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
    await this.expirePins();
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
    if (query.boardId) {
      params.push(Number(query.boardId));
      conditions.push(`p.board_id = $${params.length}`);
      countParams.push(Number(query.boardId));
      countConditions.push(`p.board_id = $${countParams.length}`);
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

  /** 板块级发帖审核：待审核帖子通过 / 驳回（驳回必填原因），结果写入站内短信与操作日志 */
  async adminReviewPost(adminId: string, id: number, dto: ReviewPostDto) {
    const rows = await this.dataSource.query(
      `SELECT p.id, p.user_id AS "userId", p.title, p.status, p.board_id AS "boardId",
              COALESCE(NULLIF(btrim(b.name), ''), '') AS "boardName"
       FROM posts p LEFT JOIN post_boards b ON b.id = p.board_id
       WHERE p.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('帖子不存在或已删除');
    const post = rows[0];
    if (post.status !== 'pending') {
      throw new BadRequestException('该帖子不在待审核状态');
    }
    const note = String(dto.reason || '').trim().slice(0, 300);
    if (dto.action === 'reject' && !note) {
      throw new BadRequestException('驳回帖子必须填写原因');
    }
    const nextStatus = dto.action === 'approve' ? 'published' : 'rejected';
    const result = dto.action === 'approve' ? '审核通过' : '审核驳回';
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE posts
         SET status = $2, review_note = $3, reviewed_by = $4, reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [id, nextStatus, note, adminId],
      );
      await this.notificationsService.create(
        {
          userId: post.userId,
          type: 'post_review',
          title: `帖子审核结果：${result}`,
          content:
            `你发布的帖子「${post.title}」${dto.action === 'approve' ? '已通过审核并公开展示' : '未通过审核'}。` +
            (note ? `原因：${note}。` : '') +
            (dto.action === 'reject' ? '可在「我的帖子」中修改后重新提交。' : ''),
          relatedType: 'post',
          relatedId: id,
          extra: {
            itemType: 'post_review',
            itemTypeLabel: '帖子审核',
            status: nextStatus === 'published' ? 'approved' : 'rejected',
            result,
            reason: note,
            relatedLabel: `帖子「${post.title}」${post.boardName ? ` · ${post.boardName}` : ''}`,
            detailPath: `/pages/community/detail?id=${id}`,
            detailLabel: '查看帖子',
          },
          eventKey: `post_review:${id}:${nextStatus}`,
        },
        manager,
      );
    });
    await this.auditService.logOperation({
      adminId,
      action: dto.action === 'approve' ? 'post_approve' : 'post_reject',
      targetType: 'post',
      targetId: id,
      reason: note || '审核通过',
    });
    return this.findOnePublic(id, { id: adminId, role: 'super_admin' });
  }

  async adminRemovePost(
    adminId: string,
    id: number,
    operator?: { role?: string; reason?: string },
    action: 'delete' | 'hide' = 'delete',
  ) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    const handleReason = String(
      operator?.reason || (action === 'hide' ? '违规内容已隐藏' : '违规内容已删除'),
    ).slice(0, 500);
    await this.dataSource.transaction(async (manager) => {
      // 隐藏 / 删除帖子时同步取消置顶，被隐藏或删除的帖子不能继续置顶
      await manager.update(Post, id, {
        status: 'hidden',
        isPinned: false,
        pinExpiresAt: null as any,
      });
      await manager.query(`UPDATE polls SET status = 'hidden', updated_at = NOW() WHERE post_id = $1`, [id]);
      await this.notifyPendingReportersForTarget(
        manager,
        'post',
        id,
        handleReason,
        action === 'hide' ? '内容已隐藏' : '内容已删除',
      );
      await manager.query(
        `UPDATE reports SET status = 'resolved', handled_by = $1, handled_at = NOW(), handle_note = $3
         WHERE target_type = 'post' AND target_id = $2 AND status = 'pending'`,
        [adminId, id, handleReason],
      );
    });
    await this.auditService.logOperation({
      operatorId: adminId,
      operatorRole: operator?.role || 'admin',
      entityType: 'post',
      entityId: id,
      action,
      reason: operator?.reason || (action === 'hide' ? '隐藏违规帖子' : '删除违规帖子'),
      detail: { status: 'hidden', isPinned: false },
    });
    return { id, deleted: true, status: 'hidden', isPinned: false };
  }

  async adminRestorePost(
    id: number,
    operator?: { id?: string; role?: string; reason?: string },
  ) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    post.status = 'published';
    // 恢复帖子不自动恢复置顶，避免过期置顶重新生效
    post.isPinned = false;
    post.pinExpiresAt = null as any;
    await this.postRepository.save(post);
    await this.dataSource.query(
      `UPDATE polls SET status = 'published', updated_at = NOW() WHERE post_id = $1 AND status = 'hidden'`,
      [id],
    );
    await this.auditService.logOperation({
      operatorId: operator?.id || null,
      operatorRole: operator?.role || 'admin',
      entityType: 'post',
      entityId: id,
      action: 'restore',
      reason: operator?.reason || '恢复帖子',
      detail: { status: 'published', isPinned: false },
    });
    return { id, status: 'published', isPinned: false };
  }

  /** 管理员置顶 / 取消置顶（支持置顶有效期，过期自动取消；隐藏或删除帖子不能置顶） */
  async adminSetPinned(
    id: number,
    pinned: boolean,
    options?: {
      expiresAt?: string | Date | null;
      expiresInHours?: number;
      operatorId?: string;
      operatorRole?: string;
      reason?: string;
    },
  ) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    let pinExpiresAt: Date | null = null;
    if (pinned) {
      if (post.status !== 'published') {
        throw new BadRequestException('仅已发布状态的帖子可以置顶，被隐藏或删除的帖子不能继续置顶');
      }
      if (options?.expiresAt) {
        const parsed = new Date(options.expiresAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new BadRequestException('置顶有效期格式不正确，需为 ISO 8601 时间');
        }
        if (parsed.getTime() <= Date.now()) {
          throw new BadRequestException('置顶有效期必须晚于当前时间');
        }
        pinExpiresAt = parsed;
      } else if (options?.expiresInHours !== undefined) {
        const hours = Number(options.expiresInHours);
        if (!Number.isFinite(hours) || hours <= 0) {
          throw new BadRequestException('expiresInHours 必须为正数');
        }
        pinExpiresAt = new Date(Date.now() + hours * 3600 * 1000);
      }
    } else {
      pinExpiresAt = null;
    }
    post.isPinned = Boolean(pinned);
    post.pinExpiresAt = pinExpiresAt as any;
    await this.postRepository.save(post);
    await this.auditService.logOperation({
      operatorId: options?.operatorId || null,
      operatorRole: options?.operatorRole || 'admin',
      entityType: 'post',
      entityId: id,
      action: pinned ? 'pin' : 'unpin',
      reason: options?.reason || (pinned ? '置顶帖子' : '取消置顶'),
      detail: { expiresAt: pinExpiresAt ? pinExpiresAt.toISOString() : null },
    });
    const updated = await this.findOnePublic(id, { id: '00000000-0000-0000-0000-000000000000' }).catch(() => null);
    return updated
      ? { id, isPinned: post.isPinned, pinExpiresAt: post.pinExpiresAt, isFeatured: post.isFeatured, post: updated }
      : { id, isPinned: post.isPinned, pinExpiresAt: post.pinExpiresAt, isFeatured: post.isFeatured };
  }

  /** 管理员加精 / 取消加精 */
  async adminSetFeatured(
    id: number,
    featured: boolean,
    options?: { operatorId?: string; operatorRole?: string; reason?: string },
  ) {
    const post = await this.postRepository.findOne({ where: { id } });
    if (!post) throw new NotFoundException('帖子不存在');
    if (featured && post.status !== 'published') {
      throw new BadRequestException('仅已发布状态的帖子可以加精');
    }
    post.isFeatured = Boolean(featured);
    await this.postRepository.save(post);
    await this.auditService.logOperation({
      operatorId: options?.operatorId || null,
      operatorRole: options?.operatorRole || 'admin',
      entityType: 'post',
      entityId: id,
      action: featured ? 'feature' : 'unfeature',
      reason: options?.reason || (featured ? '加精帖子' : '取消加精'),
      detail: {},
    });
    const updated = await this.findOnePublic(id, { id: '00000000-0000-0000-0000-000000000000' }).catch(() => null);
    return updated
      ? { id, isPinned: post.isPinned, isFeatured: post.isFeatured, post: updated }
      : { id, isPinned: post.isPinned, isFeatured: post.isFeatured };
  }

  /** 过期自动取消置顶 */
  async expirePins() {
    await this.dataSource.query(
      `UPDATE posts SET is_pinned = FALSE, pin_expires_at = NULL
       WHERE is_pinned = TRUE AND pin_expires_at IS NOT NULL AND pin_expires_at <= NOW()`,
    );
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
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "authorNickname",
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
    const handleReason = '违规评论已处理';
    await this.dataSource.transaction(async (manager) => {
      await manager.update(PostComment, id, { status: 'hidden' });
      await this.notifyPendingReportersForTarget(manager, 'comment', id, handleReason, '内容已处理');
      await manager.query(
        `UPDATE reports SET status = 'resolved', handled_by = $1, handled_at = NOW(), handle_note = $3
         WHERE target_type = 'comment' AND target_id = $2 AND status = 'pending'`,
        [adminId, id, handleReason],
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
              r.target_id AS "targetId", r.reason, r.status, r.handle_note AS "handleNote",
              r.created_at AS "createdAt", r.handled_at AS "handledAt", r.handled_by AS "handledBy",
              COALESCE(pr.nickname, '未设置昵称') AS "reporterNickname",
              COALESCE(pr2.nickname, '') AS "handlerNickname",
              (SELECT p.title FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postTitle",
              (SELECT LEFT(p.content, 300) FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postContent",
              (SELECT p.status FROM posts p WHERE r.target_type = 'post' AND p.id = r.target_id) AS "postStatus",
              (SELECT LEFT(c.content, 300) FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentContent",
              (SELECT c.post_id FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentPostId",
              (SELECT c.status FROM post_comments c WHERE r.target_type = 'comment' AND c.id = r.target_id) AS "commentStatus",
              (SELECT m.sender_id FROM messages m WHERE r.target_type = 'message' AND m.id = r.target_id) AS "messageSenderId",
              (SELECT m.conversation_id FROM messages m WHERE r.target_type = 'message' AND m.id = r.target_id) AS "messageConversationId",
              (SELECT m.created_at FROM messages m WHERE r.target_type = 'message' AND m.id = r.target_id) AS "messageCreatedAt",
              (SELECT COALESCE(NULLIF(btrim(p3.nickname), ''), '未设置昵称')
               FROM messages m JOIN profiles p3 ON p3.id = m.sender_id
               WHERE r.target_type = 'message' AND m.id = r.target_id) AS "messageSenderNickname",
              (SELECT COALESCE(NULLIF(btrim(p4.nickname), ''), '未设置昵称')
               FROM messages m
               JOIN conversation_participants cp ON cp.conversation_id = m.conversation_id
               JOIN profiles p4 ON p4.id = cp.user_id
               WHERE r.target_type = 'message' AND m.id = r.target_id AND cp.user_id <> m.sender_id
               LIMIT 1) AS "messageRecipientNickname",
              (SELECT sr.score FROM shop_ratings sr WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingScore",
              (SELECT LEFT(sr.review, 1000) FROM shop_ratings sr WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingReview",
              (SELECT sr.status FROM shop_ratings sr WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingStatus",
              (SELECT sr.shop_id FROM shop_ratings sr WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingShopId",
              (SELECT s.name FROM shop_ratings sr JOIN shops s ON s.id = sr.shop_id WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingShopName",
              (SELECT sr.user_id FROM shop_ratings sr WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingUserId",
              (SELECT COALESCE(NULLIF(btrim(p5.nickname), ''), '未设置昵称')
               FROM shop_ratings sr JOIN profiles p5 ON p5.id = sr.user_id
               WHERE r.target_type = 'rating' AND sr.id = r.target_id) AS "ratingUserNickname"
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
    const reason = String(dto.reason || '').trim().slice(0, 500);
    if (dto.status === 'rejected' && !reason) {
      throw new BadRequestException('驳回举报必须填写原因');
    }
    report.status = dto.status as ReportStatus;
    report.handledBy = adminId;
    report.handledAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE reports
         SET status = $2, handled_by = $3, handled_at = NOW(), handle_note = $4
         WHERE id = $1`,
        [id, dto.status, adminId, reason],
      );
      await this.notifyReportReporter(
        manager,
        {
          id: report.id,
          reporterId: report.reporterId,
          targetType: report.targetType,
          targetId: report.targetId,
        },
        dto.status,
        reason,
        dto.status === 'resolved' ? '举报已处理' : '举报已驳回',
      );
    });
    (report as any).handleNote = reason;
    return this.serializeReport(report);
  }

  /** 生成举报处理站内短信（仅发送给举报人，不包含管理员内部备注或其他用户隐私） */
  private async notifyReportReporter(
    manager: any,
    report: { id: number; reporterId: string; targetType: string; targetId: number },
    status: 'resolved' | 'rejected',
    reason: string,
    result: string,
  ) {
    if (!report.reporterId) return;
    const context = await this.resolveReportTargetContext(manager, report);
    const resultText = reason ? `${result}。处理说明：${reason}` : `${result}。`;
    await this.notificationsService.create(
      {
        userId: report.reporterId,
        type: 'report_result',
        title: `举报处理结果：${result}`,
        content: `你提交的举报（${context.relatedLabel}）已有处理结果：${resultText}`,
        relatedType: 'report',
        relatedId: report.id,
        extra: {
          itemType: 'report_result',
          itemTypeLabel: '举报处理',
          status,
          result,
          reason,
          relatedLabel: context.relatedLabel,
          detailPath: context.detailPath,
          detailLabel: context.detailLabel,
          reportId: report.id,
          targetType: report.targetType,
          targetId: report.targetId,
        },
        eventKey: `report_result:${report.id}:${status}`,
      },
      manager,
    );
  }

  private async resolveReportTargetContext(
    manager: any,
    report: { id?: number; targetType: string; targetId: number },
  ) {
    let relatedLabel = `举报 #${report.id || ''}`.trim();
    let detailPath = '';
    let detailLabel = '';
    if (report.targetType === 'post') {
      const rows = await manager.query(`SELECT title, content FROM posts WHERE id = $1 LIMIT 1`, [report.targetId]);
      const title = rows[0]?.title || rows[0]?.content || `帖子 #${report.targetId}`;
      relatedLabel = `帖子「${String(title).slice(0, 30)}」`;
      detailPath = `/pages/community/detail?id=${report.targetId}`;
      detailLabel = '查看帖子';
    } else if (report.targetType === 'comment') {
      const rows = await manager.query(
        `SELECT c.content, c.post_id AS "postId" FROM post_comments c WHERE c.id = $1 LIMIT 1`,
        [report.targetId],
      );
      relatedLabel = `评论「${String(rows[0]?.content || `#${report.targetId}`).slice(0, 30)}」`;
      if (rows[0]?.postId) {
        detailPath = `/pages/community/detail?id=${rows[0].postId}`;
        detailLabel = '查看帖子';
      }
    } else if (report.targetType === 'rating') {
      const rows = await manager.query(
        `SELECT s.name, s.id AS "shopId" FROM shop_ratings sr JOIN shops s ON s.id = sr.shop_id WHERE sr.id = $1 LIMIT 1`,
        [report.targetId],
      );
      relatedLabel = rows[0]?.name ? `评价（店铺：${rows[0].name}）` : `评价 #${report.targetId}`;
      if (rows[0]?.shopId) {
        detailPath = `/pages/detail/detail?id=${rows[0].shopId}`;
        detailLabel = '查看店铺评价';
      }
    } else if (report.targetType === 'message') {
      relatedLabel = '私信消息';
      detailPath = '';
      detailLabel = '';
    }
    return { relatedLabel, detailPath, detailLabel };
  }

  private async notifyPendingReportersForTarget(
    manager: any,
    targetType: string,
    targetId: number,
    reason: string,
    result: string,
  ) {
    const reports = await manager.query(
      `SELECT id, reporter_id AS "reporterId", target_type AS "targetType", target_id AS "targetId"
       FROM reports
       WHERE target_type = $1 AND target_id = $2 AND status = 'pending'`,
      [targetType, targetId],
    );
    for (const report of reports) {
      await this.notifyReportReporter(
        manager,
        {
          id: Number(report.id),
          reporterId: report.reporterId,
          targetType,
          targetId,
        },
        'resolved',
        reason,
        result,
      );
    }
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
             p.board_id AS "boardId", p.board_name_snapshot AS "boardNameSnapshot",
             p.review_note AS "reviewNote", p.reviewed_at AS "reviewedAt",
             b.name AS "boardCurrentName", b.icon AS "boardIcon", b.status AS "boardStatus",
             p.images, p.category, p.is_pinned AS "isPinned", p.is_featured AS "isFeatured",
             p.pin_expires_at AS "pinExpiresAt",
             p.status, p.created_at AS "createdAt", p.updated_at AS "updatedAt",
             COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "authorNickname",
             COALESCE(pr.avatar_url, '') AS "authorAvatarUrl",
             (SELECT COUNT(*)::int FROM post_likes pl WHERE pl.post_id = p.id) AS "likeCount",
             (SELECT COUNT(*)::int FROM post_comments pc
               WHERE pc.post_id = p.id AND pc.status = 'published') AS "commentCount",
             CASE WHEN $1::uuid IS NULL THEN false ELSE EXISTS (
               SELECT 1 FROM post_likes pl3 WHERE pl3.post_id = p.id AND pl3.user_id = $1::uuid
             ) END AS "likedByMe",
             (SELECT s.name FROM shops s JOIN categories c ON c.id = s.category_id
               WHERE s.id = p.shop_id AND s.status = 'published' AND c.status = 'active') AS "shopName",
             EXISTS (SELECT 1 FROM polls v WHERE v.post_id = p.id AND v.status = 'published') AS "hasVote"
             ${adminExtra}
      FROM posts p
      LEFT JOIN profiles pr ON pr.id = p.user_id
      LEFT JOIN post_boards b ON b.id = p.board_id
    `;
  }

  private serializePost(row: any) {
    const authorId = row.authorId || row.userId;
    const authorName = row.authorNickname || row.authorName || '未设置昵称';
    const pinExpiresAt = row.pinExpiresAt || null;
    const pinnedActive =
      Boolean(row.isPinned) &&
      row.status === 'published' &&
      (!pinExpiresAt || new Date(pinExpiresAt).getTime() > Date.now());
    return {
      id: Number(row.id),
      userId: row.userId,
      authorId,
      authorName,
      title: row.title || '',
      content: row.content || '',
      shopId: row.shopId === null || row.shopId === undefined ? null : Number(row.shopId),
      images: Array.isArray(row.images) ? row.images.filter((item: any) => typeof item === 'string' && item) : [],
      category: row.category || 'food',
      isPinned: pinnedActive,
      pinExpiresAt,
      isFeatured: Boolean(row.isFeatured),
      status: row.status,
      reviewNote: row.status === 'pending' || row.status === 'rejected' ? row.reviewNote || '' : '',
      reviewedAt: row.status === 'pending' ? null : row.reviewedAt || null,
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
      // 板块：历史帖子展示发帖时的名称快照，改板块名不影响历史帖子的展示
      board: row.boardId
        ? {
            id: Number(row.boardId),
            name: row.boardNameSnapshot || row.boardCurrentName || '',
            currentName: row.boardCurrentName || row.boardNameSnapshot || '',
            icon: row.boardIcon || 'chat',
            status: row.boardStatus || '',
            isActive: row.boardStatus === 'active',
          }
        : null,
      shop: row.shopName
        ? { id: Number(row.shopId), name: row.shopName }
        : null,
      hasVote: Boolean(row.hasVote),
    };
  }

  private serializeComment(row: any) {
    const authorId = row.authorId || row.userId;
    const authorName = row.authorNickname || row.authorName || '未设置昵称';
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
    let target: Record<string, any>;
    if (row.targetType === 'post') {
      target = {
        type: 'post',
        id: Number(row.targetId),
        title: row.postTitle || '',
        content: row.postContent || '',
        status: row.postStatus || '',
      };
    } else if (row.targetType === 'comment') {
      target = {
        type: 'comment',
        id: Number(row.targetId),
        title: row.commentPostId ? `帖子 #${row.commentPostId} 的评论` : '评论',
        content: row.commentContent || '',
        status: row.commentStatus || '',
        postId: row.commentPostId ? Number(row.commentPostId) : null,
      };
    } else if (row.targetType === 'rating') {
      const score =
        row.ratingScore === null || row.ratingScore === undefined ? null : Number(row.ratingScore);
      target = {
        type: 'rating',
        id: Number(row.targetId),
        title: row.ratingShopName ? `${row.ratingShopName} 的评分` : '店铺评分',
        content:
          row.ratingReview ||
          (score !== null ? `评分 ${score.toFixed(1)} 星（无文字评价）` : '评分内容已删除'),
        status: row.ratingStatus || 'deleted',
        score,
        review: row.ratingReview || '',
        shopId: row.ratingShopId ? Number(row.ratingShopId) : null,
        shopName: row.ratingShopName || '',
        userId: row.ratingUserId || null,
        userNickname: row.ratingUserNickname || '未设置昵称',
      };
    } else {
      target = {
        type: 'message',
        id: Number(row.targetId),
        title: row.messageConversationId ? `会话 #${row.messageConversationId} 的私信` : '私信',
        content: '（私信内容仅双方可见，管理员不可查看）',
        status: row.messageConversationId ? 'published' : 'deleted',
        conversationId: row.messageConversationId ? Number(row.messageConversationId) : null,
        senderId: row.messageSenderId || null,
        senderNickname: row.messageSenderNickname || '未设置昵称',
        recipientNickname: row.messageRecipientNickname || '未设置昵称',
        createdAt: row.messageCreatedAt || null,
      };
    }
    return {
      id: Number(row.id),
      reporterId: row.reporterId,
      reporterNickname: row.reporterNickname || '未设置昵称',
      targetType: row.targetType,
      targetId: Number(row.targetId),
      target,
      reason: row.reason || '',
      status: row.status,
      handleNote: row.handleNote || '',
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
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "authorNickname",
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
    const nickname = await this.accountStatus.requireNickname(userId, action);
    return nickname.slice(0, 50);
  }

  private async assertPublishedPost(postId: number) {
    const post = await this.postRepository.findOne({ where: { id: postId } });
    if (!post || post.status !== 'published') {
      throw new NotFoundException('帖子不存在或已删除');
    }
    return post;
  }

  private normalizeImages(images?: string[] | null): string[] {
    if (!Array.isArray(images)) return [];
    return images
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item && item.length <= 500)
      .slice(0, 9);
  }

  /** 发布帖子后，向粉丝生成站内通知（同一帖子对同一粉丝只通知一次） */
  private async notifyFollowers(authorId: string, authorName: string, title: string, postId: number) {
    const followers = await this.dataSource.query(
      `SELECT follower_id AS "userId" FROM user_follows WHERE following_id = $1`,
      [authorId],
    );
    for (const row of followers) {
      if (!row.userId || row.userId === authorId) continue;
      await this.notificationsService.create({
        userId: row.userId,
        type: 'follow',
        title: '你关注的同学发布了新帖子',
        content: `${authorName} 发布了《${title}》`.slice(0, 300),
        relatedType: 'post',
        relatedId: postId,
        extra: { postId, authorId },
        eventKey: `new_post:${postId}`,
      });
    }
  }

  private async getNicknameOrFallback(userId: string): Promise<string> {
    const rows = await this.dataSource.query(
      `SELECT COALESCE(NULLIF(btrim(nickname), ''), '未设置昵称') AS nickname
       FROM profiles WHERE id = $1 LIMIT 1`,
      [userId],
    );
    return rows[0]?.nickname || '未设置昵称';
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
