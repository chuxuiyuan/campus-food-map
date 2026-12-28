import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type ShopReviewStatus = 'approved' | 'rejected';

@Entity('shop_reviews')
export class ShopReview {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'shop_id', type: 'int' })
  shopId: number;

  @Column({ type: 'varchar', length: 20 })
  status: ShopReviewStatus;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ name: 'reviewer_id', type: 'uuid', nullable: true })
  reviewerId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
