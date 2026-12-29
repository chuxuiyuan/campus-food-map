import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AccountStatusService } from '../accounts/account-status.service';
import { CreatePollDto } from './dto/create-poll.dto';
import { QueryPollsDto } from './dto/query-community.dto';
import { Poll } from './entities/poll.entity';
import { Post } from './entities/post.entity';
import { VoteOption } from './entities/vote-option.entity';
import { VoteRecord } from './entities/vote-record.entity';

type Viewer = { id: string; role?: string } | null | undefined;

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
  ) {}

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
      `SELECT COUNT(*)::int AS total FROM votes v WHERE ${countWhere}`,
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
            voteId: savedPoll.id,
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
      where: { id: optionId, voteId },
    });
    if (!option) throw new NotFoundException('投票选项不存在');

    const existing = await this.recordRepository.findOne({
      where: { voteId, userId: user.id },
    });
    if (existing) {
      throw new BadRequestException('您已经投过票了，同一用户只能投一次');
    }
    try {
      await this.recordRepository.save(
        this.recordRepository.create({
          voteId,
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

  private pollSelectSql() {
    return `
      SELECT v.id, v.post_id AS "postId", v.user_id AS "userId", v.title, v.status,
             v.created_at AS "createdAt", v.updated_at AS "updatedAt",
             COALESCE(pr.nickname, '未设置昵称') AS "authorNickname",
             COALESCE(pr.avatar_url, '') AS "authorAvatarUrl",
             (SELECT COUNT(*)::int FROM vote_records vr WHERE vr.vote_id = v.id) AS "totalVotes",
             (SELECT vr.option_id FROM vote_records vr
               WHERE vr.vote_id = v.id AND vr.user_id = $1::uuid LIMIT 1) AS "myOptionId"
      FROM votes v
      LEFT JOIN profiles pr ON pr.id = v.user_id
    `;
  }

  private async attachOptions(rows: any[]) {
    if (!rows.length) return [];
    const ids = rows.map((row) => Number(row.id));
    const optionRows = await this.dataSource.query(
      `SELECT o.id, o.vote_id AS "voteId", o.text, o.sort,
              COUNT(vr.id)::int AS "count"
       FROM vote_options o
       LEFT JOIN vote_records vr ON vr.option_id = o.id
       WHERE o.vote_id = ANY($1::int[])
       GROUP BY o.id, o.vote_id, o.text, o.sort
       ORDER BY o.vote_id ASC, o.sort ASC, o.id ASC`,
      [ids],
    );
    const optionMap = new Map<number, any[]>();
    for (const option of optionRows) {
      const voteId = Number(option.voteId);
      if (!optionMap.has(voteId)) optionMap.set(voteId, []);
      optionMap.get(voteId)!.push(option);
    }
    return rows.map((row) => {
      const totalVotes = Number(row.totalVotes || 0);
      const myOptionId = row.myOptionId === null || row.myOptionId === undefined ? null : Number(row.myOptionId);
      const options = (optionMap.get(Number(row.id)) || []).map((option) => {
        const count = Number(option.count || 0);
        return {
          id: Number(option.id),
          voteId: Number(option.voteId),
          text: option.text || '',
          sort: Number(option.sort || 0),
          count,
          percentage: totalVotes > 0 ? Math.round((count / totalVotes) * 1000) / 10 : 0,
        };
      });
      return {
        id: Number(row.id),
        postId: row.postId === null || row.postId === undefined ? null : Number(row.postId),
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
}
