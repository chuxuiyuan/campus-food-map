import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

export type UserRole = 'user' | 'admin' | 'super_admin';

@Entity('profiles')
export class Profile {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'varchar', length: 50, default: '' })
  nickname: string;

  @Column({ name: 'avatar_url', type: 'varchar', length: 500, default: '' })
  avatarUrl: string;

  @Column({ type: 'varchar', length: 20, default: 'user' })
  role: UserRole;

  @Column({ name: 'can_rate', type: 'boolean', default: true })
  canRate: boolean;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

export function serializeProfile(profile: Profile) {
  return {
    id: profile.id,
    nickname: profile.nickname || '',
    avatarUrl: profile.avatarUrl || '',
    role: profile.role,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}
