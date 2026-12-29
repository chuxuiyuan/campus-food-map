import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Category } from '../../categories/entities/category.entity';
import { Profile } from '../../profiles/entities/profile.entity';
import { numericTransformer } from '../../common/transformers/numeric.transformer';
import { Dish } from './dish.entity';

export type ShopStatus = 'pending' | 'published' | 'rejected' | 'offline';
export type ShopSource = 'admin' | 'user';

@Entity('shops')
export class Shop {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'category_id', type: 'int' })
  categoryId: number;

  @ManyToOne(() => Category, (category) => category.shops, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category: Category;

  @Column({ type: 'varchar', length: 200, default: '' })
  location: string;

  @Column({
    type: 'numeric',
    precision: 8,
    scale: 2,
    default: 0,
    transformer: numericTransformer,
  })
  price: number;

  @Column({
    type: 'numeric',
    precision: 2,
    scale: 1,
    default: 0,
    transformer: numericTransformer,
  })
  rating: number;

  @Column({ name: 'business_hours', type: 'varchar', length: 100, default: '' })
  businessHours: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[];

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ name: 'image_url', type: 'varchar', length: 500, default: '' })
  imageUrl: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: ShopStatus;

  @Column({ name: 'review_note', type: 'text', default: '' })
  reviewNote: string;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'reviewed_by', type: 'uuid', nullable: true })
  reviewedBy: string | null;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by' })
  reviewedByProfile?: Profile | null;

  @Column({ type: 'varchar', length: 20, default: 'admin' })
  source: ShopSource;

  @Column({ name: 'submitter_device_id', type: 'varchar', length: 64, nullable: true })
  submitterDeviceId: string | null;

  @Column({ name: 'submitted_by', type: 'uuid', nullable: true })
  submittedBy: string | null;

  @Column({ name: 'view_count', type: 'int', default: 0 })
  viewCount: number;

  @ManyToOne(() => Profile, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'submitted_by' })
  submitter?: Profile | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => Dish, (dish) => dish.shop, { cascade: true })
  dishes: Dish[];
}
