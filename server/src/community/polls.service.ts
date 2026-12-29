import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AccountStatusService } from '../accounts/account-status.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../social/notifications.service';
import { CreatePollDto } from './dto/create-poll.dto';
import {
  CreatePollReportDto,
  PollDeleteImpactQueryDto,
  QueryPollReportsDto,
  UpdatePollReportDto,
} from './dto/poll-reports.dto';
import { QueryPollsDto } from './dto/query-community.dto';
import { Poll } from './entities/poll.entity';
import { Post } from './entities/post.entity';
import { VoteOption } from './entities/vote-option.entity';
import { VoteRecord } from './entities/vote-record.entity';

type Viewer = { id: string; role?: string } | null | undefined;

const REASON_LABELS: Record<string, string> = {
  spam: '垃圾广告',
  false_info: '虚假信息',
  violation: '违规内容',
  malicious_inducement: '恶意诱导',
  personal_attack: '人身攻击',
  other: '其他',
};

const TARGET_LABELS: Record<string, string> = {
  poll: '整个投票',
  option: '投票选项',
  post: '所属帖子',
  comment: '投票评论',
};

@Injectable()
export class PollsService {
  constructor(
    @InjectRepository(Poll)
    private readonly pollRepository: Repository<Poll>,
    @InjectRepository(VoteOption)
    private readonly optionRepository: Repository<VoteOption>,
    @InjectRepository(VoteRecord)
    private readonly recordRepository: Repository<VoteRecord>,
    private readonly dataSource: DataSource,
    private readonly accountStatus: AccountStatusService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  /* ───────────────────────── 公开投票接口 ───────────────────────── */

  async listPublic(query: QueryPollsDto, viewer?: Viewer) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
    const params: any[] = [viewer?.id || null];
    let where = `v.status = 'published'`;
    const countParams: any[] = [];
    let countWhere = `v.status = 'published'`;
    if (query.postId) {
      params.push(Number(query.postId));
      where += ` AND v.post_id = $${params.length}`;
      countParams.push(Number(query.postId));
      countWhere += ` AND v.post_id = $${countParams.length}`;
    }
    const rows = await this.dataSource.query(
      `${this.pollSelectSql()}
       WHERE ${where}
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM polls v WHERE ${countWhere}`,
      countParams,
    );
    const total = Number(countRows[0]?.total || 0);
    const list = await this.attachOptions(rows);
    return {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOnePublic(id: number, viewer?: Viewer) {
    const rows = await this.dataSource.query(
      `${this.pollSelectSql()} WHERE v.id = $2 AND v.status = 'published' LIMIT 1`,
      [viewer?.id || null, id],
    );
    if (!rows.length) throw new NotFoundException('投票不存在或已结束');
    const [poll] = await this.attachOptions(rows);
    return poll;
  }

  async create(user: Viewer, dto: CreatePollDto) {
    if (!user) throw new ForbiddenException('请先登录');
    await this.accountStatus.assertCanWrite(user.id, '创建投票');
    await this.accountStatus.requireNickname(user.id, '创建投票');
    const options = this.normalizeOptions(dto.options);
    const saved = await this.dataSource.transaction(async (manager) => {
      let postId: number | null = dto.postId ?? null;
      if (postId !== null) {
        const post = await manager.findOne(Post, { where: { id: Number(postId) } });
        if (!post || post.status !== 'published') {
          throw new NotFoundException('关联帖子不存在或已删除');
        }
        const isAdmin = user.role === 'admin' || user.role === 'super_admin';
        if (post.userId !== user.id && !isAdmin) {
          throw new ForbiddenException('只能为自己的帖子创建投票');
        }
        postId = post.id;
      }
      const poll = manager.create(Poll, {
        postId,
        userId: user.id,
        title: dto.title,
        status: 'published',
      });
      const savedPoll = await manager.save(Poll, poll);
      for (let i = 0; i < options.length; i += 1) {
        await manager.save(
          VoteOption,
          manager.create(VoteOption, {
            pollId: savedPoll.id,
            text: options[i],
            sort: i + 1,
          }),
        );
      }
      return savedPoll;
    });
    return this.findOnePublic(saved.id, { id: user.id, role: user.role });
  }

  async vote(user: Viewer, voteId: number, optionId: number) {
    if (!user) throw new ForbiddenException('请先登录');
    await this.accountStatus.assertCanWrite(user.id, '投票');
    const poll = await this.pollRepository.findOne({ where: { id: voteId } });
    if (!poll || poll.status !== 'published') {
      throw new NotFoundException('投票不存在或已结束');
    }
    const option = await this.optionRepository.findOne({
      where: { id: optionId, pollId: voteId },
    });
    if (!option) throw new NotFoundException('投票选项不存在');

    const existing = await this.recordRepository.findOne({
      where: { pollId: voteId, userId: user.id },
    });
    if (existing) {
      throw new BadRequestException('您已经投过票了，同一用户只能投一次');
    }
    try {
      await this.recordRepository.save(
        this.recordRepository.create({
          pollId: voteId,
          optionId,
          userId: user.id,
        }),
      );
    } catch (error: any) {
      if (error && (error.code === '23505' || error.errno === '23505')) {
        throw new BadRequestException('您已经投过票了，同一用户只能投一次');
      }
      throw error;
    }
    return this.findOnePublic(voteId, { id: user.id, role: user.role });
  }

  /* ───────────────────────── 用户举报投票 ───────────────────────── */

  async createReport(user: Viewer, dto: CreatePollReportDto) {
    if (!user) throw new ForbiddenException('请先登录');
    await this.accountStatus.assertCanWrite(user.id, '举报投票');
    const reasonType = dto.reasonType;
    const reasonText = String(dto.reason || '').trim();
    if (reasonType === 'other' && !reasonText) {
      throw new BadRequestException('请填写举报原因说明');
    }
    if (reasonText.length > 500) {
      throw new BadRequestException('举报说明最多 500 个字符');
    }

    let pollId: number;
    let optionId: number | null = null;
    let targetId = dto.targetId;
    const snapshot: Record<string, any> = {};

    if (dto.targetType === 'poll') {
      if (dto.pollId && Number(dto.pollId) !== Number(dto.targetId)) {
        throw new BadRequestException('举报对象与投票不匹配');
      }
      const rows = await this.dataSource.query(
        `SELECT id, title, status, post_id AS "postId" FROM polls WHERE id = $1 LIMIT 1`,
        [dto.targetId],
      );
      const poll = rows[0];
      if (!poll || poll.status !== 'published') {
        throw new NotFoundException('举报的投票不存在或已结束');
      }
      pollId = Number(poll.id);
      targetId = pollId;
      snapshot.pollId = pollId;
      snapshot.pollTitle = poll.title;
      snapshot.pollStatus = poll.status;
      snapshot.postId = poll.postId ? Number(poll.postId) : null;
      if (poll.postId) {
        const postRows = await this.dataSource.query(`SELECT title FROM posts WHERE id = $1 LIMIT 1`, [poll.postId]);
        snapshot.postTitle = postRows[0]?.title || '';
      }
    } else if (dto.targetType === 'option') {
      const rows = await this.dataSource.query(
        `SELECT o.id, o.poll_id AS "pollId", o.text, p.title AS "pollTitle", p.status AS "pollStatus", p.post_id AS "postId"
         FROM poll_options o JOIN polls p ON p.id = o.poll_id
         WHERE o.id = $1 LIMIT 1`,
        [dto.targetId],
      );
      const option = rows[0];
      if (!option || option.pollStatus !== 'published') {
        throw new NotFoundException('举报的投票选项不存在或已结束');
      }
      if (dto.pollId && Number(dto.pollId) !== Number(option.pollId)) {
        throw new BadRequestException('举报选项与投票不匹配');
      }
      pollId = Number(option.pollId);
      optionId = Number(option.id);
      targetId = optionId;
      snapshot.pollId = pollId;
      snapshot.pollTitle = option.pollTitle;
      snapshot.pollStatus = option.pollStatus;
      snapshot.optionId = optionId;
      snapshot.optionText = option.text || '';
      snapshot.postId = option.postId ? Number(option.postId) : null;
      if (option.postId) {
        const postRows = await this.dataSource.query(`SELECT title FROM posts WHERE id = $1 LIMIT 1`, [option.postId]);
        snapshot.postTitle = postRows[0]?.title || '';
      }
    } else if (dto.targetType === 'post') {
      const postRows = await this.dataSource.query(
        `SELECT id, title, status FROM posts WHERE id = $1 LIMIT 1`,
        [dto.targetId],
      );
      const post = postRows[0];
      if (!post || post.status !== 'published') {
        throw new NotFoundException('举报的所属帖子不存在或已删除');
      }
      let pollRows: any[];
      if (dto.pollId) {
        pollRows = await this.dataSource.query(
          `SELECT id, title, status FROM polls WHERE id = $1 AND post_id = $2 AND status = 'published' LIMIT 1`,
          [dto.pollId, post.id],
        );
      } else {
        pollRows = await this.dataSource.query(
          `SELECT id, title, status FROM polls WHERE post_id = $1 AND status = 'published' ORDER BY id DESC LIMIT 1`,
          [post.id],
        );
      }
      const poll = pollRows[0];
      if (!poll) {
        throw new NotFoundException('该帖子未关联进行中的投票');
      }
      pollId = Number(poll.id);
      targetId = Number(post.id);
      snapshot.pollId = pollId;
      snapshot.pollTitle = poll.title;
      snapshot.pollStatus = poll.status;
      snapshot.postId = Number(post.id);
      snapshot.postTitle = post.title;
    } else {
      const commentRows = await this.dataSource.query(
        `SELECT c.id, c.content, c.status, c.post_id AS "postId", p.title AS "postTitle", p.status AS "postStatus"
         FROM post_comments c JOIN posts p ON p.id = c.post_id
         WHERE c.id = $1 LIMIT 1`,
        [dto.targetId],
      );
      const comment = commentRows[0];
      if (!comment || comment.status !== 'published' || comment.postStatus !== 'published') {
        throw new NotFoundException('举报的投票评论不存在或已删除');
      }
      let pollRows: any[];
      if (dto.pollId) {
        pollRows = await this.dataSource.query(
          `SELECT id, title, status FROM polls WHERE id = $1 AND post_id = $2 AND status = 'published' LIMIT 1`,
          [dto.pollId, comment.postId],
        );
      } else {
        pollRows = await this.dataSource.query(
          `SELECT id, title, status FROM polls WHERE post_id = $1 AND status = 'published' ORDER BY id DESC LIMIT 1`,
          [comment.postId],
        );
      }
      const poll = pollRows[0];
      if (!poll) {
        throw new NotFoundException('该评论未关联进行中的投票');
      }
      pollId = Number(poll.id);
      targetId = Number(comment.id);
      snapshot.pollId = pollId;
      snapshot.pollTitle = poll.title;
      snapshot.pollStatus = poll.status;
      snapshot.postId = Number(comment.postId);
      snapshot.postTitle = comment.postTitle || '';
      snapshot.commentId = Number(comment.id);
      snapshot.commentContent = String(comment.content || '').slice(0, 300);
    }

    const duplicate = await this.dataSource.query(
      `SELECT id FROM poll_reports
       WHERE reporter_id = $1 AND target_type = $2 AND target_id = $3
         AND status IN ('pending', 'accepted') LIMIT 1`,
      [user.id, dto.targetType, targetId],
    );
    if (duplicate.length) {
      throw new ConflictException('你已提交过该对象的举报，请等待管理员处理');
    }

    let inserted: any[];
    try {
      inserted = await this.dataSource.query(
        `INSERT INTO poll_reports
           (poll_id, option_id, target_type, target_id, reporter_id, reason_type, reason, status, target_snapshot)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8::jsonb)
         RETURNING id, poll_id AS "pollId", option_id AS "optionId", target_type AS "targetType",
                   target_id AS "targetId", reporter_id AS "reporterId", reason_type AS "reasonType",
                   reason, status, created_at AS "createdAt"`,
        [pollId, optionId, dto.targetType, targetId, user.id, reasonType, reasonText, JSON.stringify(snapshot)],
      );
    } catch (error: any) {
      if (error && (error.code === '23505' || error.errno === '23505')) {
        throw new ConflictException('你已提交过该对象的举报，请等待管理员处理');
      }
      throw error;
    }
    const row = inserted[0];
    return {
      ...this.serializeReportRow(row),
      targetLabel: this.buildTargetLabel(snapshot, dto.targetType, { targetId, optionId }),
      reasonLabel: REASON_LABELS[reasonType] || reasonType,
    };
  }

  async listMyReports(userId: string, pollId?: number) {
    const params: any[] = [userId];
    let where = `r.reporter_id = $1`;
    if (pollId) {
      params.push(Number(pollId));
      where += ` AND COALESCE(r.poll_id, NULLIF(r.target_snapshot->>'pollId', '')::int) = $2`;
    }
    const rows = await this.dataSource.query(
      `SELECT r.id, r.poll_id AS "pollId", r.option_id AS "optionId", r.target_type AS "targetType",
              r.target_id AS "targetId", r.reason_type AS "reasonType", r.reason, r.status,
              r.handle_note AS "handleNote", r.handled_at AS "handledAt",
              r.target_snapshot AS "targetSnapshot", r.created_at AS "createdAt",
              COALESCE(p.title, r.target_snapshot->>'pollTitle', '') AS "pollTitle"
       FROM poll_reports r
       LEFT JOIN polls p ON p.id = r.poll_id
       WHERE ${where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 100`,
      params,
    );
    return rows.map((row: any) => {
      const snapshot = this.parseSnapshot(row.targetSnapshot);
      return {
        ...this.serializeReportRow(row),
        targetSnapshot: snapshot,
        pollTitle: row.pollTitle || snapshot.pollTitle || '',
        targetLabel: this.buildTargetLabel(snapshot, row.targetType, {
          targetId: Number(row.targetId),
          optionId: row.optionId === null || row.optionId === undefined ? null : Number(row.optionId),
        }),
        reasonLabel: REASON_LABELS[row.reasonType] || row.reasonType,
      };
    });
  }

  /* ───────────────────────── 管理后台：举报列表与处理 ───────────────────────── */

  async adminListPollReports(query: QueryPollReportsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(query.pageSize) || 10));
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
    if (query.pollId) {
      params.push(Number(query.pollId));
      conditions.push(`COALESCE(r.poll_id, NULLIF(r.target_snapshot->>'pollId', '')::int) = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      const idx = params.length;
      conditions.push(
        `(COALESCE(p.title, r.target_snapshot->>'pollTitle', '') ILIKE $${idx}
          OR COALESCE(o.text, r.target_snapshot->>'optionText', '') ILIKE $${idx}
          OR COALESCE(post.title, r.target_snapshot->>'postTitle', '') ILIKE $${idx}
          OR COALESCE(c.content, r.target_snapshot->>'commentContent', '') ILIKE $${idx}
          OR r.reason ILIKE $${idx}
          OR COALESCE(rep.nickname, '') ILIKE $${idx})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT r.id, r.poll_id AS "livePollId", r.option_id AS "liveOptionId",
              r.target_type AS "targetType", r.target_id AS "targetId",
              r.reporter_id AS "reporterId", r.reason_type AS "reasonType", r.reason,
              r.status, r.handle_note AS "handleNote",
              r.handled_by AS "handledBy", r.handled_at AS "handledAt",
              r.target_snapshot AS "targetSnapshot",
              r.created_at AS "createdAt", r.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(rep.nickname), ''), '未设置昵称') AS "reporterNickname",
              COALESCE(NULLIF(btrim(han.nickname), ''), '') AS "handlerNickname",
              p.id AS "pollId", p.title AS "pollTitle", p.status AS "pollStatus",
              p.post_id AS "pollPostId",
              o.id AS "optionId", o.text AS "optionText",
              post.id AS "postId", post.title AS "postTitle", post.status AS "postStatus",
              c.id AS "commentId", LEFT(c.content, 300) AS "commentContent", c.post_id AS "commentPostId"
       FROM poll_reports r
       LEFT JOIN profiles rep ON rep.id = r.reporter_id
       LEFT JOIN profiles han ON han.id = r.handled_by
       LEFT JOIN polls p ON p.id = r.poll_id
       LEFT JOIN poll_options o ON o.id = r.option_id
       LEFT JOIN posts post ON post.id = COALESCE(
         p.post_id,
         NULLIF(r.target_snapshot->>'postId', '')::int
       )
       LEFT JOIN post_comments c ON r.target_type = 'comment' AND c.id = r.target_id
       ${where}
       ORDER BY CASE r.status WHEN 'pending' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END,
                r.created_at DESC, r.id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total
       FROM poll_reports r
       LEFT JOIN polls p ON p.id = r.poll_id
       LEFT JOIN poll_options o ON o.id = r.option_id
       LEFT JOIN posts post ON post.id = COALESCE(p.post_id, NULLIF(r.target_snapshot->>'postId', '')::int)
       LEFT JOIN post_comments c ON r.target_type = 'comment' AND c.id = r.target_id
       LEFT JOIN profiles rep ON rep.id = r.reporter_id
       ${where}`,
      params,
    );
    const total = Number(countRows[0]?.total || 0);

    const livePollIds = Array.from(
      new Set(
        rows
          .map((row: any) => (row.pollId ? Number(row.pollId) : null))
          .filter((id: number | null): id is number => id !== null),
      ),
    );
    const optionsByPoll = new Map<number, any[]>();
    if (livePollIds.length) {
      const optionRows = await this.dataSource.query(
        `SELECT o.id, o.poll_id AS "pollId", o.text, o.sort,
                COUNT(v.id)::int AS "count"
         FROM poll_options o
         LEFT JOIN poll_votes v ON v.option_id = o.id
         WHERE o.poll_id = ANY($1::int[])
         GROUP BY o.id, o.poll_id, o.text, o.sort
         ORDER BY o.poll_id ASC, o.sort ASC, o.id ASC`,
        [livePollIds],
      );
      for (const option of optionRows) {
        const pid = Number(option.pollId);
        if (!optionsByPoll.has(pid)) optionsByPoll.set(pid, []);
        optionsByPoll.get(pid)!.push({
          id: Number(option.id),
          text: option.text || '',
          sort: Number(option.sort || 0),
          count: Number(option.count || 0),
        });
      }
    }

    return {
      list: rows.map((row: any) => this.serializeAdminReport(row, optionsByPoll)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async updatePollReportStatus(adminId: string, id: number, dto: UpdatePollReportDto) {
    const rows = await this.dataSource.query(
      `SELECT r.id, r.poll_id AS "pollId", r.option_id AS "optionId", r.target_type AS "targetType",
              r.target_id AS "targetId", r.reporter_id AS "reporterId", r.reason_type AS "reasonType",
              r.reason, r.status, r.target_snapshot AS "targetSnapshot"
       FROM poll_reports r WHERE r.id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('举报记录不存在');
    const report = rows[0];
    if (!['pending', 'accepted'].includes(report.status)) {
      throw new BadRequestException('该举报已处理，无法重复操作');
    }
    const note = String(dto.reason || '').trim().slice(0, 500);
    if (dto.status === 'rejected' && !note) {
      throw new BadRequestException('驳回举报必须填写原因');
    }
    const now = new Date();
    const result = dto.status === 'accepted' ? '举报已受理' : '举报已驳回';
    let resolvedCount = 0;
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE poll_reports
         SET status = $2, handle_note = $3, handled_by = $4,
             handled_at = COALESCE(handled_at, NOW()), updated_at = NOW()
         WHERE id = $1`,
        [id, dto.status, note, adminId],
      );
      await this.notifyPollReport(manager, this.normalizeReportContext(report), {
        status: dto.status,
        result,
        reason: note,
        eventSuffix: dto.status,
        handledAt: now,
      });
      resolvedCount = 1;
    });
    await this.auditService.logOperation({
      adminId,
      action: dto.status === 'accepted' ? 'poll_report_accept' : 'poll_report_reject',
      targetType: 'poll_report',
      targetId: id,
      reason: note || (dto.status === 'accepted' ? '受理投票举报' : '驳回投票举报'),
    });
    return {
      id,
      status: dto.status,
      handleNote: note,
      handledAt: now,
      notifiedReports: resolvedCount,
    };
  }

  async hidePoll(adminId: string, pollId: number, reasonInput?: string) {
    const reason = String(reasonInput || '').trim().slice(0, 500);
    if (!reason) throw new BadRequestException('隐藏投票必须填写原因');
    const polls = await this.dataSource.query(`SELECT id, title, status FROM polls WHERE id = $1 LIMIT 1`, [pollId]);
    if (!polls.length) throw new NotFoundException('投票不存在');
    const now = new Date();
    let resolvedReports = 0;
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`UPDATE polls SET status = 'hidden', updated_at = NOW() WHERE id = $1`, [pollId]);
      const reports = await this.getActiveReportsForPoll(manager, pollId);
      for (const report of reports) {
        await this.resolveReportAndNotify(manager, report, {
          status: 'resolved',
          result: '投票已隐藏',
          reason,
          eventSuffix: 'poll_hidden',
          handledBy: adminId,
          handledAt: now,
          detailPath: '/pages/votes/index',
          detailLabel: '查看投票列表',
        });
        resolvedReports += 1;
      }
    });
    await this.auditService.logOperation({
      adminId,
      action: 'poll_hide',
      targetType: 'poll',
      targetId: pollId,
      reason,
    });
    return { id: pollId, status: 'hidden', resolvedReports, notifiedReports: resolvedReports };
  }

  async restorePoll(adminId: string, pollId: number, reasonInput?: string) {
    const reason = String(reasonInput || '').trim().slice(0, 500) || '恢复投票展示';
    const polls = await this.dataSource.query(`SELECT id, title, status FROM polls WHERE id = $1 LIMIT 1`, [pollId]);
    if (!polls.length) throw new NotFoundException('投票不存在');
    await this.dataSource.query(`UPDATE polls SET status = 'published', updated_at = NOW() WHERE id = $1`, [pollId]);
    await this.auditService.logOperation({
      adminId,
      action: 'poll_restore',
      targetType: 'poll',
      targetId: pollId,
      reason,
    });
    return { id: pollId, status: 'published' };
  }

  async deletePoll(adminId: string, pollId: number, reasonInput: string, confirm?: boolean) {
    if (confirm !== true) throw new BadRequestException('删除投票需要二次确认');
    const reason = String(reasonInput || '').trim().slice(0, 500);
    if (!reason) throw new BadRequestException('删除投票必须填写原因');
    const polls = await this.dataSource.query(`SELECT id, title, post_id AS "postId" FROM polls WHERE id = $1 LIMIT 1`, [pollId]);
    if (!polls.length) throw new NotFoundException('投票不存在');
    const now = new Date();
    let resolvedReports = 0;
    await this.dataSource.transaction(async (manager) => {
      const reports = await this.getActiveReportsForPoll(manager, pollId);
      for (const report of reports) {
        await this.resolveReportAndNotify(manager, report, {
          status: 'resolved',
          result: '投票已删除',
          reason,
          eventSuffix: 'poll_deleted',
          handledBy: adminId,
          handledAt: now,
          detailPath: '/pages/votes/index',
          detailLabel: '查看投票列表',
        });
        resolvedReports += 1;
      }
      await manager.query(`DELETE FROM poll_votes WHERE poll_id = $1`, [pollId]);
      await manager.query(`DELETE FROM poll_options WHERE poll_id = $1`, [pollId]);
      await manager.query(`DELETE FROM polls WHERE id = $1`, [pollId]);
    });
    await this.auditService.logOperation({
      adminId,
      action: 'poll_delete',
      targetType: 'poll',
      targetId: pollId,
      reason,
    });
    return { id: pollId, deleted: true, resolvedReports, notifiedReports: resolvedReports };
  }

  async deletePollOption(
    adminId: string,
    pollId: number,
    optionId: number,
    reasonInput: string,
    confirm?: boolean,
  ) {
    if (confirm !== true) throw new BadRequestException('删除投票选项需要二次确认');
    const reason = String(reasonInput || '').trim().slice(0, 500);
    if (!reason) throw new BadRequestException('删除投票选项必须填写原因');
    const pollRows = await this.dataSource.query(
      `SELECT id, title, status FROM polls WHERE id = $1 LIMIT 1`,
      [pollId],
    );
    if (!pollRows.length) throw new NotFoundException('投票不存在');
    const optionRows = await this.dataSource.query(
      `SELECT id, poll_id AS "pollId", text FROM poll_options WHERE id = $1 AND poll_id = $2 LIMIT 1`,
      [optionId, pollId],
    );
    if (!optionRows.length) throw new NotFoundException('投票选项不存在');
    const option = optionRows[0];
    const poll = pollRows[0];
    const now = new Date();
    const detailPath =
      poll.status === 'published' ? `/pages/votes/detail?id=${pollId}` : '/pages/votes/index';
    const detailLabel = poll.status === 'published' ? '查看投票' : '查看投票列表';
    let resolvedReports = 0;
    await this.dataSource.transaction(async (manager) => {
      const reports = await manager.query(
        `SELECT r.id, r.poll_id AS "pollId", r.option_id AS "optionId", r.target_type AS "targetType",
                r.target_id AS "targetId", r.reporter_id AS "reporterId", r.reason_type AS "reasonType",
                r.reason, r.status, r.target_snapshot AS "targetSnapshot"
         FROM poll_reports r
         WHERE r.status IN ('pending', 'accepted')
           AND COALESCE(r.poll_id, NULLIF(r.target_snapshot->>'pollId', '')::int) = $1
           AND (r.option_id = $2 OR (r.target_type = 'option' AND r.target_id = $2))`,
        [pollId, optionId],
      );
      for (const report of reports) {
        const ctx = this.normalizeReportContext(report);
        if (!ctx.targetSnapshot.optionText) ctx.targetSnapshot.optionText = option.text || '';
        if (!ctx.targetSnapshot.pollTitle) ctx.targetSnapshot.pollTitle = poll.title || '';
        await this.resolveReportAndNotify(manager, ctx, {
          status: 'resolved',
          result: '投票选项已删除',
          reason,
          eventSuffix: 'option_deleted',
          handledBy: adminId,
          handledAt: now,
          detailPath,
          detailLabel,
        });
        resolvedReports += 1;
      }
      await manager.query(`DELETE FROM poll_votes WHERE poll_id = $1 AND option_id = $2`, [pollId, optionId]);
      await manager.query(`DELETE FROM poll_options WHERE id = $1 AND poll_id = $2`, [optionId, pollId]);
    });
    await this.auditService.logOperation({
      adminId,
      action: 'poll_option_delete',
      targetType: 'poll_option',
      targetId: optionId,
      reason,
    });
    return { pollId, optionId, deleted: true, resolvedReports, notifiedReports: resolvedReports };
  }

  async deletePollPost(adminId: string, pollId: number, reasonInput: string, confirm?: boolean) {
    if (confirm !== true) throw new BadRequestException('删除所属帖子需要二次确认');
    const reason = String(reasonInput || '').trim().slice(0, 500);
    if (!reason) throw new BadRequestException('删除所属帖子必须填写原因');
    const pollRows = await this.dataSource.query(
      `SELECT id, title, post_id AS "postId" FROM polls WHERE id = $1 LIMIT 1`,
      [pollId],
    );
    if (!pollRows.length) throw new NotFoundException('投票不存在');
    const poll = pollRows[0];
    if (!poll.postId) throw new BadRequestException('该投票未关联帖子');
    const postRows = await this.dataSource.query(
      `SELECT id, title, status FROM posts WHERE id = $1 LIMIT 1`,
      [poll.postId],
    );
    if (!postRows.length) throw new NotFoundException('关联帖子不存在');
    const post = postRows[0];
    const now = new Date();
    let resolvedReports = 0;
    await this.dataSource.transaction(async (manager) => {
      const reports = await this.getActiveReportsForPoll(manager, pollId);
      for (const report of reports) {
        await this.resolveReportAndNotify(manager, report, {
          status: 'resolved',
          result: '所属帖子已删除',
          reason,
          eventSuffix: 'post_deleted',
          handledBy: adminId,
          handledAt: now,
          detailPath: '/pages/community/index',
          detailLabel: '查看社区',
        });
        resolvedReports += 1;
      }
      // 与社区帖子管理保持一致：删除操作将帖子置为隐藏，不物理删除帖子、评论与投票历史数据
      await manager.query(
        `UPDATE posts SET status = 'hidden', is_pinned = FALSE, pin_expires_at = NULL, updated_at = NOW()
         WHERE id = $1`,
        [post.id],
      );
      await manager.query(`UPDATE polls SET status = 'hidden', updated_at = NOW() WHERE post_id = $1`, [post.id]);
    });
    await this.auditService.logOperation({
      adminId,
      action: 'poll_post_delete',
      targetType: 'post',
      targetId: post.id,
      reason,
    });
    return {
      pollId,
      postId: Number(post.id),
      deleted: true,
      status: 'hidden',
      resolvedReports,
      notifiedReports: resolvedReports,
    };
  }

  async getDeleteImpact(query: PollDeleteImpactQueryDto) {
    if (query.targetType === 'poll') {
      if (!query.pollId) throw new BadRequestException('缺少 pollId');
      const rows = await this.dataSource.query(
        `SELECT p.id, p.title, p.status, p.post_id AS "postId",
                po.title AS "postTitle", po.status AS "postStatus"
         FROM polls p LEFT JOIN posts po ON po.id = p.post_id
         WHERE p.id = $1 LIMIT 1`,
        [query.pollId],
      );
      if (!rows.length) throw new NotFoundException('投票不存在');
      const poll = rows[0];
      const counts = await this.dataSource.query(
        `SELECT
           (SELECT COUNT(*)::int FROM poll_options WHERE poll_id = $1) AS options,
           (SELECT COUNT(*)::int FROM poll_votes WHERE poll_id = $1) AS votes,
           (SELECT COUNT(*)::int FROM poll_reports
             WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $1
               AND status IN ('pending', 'accepted')) AS "pendingReports",
           (SELECT COUNT(*)::int FROM poll_reports
             WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $1) AS "totalReports"`,
        [query.pollId],
      );
      return {
        targetType: 'poll',
        target: {
          pollId: Number(poll.id),
          pollTitle: poll.title || '',
          pollStatus: poll.status,
          postId: poll.postId ? Number(poll.postId) : null,
          postTitle: poll.postTitle || '',
          postStatus: poll.postStatus || null,
        },
        counts: {
          options: Number(counts[0]?.options || 0),
          votes: Number(counts[0]?.votes || 0),
          pendingReports: Number(counts[0]?.pendingReports || 0),
          totalReports: Number(counts[0]?.totalReports || 0),
          posts: 0,
          comments: 0,
        },
        canDelete: true,
        note: '删除后将同步删除该投票的选项与全部投票记录，并将关联待处理举报标记为已处理、通知举报人；不会删除所属帖子、帖子评论与店铺评价数据。',
      };
    }
    if (query.targetType === 'option') {
      if (!query.pollId || !query.optionId) throw new BadRequestException('缺少 pollId 或 optionId');
      const rows = await this.dataSource.query(
        `SELECT o.id, o.text, p.id AS "pollId", p.title AS "pollTitle", p.status AS "pollStatus"
         FROM poll_options o JOIN polls p ON p.id = o.poll_id
         WHERE o.id = $1 AND o.poll_id = $2 LIMIT 1`,
        [query.optionId, query.pollId],
      );
      if (!rows.length) throw new NotFoundException('投票选项不存在');
      const option = rows[0];
      const counts = await this.dataSource.query(
        `SELECT
           (SELECT COUNT(*)::int FROM poll_votes WHERE poll_id = $1 AND option_id = $2) AS votes,
           (SELECT COUNT(*)::int FROM poll_reports
             WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $1
               AND status IN ('pending', 'accepted')
               AND (option_id = $2 OR (target_type = 'option' AND target_id = $2))) AS "pendingReports",
           (SELECT COUNT(*)::int FROM poll_reports
             WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $1
               AND (option_id = $2 OR (target_type = 'option' AND target_id = $2))) AS "totalReports"`,
        [query.pollId, query.optionId],
      );
      return {
        targetType: 'option',
        target: {
          pollId: Number(option.pollId),
          pollTitle: option.pollTitle || '',
          pollStatus: option.pollStatus,
          optionId: Number(option.id),
          optionText: option.text || '',
        },
        counts: {
          options: 1,
          votes: Number(counts[0]?.votes || 0),
          pendingReports: Number(counts[0]?.pendingReports || 0),
          totalReports: Number(counts[0]?.totalReports || 0),
          posts: 0,
          comments: 0,
        },
        canDelete: true,
        note: '删除该选项将同步删除该选项对应的投票记录，并将针对该选项的待处理举报标记为已处理、通知举报人；不会删除投票本身、其他选项与所属帖子。',
      };
    }
    if (!query.pollId) throw new BadRequestException('缺少 pollId');
    const polls = await this.dataSource.query(
      `SELECT p.id, p.title, p.status, p.post_id AS "postId"
       FROM polls p WHERE p.id = $1 LIMIT 1`,
      [query.pollId],
    );
    if (!polls.length) throw new NotFoundException('投票不存在');
    const poll = polls[0];
    if (!poll.postId) throw new BadRequestException('该投票未关联帖子');
    const posts = await this.dataSource.query(
      `SELECT id, title, status FROM posts WHERE id = $1 LIMIT 1`,
      [poll.postId],
    );
    if (!posts.length) throw new NotFoundException('关联帖子不存在');
    const post = posts[0];
    const counts = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM post_comments WHERE post_id = $1) AS comments,
         (SELECT COUNT(*)::int FROM polls WHERE post_id = $1) AS polls,
         (SELECT COUNT(*)::int FROM poll_reports
           WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $2
             AND status IN ('pending', 'accepted')) AS "pendingReports",
         (SELECT COUNT(*)::int FROM poll_reports
           WHERE COALESCE(poll_id, NULLIF(target_snapshot->>'pollId', '')::int) = $2) AS "totalReports"`,
      [post.id, poll.id],
    );
    return {
      targetType: 'post',
      target: {
        pollId: Number(poll.id),
        pollTitle: poll.title || '',
        pollStatus: poll.status,
        postId: Number(post.id),
        postTitle: post.title || '',
        postStatus: post.status,
      },
      counts: {
        options: 0,
        votes: 0,
        pendingReports: Number(counts[0]?.pendingReports || 0),
        totalReports: Number(counts[0]?.totalReports || 0),
        posts: 1,
        comments: Number(counts[0]?.comments || 0),
        polls: Number(counts[0]?.polls || 0),
      },
      canDelete: true,
      note: '将下架所属帖子并隐藏关联投票，帖子、评论与投票记录不会被物理删除；关联待处理举报将统一标记为已处理并通知举报人。',
    };
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private pollSelectSql() {
    return `
      SELECT v.id, v.post_id AS "postId", v.user_id AS "userId", v.title, v.status,
             v.created_at AS "createdAt", v.updated_at AS "updatedAt",
             COALESCE(pr.nickname, '未设置昵称') AS "authorNickname",
             COALESCE(pr.avatar_url, '') AS "authorAvatarUrl",
             po.title AS "postTitle", po.status AS "postStatus",
             (SELECT COUNT(*)::int FROM poll_votes vr WHERE vr.poll_id = v.id) AS "totalVotes",
             (SELECT vr.option_id FROM poll_votes vr
               WHERE vr.poll_id = v.id AND vr.user_id = $1::uuid LIMIT 1) AS "myOptionId"
      FROM polls v
      LEFT JOIN profiles pr ON pr.id = v.user_id
      LEFT JOIN posts po ON po.id = v.post_id
    `;
  }

  private async attachOptions(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((row) => Number(row.id));
    const optionRows = await this.dataSource.query(
      `SELECT o.id, o.poll_id AS "pollId", o.text, o.sort,
              COUNT(vr.id)::int AS "count"
       FROM poll_options o
       LEFT JOIN poll_votes vr ON vr.option_id = o.id
       WHERE o.poll_id = ANY($1::int[])
       GROUP BY o.id, o.poll_id, o.text, o.sort
       ORDER BY o.poll_id ASC, o.sort ASC, o.id ASC`,
      [ids],
    );
    const optionMap = new Map<number, any[]>();
    for (const option of optionRows) {
      const voteId = Number(option.pollId);
      if (!optionMap.has(voteId)) optionMap.set(voteId, []);
      optionMap.get(voteId)!.push(option);
    }
    return rows.map((row) => {
      const totalVotes = Number(row.totalVotes || 0);
      const myOptionId =
        row.myOptionId === null || row.myOptionId === undefined ? null : Number(row.myOptionId);
      const options = (optionMap.get(Number(row.id)) || []).map((option) => {
        const count = Number(option.count || 0);
        return {
          id: Number(option.id),
          voteId: Number(option.pollId),
          pollId: Number(option.pollId),
          text: option.text || '',
          sort: Number(option.sort || 0),
          count,
          percentage: totalVotes > 0 ? Math.round((count / totalVotes) * 1000) / 10 : 0,
        };
      });
      const postId = row.postId === null || row.postId === undefined ? null : Number(row.postId);
      return {
        id: Number(row.id),
        postId,
        post: postId
          ? { id: postId, title: row.postTitle || '', status: row.postStatus || '' }
          : null,
        userId: row.userId,
        title: row.title || '',
        status: row.status,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        author: {
          id: row.userId,
          nickname: row.authorNickname || '未设置昵称',
          avatarUrl: row.authorAvatarUrl || '',
        },
        totalVotes,
        myOptionId,
        hasVoted: myOptionId !== null,
        options,
      };
    });
  }

  private normalizeOptions(raw: unknown): string[] {
    if (!Array.isArray(raw)) throw new BadRequestException('投票选项必须为数组');
    if (raw.length < 2) throw new BadRequestException('投票至少需要 2 个选项');
    if (raw.length > 10) throw new BadRequestException('投票最多支持 10 个选项');
    const options = raw.map((item: any) => {
      const value =
        typeof item === 'string'
          ? item
          : item && typeof item === 'object'
            ? item.text ?? item.label ?? ''
            : '';
      return String(value).trim();
    });
    for (const item of options) {
      if (!item) throw new BadRequestException('投票选项不能为空');
      if (item.length > 200) throw new BadRequestException('每个投票选项最多 200 个字');
    }
    return options;
  }

  private parseSnapshot(value: any): Record<string, any> {
    if (value && typeof value === 'object') return value;
    if (typeof value === 'string' && value.trim()) {
      try {
        return JSON.parse(value);
      } catch {
        return {};
      }
    }
    return {};
  }

  private buildTargetLabel(
    snapshot: Record<string, any>,
    targetType: string,
    fallback: { targetId: number; optionId?: number | null },
  ) {
    const pollTitle = snapshot.pollTitle || `投票 #${snapshot.pollId || ''}`.trim();
    if (targetType === 'poll') return `投票「${pollTitle}」`;
    if (targetType === 'option') {
      return `投票「${pollTitle}」的选项「${snapshot.optionText || `选项 #${fallback.optionId || fallback.targetId}`}」`;
    }
    if (targetType === 'post') {
      return `帖子「${snapshot.postTitle || `#${fallback.targetId}`}」`;
    }
    return `投票评论「${String(snapshot.commentContent || `#${fallback.targetId}`).slice(0, 30)}」`;
  }

  private serializeReportRow(row: any) {
    return {
      id: Number(row.id),
      pollId: row.pollId === null || row.pollId === undefined ? null : Number(row.pollId),
      optionId: row.optionId === null || row.optionId === undefined ? null : Number(row.optionId),
      targetType: row.targetType,
      targetId: Number(row.targetId),
      reporterId: row.reporterId,
      reasonType: row.reasonType,
      reason: row.reason || '',
      status: row.status,
      handleNote: row.handleNote || '',
      handledAt: row.handledAt || null,
      createdAt: row.createdAt || null,
    };
  }

  private serializeAdminReport(row: any, optionsByPoll: Map<number, any[]>) {
    const snapshot = this.parseSnapshot(row.targetSnapshot);
    const livePollId = row.pollId === null || row.pollId === undefined ? null : Number(row.pollId);
    const effectivePollId = livePollId ?? (snapshot.pollId ? Number(snapshot.pollId) : null);
    const pollTitle = row.pollTitle || snapshot.pollTitle || '';
    const pollStatus = livePollId ? row.pollStatus : 'deleted';
    const postId =
      row.postId !== null && row.postId !== undefined
        ? Number(row.postId)
        : snapshot.postId
          ? Number(snapshot.postId)
          : null;
    const postTitle = row.postTitle || snapshot.postTitle || '';
    const optionId =
      row.optionId !== null && row.optionId !== undefined
        ? Number(row.optionId)
        : snapshot.optionId
          ? Number(snapshot.optionId)
          : null;
    const optionText = row.optionText || snapshot.optionText || '';
    const targetLabel =
      row.targetType === 'poll'
        ? `投票「${pollTitle || `#${effectivePollId || row.targetId}`}」`
        : row.targetType === 'option'
          ? `投票「${pollTitle}」的选项「${optionText || `#${row.targetId}`}」`
          : row.targetType === 'post'
            ? `帖子「${postTitle || `#${row.targetId}`}」`
            : `投票评论「${String(row.commentContent || snapshot.commentContent || `#${row.targetId}`).slice(0, 30)}」`;
    return {
      id: Number(row.id),
      pollId: effectivePollId,
      optionId,
      targetType: row.targetType,
      targetId: Number(row.targetId),
      targetLabel,
      reasonType: row.reasonType,
      reasonLabel: REASON_LABELS[row.reasonType] || row.reasonType,
      reason: row.reason || '',
      status: row.status,
      handleNote: row.handleNote || '',
      handledBy: row.handledBy || null,
      handlerNickname: row.handlerNickname || '',
      handledAt: row.handledAt || null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      reporter: {
        id: row.reporterId,
        nickname: row.reporterNickname || '未设置昵称',
      },
      poll: effectivePollId
        ? {
            id: effectivePollId,
            title: pollTitle,
            status: pollStatus,
            deleted: !livePollId,
            postId: row.pollPostId ? Number(row.pollPostId) : postId,
            options: livePollId ? optionsByPoll.get(livePollId) || [] : [],
          }
        : null,
      post: postId
        ? {
            id: postId,
            title: postTitle,
            status: row.postStatus || snapshot.postStatus || '',
          }
        : null,
      target: {
        type: row.targetType,
        id: Number(row.targetId),
        label: targetLabel,
        content:
          row.targetType === 'option'
            ? optionText
            : row.targetType === 'post'
              ? postTitle
              : row.targetType === 'comment'
                ? row.commentContent || snapshot.commentContent || ''
                : pollTitle,
        optionId,
        optionText,
        postId,
        pollId: effectivePollId,
      },
    };
  }

  private normalizeReportContext(report: any) {
    return {
      id: Number(report.id),
      pollId:
        report.pollId !== null && report.pollId !== undefined
          ? Number(report.pollId)
          : report.targetSnapshot?.pollId
            ? Number(report.targetSnapshot.pollId)
            : null,
      optionId:
        report.optionId !== null && report.optionId !== undefined
          ? Number(report.optionId)
          : null,
      targetType: report.targetType,
      targetId: Number(report.targetId),
      reporterId: report.reporterId,
      reasonType: report.reasonType,
      reason: report.reason || '',
      targetSnapshot: this.parseSnapshot(report.targetSnapshot),
    };
  }

  private async getActiveReportsForPoll(manager: any, pollId: number) {
    const rows = await manager.query(
      `SELECT r.id, r.poll_id AS "pollId", r.option_id AS "optionId", r.target_type AS "targetType",
              r.target_id AS "targetId", r.reporter_id AS "reporterId", r.reason_type AS "reasonType",
              r.reason, r.status, r.target_snapshot AS "targetSnapshot"
       FROM poll_reports r
       WHERE r.status IN ('pending', 'accepted')
         AND COALESCE(r.poll_id, NULLIF(r.target_snapshot->>'pollId', '')::int) = $1`,
      [pollId],
    );
    return rows.map((row: any) => this.normalizeReportContext(row));
  }

  private async resolveReportAndNotify(
    manager: any,
    report: ReturnType<PollsService['normalizeReportContext']>,
    options: {
      status: 'resolved';
      result: string;
      reason: string;
      eventSuffix: string;
      handledBy: string;
      handledAt: Date;
      detailPath?: string;
      detailLabel?: string;
    },
  ) {
    await manager.query(
      `UPDATE poll_reports
       SET status = 'resolved', handle_note = $2, handled_by = $3,
           handled_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [report.id, options.reason, options.handledBy],
    );
    await this.notifyPollReport(manager, report, {
      status: options.status,
      result: options.result,
      reason: options.reason,
      eventSuffix: options.eventSuffix,
      handledAt: options.handledAt,
      detailPath: options.detailPath,
      detailLabel: options.detailLabel,
    });
  }

  private async notifyPollReport(
    manager: any,
    report: {
      id: number;
      pollId: number | null;
      optionId: number | null;
      targetType: string;
      targetId: number;
      reporterId: string;
      targetSnapshot: Record<string, any>;
    },
    options: {
      status: string;
      result: string;
      reason: string;
      eventSuffix: string;
      handledAt: Date;
      detailPath?: string;
      detailLabel?: string;
    },
  ) {
    if (!report.reporterId) return;
    const snapshot = report.targetSnapshot || {};
    let pollId = report.pollId;
    let pollTitle = snapshot.pollTitle || '';
    let pollStatus = snapshot.pollStatus || '';
    if (pollId) {
      const pollRows = await manager.query(`SELECT title, status FROM polls WHERE id = $1 LIMIT 1`, [pollId]);
      if (pollRows[0]) {
        pollTitle = pollTitle || pollRows[0].title || '';
        pollStatus = pollRows[0].status || pollStatus;
      }
    }
    if (!pollId && snapshot.pollId) pollId = Number(snapshot.pollId);

    let optionText = snapshot.optionText || '';
    if (report.optionId && !optionText) {
      const optionRows = await manager.query(`SELECT text FROM poll_options WHERE id = $1 LIMIT 1`, [report.optionId]);
      optionText = optionRows[0]?.text || optionText;
    }

    let postId = snapshot.postId ? Number(snapshot.postId) : null;
    let postTitle = snapshot.postTitle || '';
    let postStatus = '';
    if (postId) {
      const postRows = await manager.query(`SELECT title, status FROM posts WHERE id = $1 LIMIT 1`, [postId]);
      if (postRows[0]) {
        postTitle = postTitle || postRows[0].title || '';
        postStatus = postRows[0].status || '';
      }
    }
    if (!postId && report.targetType === 'post') postId = report.targetId;
    if (!postId && report.targetType === 'comment') {
      const commentRows = await manager.query(
        `SELECT post_id AS "postId", content FROM post_comments WHERE id = $1 LIMIT 1`,
        [report.targetId],
      );
      if (commentRows[0]) {
        postId = Number(commentRows[0].postId);
        snapshot.commentContent = snapshot.commentContent || String(commentRows[0].content || '').slice(0, 30);
      }
    }
    if (!snapshot.commentContent && report.targetType === 'comment') {
      const commentRows = await manager.query(`SELECT content FROM post_comments WHERE id = $1 LIMIT 1`, [report.targetId]);
      snapshot.commentContent = String(commentRows[0]?.content || '').slice(0, 30);
    }

    let relatedLabel: string;
    if (report.targetType === 'poll') {
      relatedLabel = `投票「${pollTitle || `#${pollId || report.targetId}`}」`;
    } else if (report.targetType === 'option') {
      relatedLabel = `投票「${pollTitle || `#${pollId || ''}`}」的选项「${optionText || `#${report.targetId}`}」`;
    } else if (report.targetType === 'post') {
      relatedLabel = `帖子「${postTitle || `#${report.targetId}`}」`;
    } else {
      relatedLabel = `投票评论「${String(snapshot.commentContent || `#${report.targetId}`).slice(0, 30)}」`;
    }

    let detailPath = options.detailPath;
    let detailLabel = options.detailLabel;
    if (!detailPath) {
      if (report.targetType === 'post' || report.targetType === 'comment') {
        if (postId && postStatus === 'published') {
          detailPath = `/pages/community/detail?id=${postId}`;
          detailLabel = '查看帖子';
        } else {
          detailPath = '/pages/community/index';
          detailLabel = '查看社区';
        }
      } else if (pollId && pollStatus === 'published') {
        detailPath = `/pages/votes/detail?id=${pollId}`;
        detailLabel = '查看投票';
      } else {
        detailPath = '/pages/votes/index';
        detailLabel = '查看投票列表';
      }
    }

    const reasonText = options.reason ? `原因：${options.reason}。` : '';
    const timeText = this.formatTime(options.handledAt);
    const content = `你举报的${relatedLabel}已有处理结果：${options.result}。${reasonText}处理时间：${timeText}`.slice(0, 1000);
    await this.notificationsService.create(
      {
        userId: report.reporterId,
        type: 'poll_report_result',
        title: `投票举报处理结果：${options.result}`.slice(0, 120),
        content,
        relatedType: 'poll_report',
        relatedId: report.id,
        extra: {
          itemType: 'poll_report',
          itemTypeLabel: '投票举报',
          status: options.status,
          result: options.result,
          reason: options.reason || '',
          relatedLabel,
          detailPath,
          detailLabel,
          handledAt: options.handledAt.toISOString(),
          reportId: report.id,
          targetType: report.targetType,
          targetId: report.targetId,
          pollId: pollId || null,
          optionId: report.optionId || null,
        },
        eventKey: `poll_report:${report.id}:${options.eventSuffix}`,
      },
      manager,
    );
  }

  private formatTime(value: Date) {
    const date = value instanceof Date ? value : new Date(value);
    const parts = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const get = (type: string) => parts.find((item) => item.type === type)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
  }
}
