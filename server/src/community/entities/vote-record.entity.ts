import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';

@Entity('vote_records')
@Unique('uq_vote_record_user_vote', ['userId', 'voteId'])
export class VoteRecord {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'vote_id', type: 'int' })
  voteId: number;

  @Column({ name: 'option_id', type: 'int' })
  optionId: number;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
