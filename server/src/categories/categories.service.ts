import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Shop } from '../shops/entities/shop.entity';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Category } from './entities/category.entity';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Shop)
    private readonly shopRepository: Repository<Shop>,
  ) {}

  /** 公开：仅启用分类 */
  async listPublic() {
    const list = await this.categoryRepository.find({
      where: { status: 'active' },
      order: { sort: 'ASC', id: 'ASC' },
    });
    return list.map((c) => ({ id: c.id, name: c.name, icon: c.icon, sort: c.sort }));
  }

  /** 管理端：全部分类 + 店铺数量 */
  async listAdmin() {
    const list = await this.categoryRepository.find({
      order: { sort: 'ASC', id: 'ASC' },
    });
    const counts = await this.shopRepository
      .createQueryBuilder('shop')
      .select('shop.categoryId', 'categoryId')
      .addSelect('COUNT(*)', 'count')
      .groupBy('shop.categoryId')
      .getRawMany<{ categoryId: number; count: string }>();
    const countMap = new Map(counts.map((c) => [Number(c.categoryId), Number(c.count)]));
    return list.map((c) => ({ ...c, shopCount: countMap.get(c.id) || 0 }));
  }

  async create(dto: CreateCategoryDto) {
    const exists = await this.categoryRepository.findOne({ where: { name: dto.name } });
    if (exists) throw new ConflictException('分类名称已存在');
    const category = this.categoryRepository.create({
      name: dto.name,
      icon: dto.icon ?? '',
      sort: dto.sort ?? 0,
      status: dto.status ?? 'active',
    });
    return this.categoryRepository.save(category);
  }

  async update(id: number, dto: UpdateCategoryDto) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) throw new NotFoundException('分类不存在');
    if (dto.name && dto.name !== category.name) {
      const duplicate = await this.categoryRepository.findOne({ where: { name: dto.name } });
      if (duplicate) throw new ConflictException('分类名称已存在');
    }
    Object.assign(category, {
      name: dto.name ?? category.name,
      icon: dto.icon ?? category.icon,
      sort: dto.sort ?? category.sort,
      status: dto.status ?? category.status,
    });
    return this.categoryRepository.save(category);
  }

  async remove(id: number) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) throw new NotFoundException('分类不存在');
    const shopCount = await this.shopRepository.count({ where: { categoryId: id } });
    if (shopCount > 0) {
      throw new ConflictException(`该分类下仍有 ${shopCount} 家店铺，无法删除`);
    }
    await this.categoryRepository.delete(id);
    return { deleted: true };
  }
}
