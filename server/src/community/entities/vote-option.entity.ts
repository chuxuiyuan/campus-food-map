import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('vote_options')
export class VoteOption {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'vote_id', type: 'int' })
  voteId: number;

  @Column({ type: 'varchar', length: 200 })
  text: string;

  @Column({ type: 'int', default: 0 })
  sort: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
