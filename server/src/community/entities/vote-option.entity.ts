import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('poll_options')
export class VoteOption {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'poll_id', type: 'int' })
  pollId: number;

  @Column({ type: 'varchar', length: 200 })
  text: string;

  @Column({ type: 'int', default: 0 })
  sort: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
