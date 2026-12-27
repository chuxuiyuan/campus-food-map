import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Ranking } from './ranking.entity';
import { Shop } from '../../shops/entities/shop.entity';

/** v0.3 预留：榜单条目，v0.2 仅建表，不开放接口 */
@Entity('ranking_items')
@Unique('uq_ranking_shop', ['rankingId', 'shopId'])
export class RankingItem {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'ranking_id', type: 'int' })
  rankingId: number;

  @ManyToOne(() => Ranking, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ranking_id' })
  ranking: Ranking;

  @Column({ name: 'shop_id', type: 'int' })
  shopId: number;

  @ManyToOne(() => Shop, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'shop_id' })
  shop: Shop;

  @Column({ type: 'int', default: 0 })
  sort: number;

  @Column({ type: 'text', default: '' })
  reason: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
