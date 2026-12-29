import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { RankingItem } from './ranking-item.entity';

export type RankingStatus = 'draft' | 'published' | 'offline';
export type RankingType = 'manual' | 'high_score' | 'popular' | 'recent_good' | 'editor_pick';

@Entity('rankings')
export class Ranking {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 100 })
  title: string;

  @Column({ name: 'cover_image', type: 'varchar', length: 500, default: '' })
  coverImage: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: RankingStatus;

  @Column({ type: 'varchar', length: 30, default: 'manual' })
  type: RankingType;

  @Column({ name: 'rule_config', type: 'jsonb', default: () => "'{}'" })
  ruleConfig: Record<string, any>;

  @Column({ name: 'calculation_note', type: 'text', default: '' })
  calculationNote: string;

  @Column({ type: 'int', default: 0 })
  sort: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToMany(() => RankingItem, (item) => item.ranking)
  items: RankingItem[];
}
