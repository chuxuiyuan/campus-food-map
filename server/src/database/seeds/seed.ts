import 'reflect-metadata';
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { Category } from '../../categories/entities/category.entity';
import { Dish } from '../../shops/entities/dish.entity';
import { Shop, ShopStatus } from '../../shops/entities/shop.entity';
import dataSource from '../data-source';

const CATEGORY_SEEDS = [
  { name: '快餐', icon: 'fastfood', sort: 1 },
  { name: '面食', icon: 'noodles', sort: 2 },
  { name: '小吃', icon: 'snack', sort: 3 },
  { name: '奶茶饮品', icon: 'drink', sort: 4 },
  { name: '烧烤', icon: 'bbq', sort: 5 },
  { name: '早餐', icon: 'breakfast', sort: 6 },
  { name: '夜宵', icon: 'night', sort: 7 },
  { name: '其他', icon: 'more', sort: 8 },
];

async function seed() {
  await dataSource.initialize();
  const categoryRepo = dataSource.getRepository(Category);
  const shopRepo = dataSource.getRepository(Shop);
  const dishRepo = dataSource.getRepository(Dish);

  // v0.6 起账号与密码统一由 Supabase Auth 管理，seed 不再创建本地管理员账号；
  // 管理员角色通过数据库配置：UPDATE profiles SET role = 'super_admin' WHERE id = '<auth user uuid>';

  for (const seed of CATEGORY_SEEDS) {
    const exists = await categoryRepo.findOne({ where: { name: seed.name } });
    if (!exists) {
      await categoryRepo.save(
        categoryRepo.create({ ...seed, status: 'active' }),
      );
    }
  }
  console.log(`[seed] 分类已就绪：${CATEGORY_SEEDS.length} 个`);

  const shopCount = await shopRepo.count();
  if (shopCount > 0) {
    console.log(`[seed] 店铺数据已存在（${shopCount} 条），跳过示例数据导入`);
    await dataSource.destroy();
    return;
  }

  // 优先读取 server/data/（Render 只部署 server 目录时也可用），兼容仓库根目录 data/
  const candidates = [
    resolve(process.cwd(), 'data', 'sample-shops.json'),
    resolve(__dirname, '..', '..', 'data', 'sample-shops.json'),
    resolve(__dirname, '..', '..', '..', 'data', 'sample-shops.json'),
    resolve(__dirname, '..', '..', '..', '..', 'data', 'sample-shops.json'),
  ];
  const filePath = candidates.find((candidate) => existsSync(candidate));
  if (!filePath) {
    console.error('[seed] 未找到示例数据 data/sample-shops.json');
    await dataSource.destroy();
    process.exit(1);
  }
  const rawShops: any[] = JSON.parse(readFileSync(filePath, 'utf-8'));
  let created = 0;

  for (let i = 0; i < rawShops.length; i += 1) {
    const raw = rawShops[i];
    const categoryName = (raw.category || '其他').trim();
    let category = await categoryRepo.findOne({ where: { name: categoryName } });
    if (!category) {
      category = await categoryRepo.save(
        categoryRepo.create({ name: categoryName, sort: 99, status: 'active' }),
      );
    }

    let status: ShopStatus = ['pending', 'published', 'offline'].includes(raw.status)
      ? raw.status
      : 'published';
    // 示例数据中安排 1 条待审核、1 条已下架，用于验证公开接口过滤
    if (i === rawShops.length - 2) status = 'pending';
    if (i === rawShops.length - 1) status = 'offline';

    const shop = await shopRepo.save(
      shopRepo.create({
        name: String(raw.name).trim(),
        categoryId: category.id,
        location: raw.location || '',
        price: Number(raw.price) || 0,
        rating: Number(raw.rating) || 0,
        businessHours: raw.businessHours || '',
        tags: Array.isArray(raw.tags) ? raw.tags : [],
        description: raw.description || '',
        imageUrl: raw.imageUrl || '',
        status,
      }),
    );

    const dishNames: string[] = Array.isArray(raw.recommendedDishes)
      ? raw.recommendedDishes.filter((n: any) => typeof n === 'string' && n.trim())
      : [];
    if (dishNames.length) {
      await dishRepo.save(
        dishNames.map((name, index) =>
          dishRepo.create({
            shopId: shop.id,
            name,
            price: Number(raw.price) || 0,
            description: '',
            sort: index,
          }),
        ),
      );
    }
    created += 1;
  }

  console.log(
    `[seed] 已导入示例店铺 ${created} 条（8 条 published、1 条 pending、1 条 offline）`,
  );
  await dataSource.destroy();
}

seed().catch(async (error) => {
  console.error('[seed] 失败：', error);
  try {
    await dataSource.destroy();
  } catch {
    // ignore
  }
  process.exit(1);
});
