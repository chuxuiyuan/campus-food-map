import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PostStatus = 'published' | 'hidden' | 'pending' | 'rejected';
export type PostCategory = 'food' | 'shop' | 'help';

@Entity('posts')
export class Post {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'author_id', type: 'uuid' })
  authorId: string;

  @Column({ name: 'author_name', type: 'varchar', length: 50, default: '' })
  authorName: string;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'shop_id', type: 'int', nullable: true })
  shopId: number | null;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  images: string[];

  @Column({ type: 'varchar', length: 20, default: 'food' })
  category: PostCategory;

  @Column({ name: 'board_id', type: 'int', nullable: true })
  boardId: number | null;

  /** 发帖时的板块名称快照：板块改名后历史帖子仍显示原名称 */
  @Column({ name: 'board_name_snapshot', type: 'varchar', length: 40, default: '' })
  boardNameSnapshot: string;

  @Column({ name: 'is_pinned', type: 'boolean', default: false })
  isPinned: boolean;

  @Column({ name: 'is_featured', type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ name: 'pin_expires_at', type: 'timestamptz', nullable: true })
  pinExpiresAt: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'published' })
  status: PostStatus;

  /** 审核说明：驳回时必填，作为作者可见的驳回原因 */
  @Column({ name: 'review_note', type: 'text', default: '' })
  reviewNote: string;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
