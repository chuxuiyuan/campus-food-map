#!/usr/bin/env python3
"""v0.7.0 Supabase RLS 策略本地验证脚本（本地 PostgreSQL，仅在开发环境使用）。

做法：创建临时数据库 + 模拟 Supabase 的 auth.users / auth.uid() 与 anon / authenticated 角色，
执行 server/sql/schema.sql 后分别以 anon、普通用户、管理员身份断言权限边界，结束后清理临时库。
用法：cd server && python3 scripts/rls-test.py
"""
import os
import pathlib
import subprocess
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent


def load_local_env():
    env = {}
    env_file = ROOT / '.env'
    if env_file.exists():
        for line in env_file.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith('#') or '=' not in line:
                continue
            key, value = line.split('=', 1)
            env[key.strip()] = value.strip()
    return env


ENV = load_local_env()
DB_HOST = os.environ.get('DB_HOST', ENV.get('DB_HOST', '127.0.0.1'))
DB_PORT = os.environ.get('DB_PORT', ENV.get('DB_PORT', '5432'))
DB_USER = os.environ.get('DB_USER', ENV.get('DB_USER', 'postgres'))
DB_PASSWORD = os.environ.get('DB_PASSWORD', ENV.get('DB_PASSWORD', ''))
TEST_DB = 'campus_food_rls_test'
SCHEMA_SQL = (ROOT / 'sql' / 'schema.sql').read_text()

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print(f'FAIL  {name}  {detail}')
        sys.exit(1)
    passed += 1
    print(f'PASS  {name}')


def psql(sql, db=TEST_DB, expect_error=False):
    env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    cmd = [
        'psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', db,
        '-v', 'ON_ERROR_STOP=1', '-At', '-q', '-c', sql,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, env=env)
    if expect_error:
        return result.returncode != 0, result.stderr
    if result.returncode != 0:
        print('SQL ERROR:', result.stderr)
        sys.exit(1)
    return result.stdout.strip()


def as_role(role, sub, sql, expect_error=False):
    setting = f"SET LOCAL request.jwt.claim.sub = '{sub}';" if sub else "SET LOCAL request.jwt.claim.sub = '';"
    wrapped = f'BEGIN; SET LOCAL ROLE {role}; {setting} {sql}; COMMIT;'
    return psql(wrapped, expect_error=expect_error)


def main():
    psql(f'DROP DATABASE IF EXISTS {TEST_DB};', db='postgres')
    psql(f'CREATE DATABASE {TEST_DB};', db='postgres')

    # 创建模拟 Supabase 角色（集群级；已存在则复用）
    for role in ('anon', 'authenticated'):
        exists = psql(f"SELECT 1 FROM pg_roles WHERE rolname='{role}';", db='postgres')
        if not exists:
            psql(f'CREATE ROLE {role} NOLOGIN;', db='postgres')

    # 创建模拟 auth schema（Supabase 项目中由 Supabase 提供）
    psql(
        """
        CREATE SCHEMA auth;
        CREATE TABLE auth.users (
          id UUID PRIMARY KEY,
          email TEXT,
          raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb
        );
        CREATE OR REPLACE FUNCTION auth.uid() RETURNS UUID
        LANGUAGE sql STABLE AS $$
          SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
        $$;
        GRANT USAGE ON SCHEMA auth TO anon, authenticated;
        GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
        """
    )

    # 执行完整 schema.sql（包含 v0.6 RLS 策略块）
    env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    result = subprocess.run(
        ['psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', TEST_DB,
         '-v', 'ON_ERROR_STOP=1', '-f', str(ROOT / 'sql' / 'schema.sql')],
        capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        print(result.stderr)
        print('FAIL  schema.sql 执行失败')
        sys.exit(1)
    print('PASS  schema.sql（含 RLS 策略块）执行成功')

    user1 = str(uuid.uuid4())
    user2 = str(uuid.uuid4())
    admin = str(uuid.uuid4())

    # 插入 auth.users 触发 profiles 自动创建（角色默认 user，忽略元数据中的 role）
    psql(
        f"""
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('{user1}', 'u1@campus.edu', '{{"nickname":"同学一","role":"admin"}}'),
          ('{user2}', 'u2@campus.edu', '{{"nickname":"同学二"}}'),
          ('{admin}', 'admin@campus.edu', '{{"nickname":"管理员"}}');
        UPDATE profiles SET role = 'super_admin' WHERE id = '{admin}';
        INSERT INTO categories (id, name, status) VALUES
          (1, '快餐', 'active'), (2, '停用分类', 'inactive');
        INSERT INTO shops (id, name, category_id, status, source, submitted_by, reviewed_by) VALUES
          (101, '已上架店铺', 1, 'published', 'admin', NULL, '{admin}'),
          (102, '待审核-同学一', 1, 'pending', 'user', '{user1}', NULL),
          (103, '已驳回-同学一', 1, 'rejected', 'user', '{user1}', '{admin}'),
          (104, '已下架店铺', 1, 'offline', 'admin', NULL, NULL),
          (105, '停用分类店铺', 2, 'published', 'admin', NULL, NULL),
          (106, '待审核-同学二', 1, 'pending', 'user', '{user2}', NULL);
        INSERT INTO rankings (id, title, status) VALUES
          (201, '已发布榜单', 'published'), (202, '草稿榜单', 'draft');
        INSERT INTO ranking_items (ranking_id, shop_id, sort) VALUES
          (201, 101, 1), (201, 102, 2), (202, 101, 1);
        INSERT INTO reviews (shop_id, device_id, nickname, rating, content, status) VALUES
          (101, 'device_test_01', '匿名同学', 5, '公开评价', 'published'),
          (101, 'device_test_01', '匿名同学', 1, '隐藏评价', 'hidden');
        INSERT INTO shop_reviews (shop_id, status, reason, reviewer_id) VALUES
          (103, 'rejected', '图片不清晰', '{admin}');
        INSERT INTO favorites (user_id, shop_id) VALUES ('{user1}', 101);
        INSERT INTO posts (id, user_id, author_id, author_name, title, content, status) VALUES
          (301, '{user1}', '{user1}', '同学一', '公开帖子一', '公开内容一', 'published'),
          (302, '{user1}', '{user1}', '同学一', '已隐藏帖子', '隐藏内容', 'hidden'),
          (303, '{user2}', '{user2}', '同学二', '公开帖子二', '公开内容二', 'published');
        INSERT INTO post_comments (id, post_id, user_id, author_id, author_name, content, status) VALUES
          (401, 301, '{user1}', '{user1}', '同学一', '公开评论', 'published'),
          (402, 301, '{user2}', '{user2}', '同学二', '隐藏评论', 'hidden');
        INSERT INTO post_likes (post_id, user_id) VALUES (301, '{user1}');
        INSERT INTO votes (id, post_id, user_id, title, status) VALUES
          (501, 301, '{user1}', '公开投票', 'published'),
          (502, 301, '{user1}', '隐藏投票', 'hidden');
        INSERT INTO vote_options (id, vote_id, text, sort) VALUES
          (601, 501, '选项 A', 1),
          (602, 501, '选项 B', 2),
          (603, 502, '隐藏选项', 1);
        INSERT INTO vote_records (vote_id, option_id, user_id) VALUES (501, 601, '{user1}');
        INSERT INTO reports (id, reporter_id, target_type, target_id, reason, status) VALUES
          (701, '{user1}', 'post', 303, '测试举报一', 'pending'),
          (702, '{user2}', 'post', 301, '测试举报二', 'pending');
        SELECT setval('categories_id_seq', 10);
        SELECT setval('shops_id_seq', 200);
        SELECT setval('rankings_id_seq', 300);
        """
    )

    # 触发器验证
    role_of_user1 = psql(f"SELECT role FROM profiles WHERE id='{user1}';")
    check('新用户触发器创建 profile 且角色固定为 user（忽略元数据 role）', role_of_user1 == 'user', role_of_user1)

    # ── anon（游客）──
    out = as_role('anon', '', 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM shops')
    check('RLS：游客仅能读取 published 且分类 active 的店铺', out == '101', out)
    out = as_role('anon', '', 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM rankings')
    check('RLS：游客仅能读取 published 榜单', out == '201', out)
    out = as_role('anon', '', 'SELECT string_agg(shop_id::text, \',\' ORDER BY shop_id) FROM ranking_items')
    check('RLS：游客仅能读取已发布榜单中的已上架店铺条目', out == '101', out)
    out = as_role('anon', '', 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM categories')
    check('RLS：游客仅能读取 active 分类', out == '1', out)
    out = as_role('anon', '', 'SELECT count(*) FROM reviews')
    check('RLS：游客仅能读取 published 评价', out == '1', out)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM profiles', expect_error=True)
    check('RLS：游客无权读取 profiles', err)
    err, _ = as_role('anon', '', "INSERT INTO shops (name, category_id) VALUES ('游客非法提交', 1)", expect_error=True)
    check('RLS：游客无权写入 shops', err)
    err, _ = as_role('anon', '', "INSERT INTO favorites (user_id, shop_id) VALUES ('%s', 101)" % user1, expect_error=True)
    check('RLS：游客无权写入 favorites', err)
    out = as_role('anon', '', "SELECT string_agg(id::text, ',' ORDER BY id) FROM posts")
    check('RLS：游客仅能读取 published 帖子', out == '301,303', out)
    out = as_role('anon', '', 'SELECT count(*) FROM post_comments')
    check('RLS：游客仅能读取 published 评论', out == '1', out)
    out = as_role('anon', '', "SELECT string_agg(id::text, ',' ORDER BY id) FROM votes")
    check('RLS：游客仅能读取 published 投票', out == '501', out)
    out = as_role('anon', '', 'SELECT count(*) FROM vote_options')
    check('RLS：游客仅能读取已发布投票的选项', out == '2', out)
    err, _ = as_role('anon', '', "INSERT INTO posts (user_id, title, content) VALUES ('%s', '游客发帖', '内容')" % user1, expect_error=True)
    check('RLS：游客无权写入 posts', err)
    err, _ = as_role('anon', '', "INSERT INTO post_comments (post_id, user_id, content) VALUES (301, '%s', '游客评论')" % user1, expect_error=True)
    check('RLS：游客无权写入 post_comments', err)
    err, _ = as_role('anon', '', "INSERT INTO post_likes (post_id, user_id) VALUES (301, '%s')" % user1, expect_error=True)
    check('RLS：游客无权写入 post_likes', err)
    err, _ = as_role('anon', '', "SELECT count(*) FROM vote_records", expect_error=True)
    check('RLS：游客无权读取 vote_records', err)
    err, _ = as_role('anon', '', "SELECT count(*) FROM reports", expect_error=True)
    check('RLS：游客无权读取 reports', err)

    # ── 普通用户 user1 ──
    out = as_role('authenticated', user1, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM shops')
    check(
        'RLS：普通用户看到公开店铺 + 自己的全部提交（看不到他人 pending）',
        out == '101,102,103',
        out,
    )
    out = as_role('authenticated', user1, 'SELECT count(*) FROM profiles')
    check('RLS：普通用户仅能读取自己的 profile', out == '1', out)
    err, _ = as_role('authenticated', user1, f"UPDATE profiles SET role='super_admin' WHERE id='{user1}'", expect_error=True)
    check('RLS：普通用户无法修改自己的 role（列权限限制）', err)
    out = as_role('authenticated', user1, f"UPDATE profiles SET nickname='新昵称' WHERE id='{user1}' RETURNING nickname")
    check('RLS：普通用户可修改自己的 nickname', out == '新昵称', out)
    out = as_role('authenticated', user1, f"UPDATE profiles SET nickname='越权' WHERE id='{user2}' RETURNING id")
    check('RLS：普通用户无法修改他人 profile', out == '', out)
    out = as_role(
        'authenticated', user1,
        "INSERT INTO shops (name, category_id, status, source, submitted_by) "
        "VALUES ('合法提交', 1, 'pending', 'user', '%s') RETURNING status" % user1,
    )
    check('RLS：普通用户可提交 pending 店铺且 submitted_by 为本人', out == 'pending', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO shops (name, category_id, status, source, submitted_by) "
        "VALUES ('越权直上架', 1, 'published', 'user', '%s')" % user1,
        expect_error=True,
    )
    check('RLS：普通用户不能直接插入 published 店铺', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO shops (name, category_id, status, source, submitted_by) "
        "VALUES ('冒名提交', 1, 'pending', 'user', '%s')" % user2,
        expect_error=True,
    )
    check('RLS：普通用户不能冒用他人 submitted_by', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO shops (name, category_id, status, source, submitted_by) "
        "VALUES ('伪造来源', 1, 'pending', 'admin', '%s')" % user1,
        expect_error=True,
    )
    check('RLS：普通用户不能伪造 source=admin', err)
    out = as_role('authenticated', user1, "UPDATE shops SET status='published' WHERE id=102 RETURNING id")
    check('RLS：普通用户不能更新店铺状态', out == '', out)
    out = as_role('authenticated', user1, 'SELECT string_agg(shop_id::text, \',\') FROM favorites')
    check('RLS：普通用户仅能读取自己的收藏', out == '101', out)
    out = as_role('authenticated', user1, "INSERT INTO favorites (user_id, shop_id) VALUES ('%s', 104) RETURNING shop_id" % user1)
    check('RLS：可管理自己的收藏（新增）', out == '104', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO favorites (user_id, shop_id) VALUES ('%s', 101)" % user2,
        expect_error=True,
    )
    check('RLS：不能写入他人的收藏', err)
    out = as_role('authenticated', user1, f"DELETE FROM favorites WHERE user_id='{user2}' RETURNING user_id")
    check('RLS：不能删除他人的收藏', out == '', out)
    out = as_role('authenticated', user1, 'SELECT count(*) FROM shop_reviews')
    check('RLS：普通用户仅能查看自己店铺的审核记录', out == '1', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO rankings (title, status) VALUES ('越权榜单', 'published')",
        expect_error=True,
    )
    check('RLS：普通用户不能管理榜单', err)

    # 社区帖子 / 评论 / 点赞 / 投票 / 举报（v0.7）
    out = as_role('authenticated', user1, "SELECT string_agg(id::text, ',' ORDER BY id) FROM posts")
    check('RLS：普通用户看到公开帖子 + 自己的隐藏帖子（看不到他人隐藏帖）', out == '301,302,303', out)
    out = as_role(
        'authenticated', user1,
        "INSERT INTO posts (user_id, author_id, author_name, title, content) "
        "VALUES ('%s', '%s', '新昵称', '同学一发帖', '内容') RETURNING status" % (user1, user1),
    )
    check('RLS：普通用户可发布自己的帖子且默认 published（author_id / author_name 来自本人资料）', out == 'published', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO posts (user_id, author_id, author_name, title, content) "
        "VALUES ('%s', '%s', '新昵称', '冒名发帖', '内容')" % (user2, user2),
        expect_error=True,
    )
    check('RLS：普通用户不能冒用他人 user_id / author_id 发帖', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO posts (user_id, author_id, author_name, title, content) "
        "VALUES ('%s', '%s', '新昵称', '伪造 author_id', '内容')" % (user1, user2),
        expect_error=True,
    )
    check('RLS：普通用户不能伪造 author_id', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO posts (user_id, author_id, author_name, title, content) "
        "VALUES ('%s', '%s', '冒充昵称', '伪造昵称', '内容')" % (user1, user1),
        expect_error=True,
    )
    check('RLS：普通用户不能伪造 author_name（必须与 profiles.nickname 一致）', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO posts (user_id, author_id, author_name, title, content, status) "
        "VALUES ('%s', '%s', '新昵称', '直接隐藏', '内容', 'hidden')" % (user1, user1),
        expect_error=True,
    )
    check('RLS：普通用户发帖不能直接指定非 published 状态', err)
    out = as_role('authenticated', user1, "UPDATE posts SET title='越权修改' WHERE id=303 RETURNING id")
    check('RLS：普通用户不能修改他人帖子', out == '', out)
    out = as_role(
        'authenticated', user1,
        "UPDATE posts SET title='正常修改', author_name='新昵称' WHERE id=301 RETURNING title",
    )
    check('RLS：普通用户可修改自己的帖子（昵称同步为当前资料昵称）', out == '正常修改', out)
    err, _ = as_role(
        'authenticated', user1,
        "UPDATE posts SET status='hidden' WHERE id=301 RETURNING id",
        expect_error=True,
    )
    check('RLS：普通用户不能通过更新把帖子改为非 published 状态', err)
    out = as_role('authenticated', user1, "DELETE FROM posts WHERE id=303 RETURNING id")
    check('RLS：普通用户不能删除他人帖子', out == '', out)
    out = as_role('authenticated', user1, "SELECT count(*) FROM post_comments")
    check('RLS：普通用户仅能读取公开评论 + 自己的评论', out == '1', out)
    out = as_role(
        'authenticated', user1,
        "INSERT INTO post_comments (post_id, user_id, author_id, author_name, content) "
        "VALUES (301, '%s', '%s', '新昵称', '我的评论') RETURNING status" % (user1, user1),
    )
    check('RLS：普通用户可在公开帖子下发表自己的评论', out == 'published', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO post_comments (post_id, user_id, author_id, author_name, content) "
        "VALUES (302, '%s', '%s', '新昵称', '隐藏帖评论')" % (user1, user1),
        expect_error=True,
    )
    check('RLS：普通用户不能评论已隐藏帖子', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO post_comments (post_id, user_id, author_id, author_name, content) "
        "VALUES (301, '%s', '%s', '同学二', '冒名评论')" % (user2, user2),
        expect_error=True,
    )
    check('RLS：普通用户不能冒用他人 user_id / author_id 评论', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO post_comments (post_id, user_id, author_id, author_name, content) "
        "VALUES (301, '%s', '%s', '冒充昵称', '伪造昵称评论')" % (user1, user1),
        expect_error=True,
    )
    check('RLS：普通用户不能伪造评论 author_name', err)
    out = as_role('authenticated', user1, "INSERT INTO post_likes (post_id, user_id) VALUES (303, '%s') RETURNING post_id" % user1)
    check('RLS：普通用户可点赞公开帖子', out == '303', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO post_likes (post_id, user_id) VALUES (301, '%s')" % user1,
        expect_error=True,
    )
    check('RLS：同一用户对同一帖子不能重复点赞（唯一约束）', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO post_likes (post_id, user_id) VALUES (303, '%s')" % user2,
        expect_error=True,
    )
    check('RLS：普通用户不能冒用他人 user_id 点赞', err)
    out = as_role('authenticated', user1, "DELETE FROM post_likes WHERE post_id=301 AND user_id='%s' RETURNING user_id" % user2)
    check('RLS：普通用户不能删除他人点赞', out == '', out)
    out = as_role('authenticated', user1, "INSERT INTO votes (post_id, user_id, title) VALUES (301, '%s', '我的投票') RETURNING status" % user1)
    check('RLS：普通用户可创建自己的投票', out == 'published', out)
    out = as_role('authenticated', user1, "INSERT INTO vote_options (vote_id, text) VALUES (501, '选项 C') RETURNING text")
    check('RLS：普通用户可为自己投票添加选项', out == '选项 C', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO vote_options (vote_id, text) VALUES (502, '越权选项')",
        expect_error=True,
    )
    check('RLS：普通用户不能给隐藏投票添加选项', err)
    out = as_role('authenticated', user1, 'SELECT count(*) FROM vote_records')
    check('RLS：普通用户仅能读取自己的投票记录', out == '1', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO vote_records (vote_id, option_id, user_id) VALUES (501, 602, '%s')" % user1,
        expect_error=True,
    )
    check('RLS：同一用户对同一投票不能重复投票（唯一约束）', err)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO vote_records (vote_id, option_id, user_id) VALUES (501, 602, '%s')" % user2,
        expect_error=True,
    )
    check('RLS：普通用户不能冒用他人 user_id 写入投票记录', err)
    out = as_role(
        'authenticated', user1,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'post', 303, '我的举报') RETURNING status" % user1,
    )
    check('RLS：普通用户可提交自己的举报且默认 pending', out == 'pending', out)
    err, _ = as_role(
        'authenticated', user1,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason, status) VALUES ('%s', 'post', 303, '越权处理', 'resolved')" % user1,
        expect_error=True,
    )
    check('RLS：普通用户不能伪造已处理状态的举报', err)
    out = as_role('authenticated', user1, "SELECT string_agg(id::text, ',' ORDER BY id) FROM reports")
    check('RLS：普通用户仅能读取自己的举报', out == '1,701', out)

    # 普通用户 user2 投票 / 互动
    out = as_role('authenticated', user2, "INSERT INTO vote_records (vote_id, option_id, user_id) VALUES (501, 602, '%s') RETURNING option_id" % user2)
    check('RLS：其他普通用户可对同一投票投另一票', out == '602', out)
    err, _ = as_role(
        'authenticated', user2,
        "INSERT INTO vote_records (vote_id, option_id, user_id) VALUES (501, 601, '%s')" % user2,
        expect_error=True,
    )
    check('RLS：同一用户重复投同一投票被唯一约束拒绝', err)
    out = as_role('authenticated', user2, 'SELECT count(*) FROM vote_records')
    check('RLS：普通用户无法看到他人的投票记录', out == '1', out)
    out = as_role('authenticated', user2, "SELECT count(*) FROM reports")
    check('RLS：普通用户无法看到他人的举报', out == '1', out)

    # ── 管理员 admin ──
    out = as_role('authenticated', admin, 'SELECT count(*) FROM shops')
    check('RLS：管理员可查看全部状态店铺', out == '7', out)
    out = as_role('authenticated', admin, "UPDATE shops SET status='published', reviewed_by='%s' WHERE id=102 RETURNING status" % admin)
    check('RLS：管理员可审核店铺（更新状态）', out == 'published', out)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO shop_reviews (shop_id, status, reason, reviewer_id) VALUES (102, 'approved', '', '%s') RETURNING status" % admin,
    )
    check('RLS：管理员可写入审核记录', out == 'approved', out)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO rankings (title, status) VALUES ('管理员新榜单', 'draft') RETURNING status",
    )
    check('RLS：管理员可管理榜单', out == 'draft', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM profiles')
    check('RLS：管理员可查看全部 profiles', out == '3', out)
    err, _ = as_role('authenticated', admin, f"UPDATE profiles SET role='user' WHERE id='{admin}'", expect_error=True)
    check('RLS：管理员也无法通过 PostgREST 修改角色（角色仅由数据库配置）', err)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM posts')
    check('RLS：管理员可查看全部帖子（含隐藏）', out == '4', out)
    out = as_role('authenticated', admin, "UPDATE posts SET status='hidden' WHERE id=303 RETURNING status")
    check('RLS：管理员可下架违规帖子', out == 'hidden', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM post_comments')
    check('RLS：管理员可查看全部评论（含隐藏）', out == '3', out)
    out = as_role('authenticated', admin, "UPDATE post_comments SET status='hidden' WHERE id=401 RETURNING status")
    check('RLS：管理员可隐藏违规评论', out == 'hidden', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM reports')
    check('RLS：管理员可查看全部举报', out == '3', out)
    out = as_role('authenticated', admin, "UPDATE reports SET status='resolved', handled_by='%s', handled_at=NOW() WHERE id=701 RETURNING status" % admin)
    check('RLS：管理员可处理举报', out == 'resolved', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM vote_records')
    check('RLS：管理员可查看全部投票记录', out == '2', out)

    print(f'\nRLS 全部通过：{passed} 项')

    # 清理临时数据库与临时角色
    psql(f'DROP DATABASE IF EXISTS {TEST_DB};', db='postgres')
    for role in ('anon', 'authenticated'):
        psql(f'DROP ROLE IF EXISTS {role};', db='postgres')


if __name__ == '__main__':
    main()
