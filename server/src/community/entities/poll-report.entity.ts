import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PollReportTargetType = 'poll' | 'option' | 'post' | 'comment';
export type PollReportStatus = 'pending' | 'accepted' | 'resolved' | 'rejected';
export type PollReportReasonType =
  | 'spam'
  | 'false_info'
  | 'violation'
  | 'malicious_inducement'
  | 'personal_attack'
  | 'other';

/** 投票举报工单（与管理员操作日志、站内短信分别保存） */
@Entity('poll_reports')
export class PollReport {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: number;

  @Column({ name: 'poll_id', type: 'int', nullable: true })
  pollId: number | null;

  @Column({ name: 'option_id', type: 'int', nullable: true })
  optionId: number | null;

  @Column({ name: 'target_type', type: 'varchar', length: 20 })
  targetType: PollReportTargetType;

  @Column({ name: 'target_id', type: 'int' })
  targetId: number;

  @Column({ name: 'reporter_id', type: 'uuid' })
  reporterId: string;

  @Column({ name: 'reason_type', type: 'varchar', length: 30 })
  reasonType: PollReportReasonType;

  @Column({ type: 'varchar', length: 500, default: '' })
  reason: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: PollReportStatus;

  @Column({ name: 'handle_note', type: 'text', default: '' })
  handleNote: string;

  @Column({ name: 'handled_by', type: 'uuid', nullable: true })
  handledBy: string | null;

  @Column({ name: 'handled_at', type: 'timestamptz', nullable: true })
  handledAt: Date | null;

  @Column({ name: 'target_snapshot', type: 'jsonb', default: {} })
  targetSnapshot: Record<string, any>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
