import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Profile } from './entities/profile.entity';

export interface EnsureProfileInput {
  id: string;
  email?: string;
  nickname?: string;
  avatarUrl?: string;
}

@Injectable()
export class ProfilesService {
  constructor(
    @InjectRepository(Profile)
    private readonly profileRepository: Repository<Profile>,
  ) {}

  async findById(id: string) {
    if (!id) return null;
    return this.profileRepository.findOne({ where: { id } });
  }

  /** 确保 profile 存在；新用户角色固定为 user，绝不信任客户端传入的角色 */
  async ensureProfile(input: EnsureProfileInput): Promise<Profile> {
    const existing = await this.profileRepository.findOne({ where: { id: input.id } });
    if (existing) return existing;

    const fallbackName =
      (input.email || '').split('@')[0]?.trim() || input.nickname?.trim() || '新同学';
    const nickname = (input.nickname || fallbackName).trim().slice(0, 50) || '新同学';
    const avatarUrl = (input.avatarUrl || '').trim().slice(0, 500);

    try {
      const created = this.profileRepository.create({
        id: input.id,
        nickname,
        avatarUrl,
        role: 'user',
      });
      return await this.profileRepository.save(created);
    } catch (error: any) {
      if (error?.code === '23505') {
        const raced = await this.profileRepository.findOne({ where: { id: input.id } });
        if (raced) return raced;
      }
      throw error;
    }
  }

  async update(id: string, patch: { nickname?: string; avatarUrl?: string }) {
    const profile = await this.profileRepository.findOne({ where: { id } });
    if (!profile) return null;
    if (patch.nickname !== undefined) profile.nickname = patch.nickname;
    if (patch.avatarUrl !== undefined) profile.avatarUrl = patch.avatarUrl;
    return this.profileRepository.save(profile);
  }

  async touchLastLogin(id: string): Promise<void> {
    if (!id) return;
    await this.profileRepository.query(
      `UPDATE profiles SET last_login_at = NOW() WHERE id = $1`,
      [id],
    );
  }

  async findByIds(ids: string[]): Promise<Map<string, Profile>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    const map = new Map<string, Profile>();
    if (!unique.length) return map;
    const rows = await this.profileRepository.find({ where: { id: In(unique) } });
    for (const row of rows) map.set(row.id, row);
    return map;
  }

  async isAdmin(id: string): Promise<boolean> {
    const profile = await this.findById(id);
    return Boolean(profile && (profile.role === 'admin' || profile.role === 'super_admin'));
  }
}
