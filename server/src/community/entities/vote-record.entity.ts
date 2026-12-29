import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity('poll_votes')
@Unique('uq_poll_vote_user_poll', ['userId', 'pollId'])
export class VoteRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'poll_id', type: 'int' })
  pollId: number;

  @Column({ name: 'option_id', type: 'int' })
  optionId: number;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
