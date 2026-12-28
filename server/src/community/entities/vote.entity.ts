import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Shop } from '../../shops/entities/shop.entity';

/**
 * 店铺人气投票记录：
 * 同一设备（device_id）对同一店铺（shop_id）每天（vote_date，按 Asia/Shanghai 自然日）只能投 1 票；
 * 取消投票会删除当天记录，可重新投票。
 */
@Entity('shop_votes')
@Unique('uq_vote_shop_device_date', ['shopId', 'deviceId', 'voteDate'])
export class Vote {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'shop_id', type: 'int' })
  shopId: number;

  @ManyToOne(() => Shop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shop_id' })
  shop?: Shop;

  @Column({ name: 'device_id', type: 'varchar', length: 64 })
  deviceId: string;

  /** 投票自然日（YYYY-MM-DD，Asia/Shanghai） */
  @Column({ name: 'vote_date', type: 'date' })
  voteDate: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
