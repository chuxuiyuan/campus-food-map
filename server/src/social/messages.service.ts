import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AccountStatusService } from '../accounts/account-status.service';
import {
  CreateConversationDto,
  PageQueryDto,
  SendMessageDto,
} from './dto/social.dto';
import { RealtimeService } from './realtime.service';
import { NotificationsService } from './notifications.service';

@Injectable()
export class MessagesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly accountStatus: AccountStatusService,
    private readonly realtime: RealtimeService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** 会话列表：只返回当前登录用户参与的会话 */
  async listConversations(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT c.id, c.created_at AS "createdAt", c.updated_at AS "updatedAt",
              other_p.user_id AS "otherUserId",
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "otherNickname",
              COALESCE(pr.avatar_url, '') AS "otherAvatarUrl",
              lm.id AS "lastMessageId", lm.content AS "lastMessageContent",
              lm.created_at AS "lastMessageCreatedAt",
              lm.sender_id AS "lastMessageSenderId", lm.is_read AS "lastMessageIsRead",
              (SELECT COUNT(*)::int FROM messages m2
                WHERE m2.conversation_id = c.id AND m2.sender_id <> $1 AND m2.is_read = FALSE) AS "unreadCount"
       FROM conversations c
       JOIN conversation_participants me ON me.conversation_id = c.id AND me.user_id = $1
       JOIN conversation_participants other_p ON other_p.conversation_id = c.id AND other_p.user_id <> $1
       LEFT JOIN profiles pr ON pr.id = other_p.user_id
       LEFT JOIN LATERAL (
         SELECT m.id, m.content, m.created_at, m.sender_id, m.is_read
         FROM messages m WHERE m.conversation_id = c.id
         ORDER BY m.created_at DESC, m.id DESC LIMIT 1
       ) lm ON TRUE
       ORDER BY COALESCE(lm.created_at, c.updated_at) DESC, c.id DESC`,
      [userId],
    );
    return {
      list: rows.map((row: any) => this.serializeConversation(row, userId)),
      total: rows.length,
    };
  }

  /** 创建或获取与目标用户的单聊会话（一个会话最多 2 人） */
  async createConversation(userId: string, dto: CreateConversationDto) {
    await this.accountStatus.assertCanWrite(userId, '发送私信');
    await this.accountStatus.requireNickname(userId, '发送私信');
    const targetId = dto.recipientId || dto.userId;
    if (!targetId) throw new BadRequestException('请选择私信对象');
    if (targetId === userId) throw new BadRequestException('不能向自己发送私信');

    const target = await this.dataSource.query(
      `SELECT id, COALESCE(NULLIF(btrim(nickname), ''), '未设置昵称') AS nickname, COALESCE(avatar_url, '') AS "avatarUrl"
       FROM profiles WHERE id = $1 LIMIT 1`,
      [targetId],
    );
    if (!target.length) throw new NotFoundException('接收者不存在');

    const existing = await this.dataSource.query(
      `SELECT c.id FROM conversations c
       JOIN conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = $1
       JOIN conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = $2
       WHERE (SELECT COUNT(*) FROM conversation_participants p3 WHERE p3.conversation_id = c.id) = 2
       ORDER BY c.id ASC LIMIT 1`,
      [userId, targetId],
    );
    if (existing.length) {
      return this.getConversationSummary(userId, Number(existing[0].id));
    }

    const conversationId = await this.dataSource.transaction(async (manager) => {
      const inserted = await manager.query(
        `INSERT INTO conversations (created_at, updated_at) VALUES (NOW(), NOW()) RETURNING id`,
      );
      const id = Number(inserted[0].id);
      await manager.query(
        `INSERT INTO conversation_participants (conversation_id, user_id, joined_at, last_read_at)
         VALUES ($1, $2, NOW(), NOW()), ($1, $3, NOW(), NULL)`,
        [id, userId, targetId],
      );
      return id;
    });
    return this.getConversationSummary(userId, conversationId);
  }

  async getConversationSummary(userId: string, conversationId: number) {
    await this.assertParticipant(conversationId, userId);
    const rows = await this.dataSource.query(
      `SELECT c.id, c.created_at AS "createdAt", c.updated_at AS "updatedAt",
              other_p.user_id AS "otherUserId",
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "otherNickname",
              COALESCE(pr.avatar_url, '') AS "otherAvatarUrl",
              lm.id AS "lastMessageId", lm.content AS "lastMessageContent",
              lm.created_at AS "lastMessageCreatedAt",
              lm.sender_id AS "lastMessageSenderId", lm.is_read AS "lastMessageIsRead",
              (SELECT COUNT(*)::int FROM messages m2
                WHERE m2.conversation_id = c.id AND m2.sender_id <> $1 AND m2.is_read = FALSE) AS "unreadCount"
       FROM conversations c
       JOIN conversation_participants other_p ON other_p.conversation_id = c.id AND other_p.user_id <> $1
       LEFT JOIN profiles pr ON pr.id = other_p.user_id
       LEFT JOIN LATERAL (
         SELECT m.id, m.content, m.created_at, m.sender_id, m.is_read
         FROM messages m WHERE m.conversation_id = c.id
         ORDER BY m.created_at DESC, m.id DESC LIMIT 1
       ) lm ON TRUE
       WHERE c.id = $2 LIMIT 1`,
      [userId, conversationId],
    );
    if (!rows.length) throw new NotFoundException('会话不存在');
    return this.serializeConversation(rows[0], userId);
  }

  async listMessages(userId: string, conversationId: number, query: PageQueryDto) {
    await this.assertParticipant(conversationId, userId);
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 50));
    const rows = await this.dataSource.query(
      `SELECT m.id, m.conversation_id AS "conversationId", m.sender_id AS "senderId",
              m.content, m.created_at AS "createdAt", m.is_read AS "isRead",
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "senderNickname",
              COALESCE(pr.avatar_url, '') AS "senderAvatarUrl"
       FROM messages m
       LEFT JOIN profiles pr ON pr.id = m.sender_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT $2 OFFSET $3`,
      [conversationId, pageSize, (page - 1) * pageSize],
    );
    const countRows = await this.dataSource.query(
      `SELECT COUNT(*)::int AS total FROM messages WHERE conversation_id = $1`,
      [conversationId],
    );
    const total = Number(countRows[0]?.total || 0);
    // 分页查询按倒序取最新一页，再反转成时间正序展示
    const list = rows
      .slice()
      .reverse()
      .map((row: any) => this.serializeMessage(row, userId));
    return {
      list,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      conversationId,
    };
  }

  async sendMessage(userId: string, conversationId: number, dto: SendMessageDto) {
    await this.accountStatus.assertCanWrite(userId, '发送私信');
    await this.accountStatus.requireNickname(userId, '发送私信');
    await this.assertParticipant(conversationId, userId);
    const content = typeof dto.content === 'string' ? dto.content.trim() : '';
    if (!content) throw new BadRequestException('消息内容不能为空');
    if (content.length > 2000) throw new BadRequestException('消息内容最多 2000 个字');

    const inserted = await this.dataSource.query(
      `INSERT INTO messages (conversation_id, sender_id, content, created_at, is_read)
       VALUES ($1, $2, $3, NOW(), FALSE)
       RETURNING id`,
      [conversationId, userId, content],
    );
    // sender_id 始终使用后端当前登录用户，忽略前端传入的 sender_id / senderId
    await this.dataSource.query(
      `UPDATE conversations SET updated_at = NOW() WHERE id = $1`,
      [conversationId],
    );
    const rows = await this.dataSource.query(
      `SELECT m.id, m.conversation_id AS "conversationId", m.sender_id AS "senderId",
              m.content, m.created_at AS "createdAt", m.is_read AS "isRead",
              COALESCE(NULLIF(btrim(pr.nickname), ''), '未设置昵称') AS "senderNickname",
              COALESCE(pr.avatar_url, '') AS "senderAvatarUrl"
       FROM messages m
       LEFT JOIN profiles pr ON pr.id = m.sender_id
       WHERE m.id = $1 LIMIT 1`,
      [Number(inserted[0].id)],
    );
    const message = this.serializeMessage(rows[0], userId);
    // 实时提醒：向会话其他参与者推送新私信事件（仅包含会话内必要的展示字段）
    const participants = await this.dataSource.query(
      `SELECT user_id AS "userId" FROM conversation_participants
       WHERE conversation_id = $1 AND user_id <> $2`,
      [conversationId, userId],
    );
    for (const participant of participants) {
      this.realtime.emit(participant.userId, 'message', {
        conversationId,
        messageId: message.id,
        senderId: userId,
        senderNickname: message.sender?.nickname || '未设置昵称',
        content: message.content,
        createdAt: message.createdAt,
      });
    }
    return message;
  }

  /** 管理员删除被举报的违规私信（仅可通过举报处理流程访问单条消息） */
  async adminDeleteMessage(adminId: string, messageId: number) {
    const rows = await this.dataSource.query(
      `SELECT id, conversation_id AS "conversationId" FROM messages WHERE id = $1 LIMIT 1`,
      [messageId],
    );
    if (!rows.length) throw new NotFoundException('消息不存在');
    const handleReason = '被举报的私信消息已删除';
    await this.dataSource.transaction(async (manager) => {
      const reports = await manager.query(
        `SELECT id, reporter_id AS "reporterId"
         FROM reports
         WHERE target_type = 'message' AND target_id = $1 AND status = 'pending'`,
        [messageId],
      );
      for (const report of reports) {
        if (!report.reporterId) continue;
        await this.notificationsService.create(
          {
            userId: report.reporterId,
            type: 'report_result',
            title: '举报处理结果：内容已删除',
            content: `你提交的私信举报已有处理结果：内容已删除。处理说明：${handleReason}`,
            relatedType: 'report',
            relatedId: Number(report.id),
            extra: {
              itemType: 'report_result',
              itemTypeLabel: '举报处理',
              status: 'resolved',
              result: '内容已删除',
              reason: handleReason,
              relatedLabel: '私信消息',
              detailPath: '',
              detailLabel: '',
              reportId: Number(report.id),
              targetType: 'message',
              targetId: messageId,
            },
            eventKey: `report_result:${report.id}:resolved`,
          },
          manager,
        );
      }
      await manager.query(`DELETE FROM messages WHERE id = $1`, [messageId]);
      await manager.query(
        `UPDATE reports
         SET status = 'resolved', handled_by = $1, handled_at = NOW(), handle_note = $3
         WHERE target_type = 'message' AND target_id = $2 AND status = 'pending'`,
        [adminId, messageId, handleReason],
      );
    });
    return { id: messageId, deleted: true };
  }

  async markRead(userId: string, messageId: number) {
    const rows = await this.dataSource.query(
      `SELECT m.id, m.conversation_id AS "conversationId", m.sender_id AS "senderId", m.is_read AS "isRead"
       FROM messages m WHERE m.id = $1 LIMIT 1`,
      [messageId],
    );
    if (!rows.length) throw new NotFoundException('消息不存在');
    const message = rows[0];
    await this.assertParticipant(Number(message.conversationId), userId);
    if (message.senderId !== userId) {
      await this.dataSource.query(`UPDATE messages SET is_read = TRUE WHERE id = $1`, [messageId]);
      await this.dataSource.query(
        `UPDATE conversation_participants SET last_read_at = NOW()
         WHERE conversation_id = $1 AND user_id = $2`,
        [Number(message.conversationId), userId],
      );
    }
    return { id: messageId, isRead: true };
  }

  private serializeConversation(row: any, _viewerId: string) {
    const hasLast = row.lastMessageId !== null && row.lastMessageId !== undefined;
    return {
      id: Number(row.id),
      otherUser: {
        id: row.otherUserId,
        nickname: row.otherNickname || '未设置昵称',
        avatarUrl: row.otherAvatarUrl || '',
      },
      lastMessage: hasLast
        ? {
            id: Number(row.lastMessageId),
            content: row.lastMessageContent || '',
            senderId: row.lastMessageSenderId,
            createdAt: row.lastMessageCreatedAt,
            isRead: Boolean(row.lastMessageIsRead),
          }
        : null,
      lastMessageAt: hasLast ? row.lastMessageCreatedAt : row.updatedAt || row.createdAt,
      unreadCount: Number(row.unreadCount || 0),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private serializeMessage(row: any, viewerId: string) {
    const senderId = row.senderId;
    return {
      id: Number(row.id),
      conversationId: Number(row.conversationId),
      senderId,
      content: row.content || '',
      createdAt: row.createdAt,
      isRead: Boolean(row.isRead),
      isMine: senderId === viewerId,
      sender: {
        id: senderId,
        nickname: row.senderNickname || '未设置昵称',
        avatarUrl: row.senderAvatarUrl || '',
      },
    };
  }

  private async assertParticipant(conversationId: number, userId: string) {
    const conversation = await this.dataSource.query(
      `SELECT id FROM conversations WHERE id = $1 LIMIT 1`,
      [conversationId],
    );
    if (!conversation.length) throw new NotFoundException('会话不存在');
    const participant = await this.dataSource.query(
      `SELECT 1 FROM conversation_participants WHERE conversation_id = $1 AND user_id = $2 LIMIT 1`,
      [conversationId, userId],
    );
    if (!participant.length) throw new ForbiddenException('无权查看该会话');
    return conversation[0];
  }
}
