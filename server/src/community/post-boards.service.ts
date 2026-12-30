import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import {
  CreateBoardDto,
  DeleteBoardDto,
  ReorderBoardsDto,
  UpdateBoardDto,
} from './dto/board.dto';
import { PostBoard } from './entities/post-board.entity';

@Injectable()
export class PostBoardsService {
  constructor(
    @InjectRepository(PostBoard)
    private readonly boardRepository: Repository<PostBoard>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  /* ───────────────────────── 公开接口 ───────────────────────── */

  /** 公开板块列表：仅启用板块，按排序值倒序；附带已发布帖子数 */
  async listActive() {
    const rows = await this.dataSource.query(
      `SELECT b.id, b.name, b.description, b.icon, b.sort_order AS "sortOrder",
              b.status, b.require_approval AS "requireApproval",
              b.created_at AS "createdAt", b.updated_at AS "updatedAt",
              (SELECT COUNT(*)::int FROM posts p
                WHERE p.board_id = b.id AND p.status = 'published') AS "postCount"
       FROM post_boards b
       WHERE b.status = 'active'
       ORDER BY b.sort_order DESC, b.id ASC`,
    );
    return rows.map((row: any) => this.serialize(row));
  }

  /** 发帖 / 编辑时校验板块：必须存在且启用 */
  async requireActiveBoard(id: number) {
    const rows = await this.dataSource.query(
      `SELECT id, name, status, require_approval AS "requireApproval" FROM post_boards WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('板块不存在');
    if (rows[0].status !== 'active') {
      throw new BadRequestException('该板块已停用，请选择其他板块');
    }
    return {
      id: Number(rows[0].id),
      name: rows[0].name as string,
      requireApproval: Boolean(rows[0].requireApproval),
    };
  }

  /* ───────────────────────── 管理接口 ───────────────────────── */

  async adminList(query: { status?: string; keyword?: string }) {
    const params: any[] = [];
    const conditions: string[] = [];
    if (query.status) {
      params.push(query.status);
      conditions.push(`b.status = $${params.length}`);
    }
    if (query.keyword && query.keyword.trim()) {
      params.push(`%${query.keyword.trim()}%`);
      conditions.push(
        `(b.name ILIKE $${params.length} OR b.description ILIKE $${params.length})`,
      );
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await this.dataSource.query(
      `SELECT b.id, b.name, b.description, b.icon, b.sort_order AS "sortOrder",
              b.status, b.require_approval AS "requireApproval",
              b.created_by AS "createdBy", b.created_at AS "createdAt", b.updated_at AS "updatedAt",
              COALESCE(NULLIF(btrim(pr.nickname), ''), '') AS "creatorNickname",
              (SELECT COUNT(*)::int FROM posts p WHERE p.board_id = b.id) AS "postCount",
              (SELECT COUNT(*)::int FROM posts p
                WHERE p.board_id = b.id AND p.status = 'published') AS "publishedPostCount"
       FROM post_boards b
       LEFT JOIN profiles pr ON pr.id = b.created_by
       ${where}
       ORDER BY b.sort_order DESC, b.id ASC`,
      params,
    );
    return rows.map((row: any) => ({
      ...this.serialize(row),
      createdBy: row.createdBy || null,
      creatorNickname: row.creatorNickname || '',
      publishedPostCount: Number(row.publishedPostCount || 0),
    }));
  }

  async create(adminId: string, dto: CreateBoardDto) {
    await this.assertNameAvailable(dto.name);
    const rows = await this.dataSource.query(
      `SELECT COALESCE(MAX(sort_order), 0) + 10 AS next FROM post_boards`,
    );
    const sortOrder = dto.sortOrder !== undefined ? dto.sortOrder : Number(rows[0]?.next || 10);
    const inserted = await this.dataSource.query(
      `INSERT INTO post_boards (name, description, icon, sort_order, status, require_approval, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        dto.name.trim(),
        (dto.description || '').trim(),
        (dto.icon || 'chat').trim(),
        sortOrder,
        dto.status || 'active',
        dto.requireApproval === true,
        adminId,
      ],
    );
    const id = Number(inserted[0].id);
    await this.auditService.logOperation({
      adminId,
      action: 'post_board_create',
      targetType: 'post_board',
      targetId: id,
      reason: `新增板块「${dto.name.trim()}」`,
    });
    return this.adminDetail(id);
  }

  async update(adminId: string, id: number, dto: UpdateBoardDto) {
    const current = await this.findBoardOrFail(id);
    if (dto.name && dto.name.trim() !== current.name) {
      await this.assertNameAvailable(dto.name, id);
    }
    const next = {
      name: dto.name !== undefined ? dto.name.trim() : current.name,
      description: dto.description !== undefined ? dto.description : current.description,
      icon: dto.icon !== undefined ? dto.icon : current.icon,
      sortOrder: dto.sortOrder !== undefined ? dto.sortOrder : current.sortOrder,
      status: dto.status !== undefined ? dto.status : current.status,
      requireApproval:
        dto.requireApproval !== undefined ? dto.requireApproval : current.requireApproval,
    };
    await this.dataSource.query(
      `UPDATE post_boards
       SET name = $2, description = $3, icon = $4, sort_order = $5,
           status = $6, require_approval = $7, updated_at = NOW()
       WHERE id = $1`,
      [
        id,
        next.name,
        next.description || '',
        next.icon || 'chat',
        Number(next.sortOrder) || 0,
        next.status,
        Boolean(next.requireApproval),
      ],
    );
    // 名称变更 / 停用等操作写入管理员操作记录（历史帖子仍显示原名称快照）
    const changes: string[] = [];
    if (next.name !== current.name) changes.push(`名称「${current.name}」→「${next.name}」`);
    if (next.status !== current.status) {
      changes.push(next.status === 'inactive' ? '停用板块' : '启用板块');
    }
    if (next.icon !== current.icon) changes.push(`图标「${current.icon}」→「${next.icon}」`);
    if (Number(next.sortOrder) !== Number(current.sortOrder)) changes.push('调整排序');
    if (dto.description !== undefined && dto.description !== current.description) {
      changes.push('修改简介');
    }
    if (changes.length) {
      await this.auditService.logOperation({
        adminId,
        action:
          next.status !== current.status
            ? next.status === 'inactive'
              ? 'post_board_disable'
              : 'post_board_enable'
            : 'post_board_update',
        targetType: 'post_board',
        targetId: id,
        reason: (dto.reason ? `${dto.reason}；` : '') + changes.join('；'),
      });
    }
    return this.adminDetail(id);
  }

  async reorder(adminId: string, dto: ReorderBoardsDto) {
    const ids = Array.from(new Set(dto.ids.map((id) => Number(id)).filter((id) => id > 0)));
    const rows = await this.dataSource.query(`SELECT id FROM post_boards WHERE id = ANY($1::int[])`, [
      ids,
    ]);
    if (rows.length !== ids.length) throw new NotFoundException('存在无效的板块 ID');
    await this.dataSource.transaction(async (manager) => {
      for (let index = 0; index < ids.length; index += 1) {
        const sortOrder = (ids.length - index) * 10;
        await manager.query(`UPDATE post_boards SET sort_order = $2, updated_at = NOW() WHERE id = $1`, [
          ids[index],
          sortOrder,
        ]);
      }
    });
    await this.auditService.logOperation({
      adminId,
      action: 'post_board_reorder',
      targetType: 'post_board',
      targetId: ids[0],
      reason: `调整板块顺序：${ids.join(',')}`,
    });
    return this.adminList({});
  }

  /** 删除前影响范围：关联帖子数量（含已隐藏），用于二次确认 */
  async deleteImpact(id: number) {
    const board = await this.findBoardOrFail(id);
    const rows = await this.dataSource.query(
      `SELECT
         (SELECT COUNT(*)::int FROM posts WHERE board_id = $1) AS total,
         (SELECT COUNT(*)::int FROM posts WHERE board_id = $1 AND status = 'published') AS published`,
      [id],
    );
    const total = Number(rows[0]?.total || 0);
    return {
      board: this.serialize({ ...board, postCount: total }),
      counts: { posts: total, publishedPosts: Number(rows[0]?.published || 0) },
      canDelete: total === 0,
      blockReason: total === 0 ? '' : `该板块已有 ${total} 篇帖子，正在使用中，只能停用不能删除`,
      note:
        total === 0
          ? '删除后不可恢复；删除的是板块配置，不影响任何帖子数据。'
          : '停用后板块不再出现在发帖选项与公开筛选，历史帖子仍保留原板块名称快照。',
    };
  }

  async remove(adminId: string, id: number, dto: DeleteBoardDto) {
    if (dto.confirm !== true) throw new BadRequestException('删除板块需要二次确认');
    const board = await this.findBoardOrFail(id);
    const rows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM posts WHERE board_id = $1`,
      [id],
    );
    const total = Number(rows[0]?.total || 0);
    if (total > 0) {
      throw new BadRequestException(
        `该板块已有 ${total} 篇帖子，正在使用中，只能停用不能删除`,
      );
    }
    await this.dataSource.query(`DELETE FROM post_boards WHERE id = $1`, [id]);
    await this.auditService.logOperation({
      adminId,
      action: 'post_board_delete',
      targetType: 'post_board',
      targetId: id,
      reason: `${dto.reason}；删除空板块「${board.name}」`,
    });
    return { id, deleted: true };
  }

  /* ───────────────────────── 内部辅助 ───────────────────────── */

  private async adminDetail(id: number) {
    const list = await this.adminList({});
    const found = list.find((item) => item.id === Number(id));
    if (!found) throw new NotFoundException('板块不存在');
    return found;
  }

  private async findBoardOrFail(id: number) {
    const rows = await this.dataSource.query(
      `SELECT id, name, description, icon, sort_order AS "sortOrder", status,
              require_approval AS "requireApproval", created_at AS "createdAt",
              updated_at AS "updatedAt"
       FROM post_boards WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (!rows.length) throw new NotFoundException('板块不存在');
    return rows[0];
  }

  private async assertNameAvailable(name: string, excludeId?: number) {
    const rows = await this.dataSource.query(
      `SELECT id FROM post_boards
       WHERE lower(btrim(name)) = lower(btrim($1)) ${excludeId ? 'AND id <> $2' : ''}
       LIMIT 1`,
      excludeId ? [name, excludeId] : [name],
    );
    if (rows.length) throw new ConflictException('板块名称已存在，请换一个名称');
  }

  private serialize(row: any) {
    return {
      id: Number(row.id),
      name: row.name || '',
      description: row.description || '',
      icon: row.icon || 'chat',
      sortOrder: Number(row.sortOrder || 0),
      status: row.status,
      requireApproval: Boolean(row.requireApproval),
      postCount: Number(row.postCount || 0),
      createdAt: row.createdAt || null,
      updatedAt: row.updatedAt || null,
    };
  }
}
