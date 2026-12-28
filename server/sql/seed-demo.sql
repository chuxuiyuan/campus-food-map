-- 校园食集（Campus Eats） v0.3.0 · 测试分类与示例店铺数据（Supabase SQL Editor 可重复执行）
-- 不包含管理员账号与密码：管理员由 Railway 后端首次启动时按 ADMIN_USERNAME / ADMIN_PASSWORD 创建（bcrypt）。
-- 数据来源：server/data/sample-shops.json（8 家 published、1 家 pending、1 家 offline，用于验证公开接口过滤）。

BEGIN;

INSERT INTO categories (name, icon, sort, status) VALUES
  ('快餐', 'fastfood', 1, 'active'),
  ('面食', 'noodles', 2, 'active'),
  ('小吃', 'snack', 3, 'active'),
  ('奶茶饮品', 'drink', 4, 'active'),
  ('烧烤', 'bbq', 5, 'active'),
  ('早餐', 'breakfast', 6, 'active'),
  ('夜宵', 'night', 7, 'active'),
  ('其他', 'more', 8, 'active')
ON CONFLICT (name) DO NOTHING;

-- 一食堂黄焖鸡
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '一食堂黄焖鸡', c.id, '一食堂一楼', 12.0, 4.5, '10:00-20:00', ARRAY['下饭','鸡肉']::text[], '分量比较足', '', 'published'
  FROM categories c WHERE c.name = '快餐'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '一食堂黄焖鸡')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 12.0, '', d.sort FROM s CROSS JOIN (VALUES ('黄焖鸡', 0),('米饭', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 东门烤冷面
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '东门烤冷面', c.id, '东门小吃街', 8.0, 4.2, '17:00-22:00', ARRAY['夜宵']::text[], '可以加肠', '', 'published'
  FROM categories c WHERE c.name = '小吃'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '东门烤冷面')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 8.0, '', d.sort FROM s CROSS JOIN (VALUES ('烤冷面加蛋', 0)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 二食堂兰州拉面
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '二食堂兰州拉面', c.id, '二食堂二楼', 13.0, 4.4, '07:30-21:00', ARRAY['汤面','清淡']::text[], '汤头清爽，可免费加面', '', 'published'
  FROM categories c WHERE c.name = '面食'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '二食堂兰州拉面')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 13.0, '', d.sort FROM s CROSS JOIN (VALUES ('牛肉拉面', 0),('加蛋', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 教学楼旁茶语
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '教学楼旁茶语', c.id, '第三教学楼一层', 10.0, 4.6, '09:00-21:30', ARRAY['奶茶','自习']::text[], '支持少糖去冰，课间出杯快', '', 'published'
  FROM categories c WHERE c.name = '奶茶饮品'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '教学楼旁茶语')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 10.0, '', d.sort FROM s CROSS JOIN (VALUES ('茉莉奶绿', 0),('芋泥波波', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 南门炭火烧烤
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '南门炭火烧烤', c.id, '南门外商业街', 35.0, 4.3, '18:00-01:00', ARRAY['夜宵','聚餐']::text[], '适合宿舍聚餐，支持打包', '', 'published'
  FROM categories c WHERE c.name = '烧烤'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '南门炭火烧烤')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 35.0, '', d.sort FROM s CROSS JOIN (VALUES ('烤五花', 0),('烤茄子', 1),('冰镇啤酒', 2)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 宿舍区早阳豆浆
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '宿舍区早阳豆浆', c.id, '七号宿舍楼东侧', 6.0, 4.1, '06:00-10:30', ARRAY['早餐','便宜']::text[], '早起第一站，排队快', '', 'published'
  FROM categories c WHERE c.name = '早餐'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '宿舍区早阳豆浆')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 6.0, '', d.sort FROM s CROSS JOIN (VALUES ('现磨豆浆', 0),('油条', 1),('茶叶蛋', 2)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 操场夜市炒粉
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '操场夜市炒粉', c.id, '操场西侧夜市', 11.0, 4.0, '20:00-23:30', ARRAY['夜宵','锅气']::text[], '现炒锅气足，夜跑后补给', '', 'published'
  FROM categories c WHERE c.name = '夜宵'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '操场夜市炒粉')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 11.0, '', d.sort FROM s CROSS JOIN (VALUES ('鸡蛋炒粉', 0),('加辣', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 图书馆轻食盒
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '图书馆轻食盒', c.id, '图书馆负一层', 22.0, 4.7, '10:00-21:00', ARRAY['轻食','减脂']::text[], '标注热量，适合减脂期', '', 'published'
  FROM categories c WHERE c.name = '其他'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '图书馆轻食盒')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 22.0, '', d.sort FROM s CROSS JOIN (VALUES ('鸡胸藜麦碗', 0),('牛油果沙拉', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 三食堂麻辣香锅
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '三食堂麻辣香锅', c.id, '三食堂一楼', 18.0, 4.4, '10:30-20:30', ARRAY['下饭','辣']::text[], '荤素自选，微辣也够味', '', 'pending'
  FROM categories c WHERE c.name = '快餐'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '三食堂麻辣香锅')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 18.0, '', d.sort FROM s CROSS JOIN (VALUES ('自选香锅', 0),('米饭', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

-- 西门手作煎饼
WITH s AS (
  INSERT INTO shops (name, category_id, location, price, rating, business_hours, tags, description, image_url, status)
  SELECT '西门手作煎饼', c.id, '西门学生街', 9.0, 4.5, '07:00-20:00', ARRAY['煎饼','加薄脆']::text[], '现摊现做，薄脆很香', '', 'offline'
  FROM categories c WHERE c.name = '小吃'
    AND NOT EXISTS (SELECT 1 FROM shops x WHERE x.name = '西门手作煎饼')
  RETURNING id
)
INSERT INTO dishes (shop_id, name, price, description, sort)
SELECT s.id, d.name, 9.0, '', d.sort FROM s CROSS JOIN (VALUES ('双蛋煎饼', 0),('烤肠', 1)) AS d(name, sort)
WHERE NOT EXISTS (SELECT 1 FROM dishes x WHERE x.shop_id = s.id);

COMMIT;
