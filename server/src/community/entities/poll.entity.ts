import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PollStatus = 'published' | 'hidden';

/** 帖子投票（数据库表名 votes；旧店铺人气投票已迁至 shop_votes） */
@Entity('votes')
export class Poll {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'post_id', type: 'int', nullable: true })
  postId: number | null;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 20, default: 'published' })
  status: PollStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
