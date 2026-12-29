#!/usr/bin/env python3
"""v0.9.0 新增表 RLS 策略本地验证脚本（本地 PostgreSQL，仅开发测试使用）。

覆盖：shop_ratings / admin_shop_ratings / shop_rating_audit / admin_operation_logs
以及评分修改、删除、审核与帖子置顶字段保护。用法：
  cd server && DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_9_0-test.py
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
DB_PASSWORD = os.environ.get('DB_PASSWORD', ENV.get('DB_PASSWORD', 'postgres'))
TEST_DB = 'campus_food_rls_v090_test'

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
    for role in ('anon', 'authenticated'):
        exists = psql(f"SELECT 1 FROM pg_roles WHERE rolname='{role}';", db='postgres')
        if not exists:
            psql(f'CREATE ROLE {role} NOLOGIN;', db='postgres')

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
    check('schema.sql（含 v0.9 RLS 策略块）执行成功', True)

    u1, u2, outsider, admin = (str(uuid.uuid4()) for _ in range(4))
    psql(
        f"""
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('{u1}', 'u1@campus.edu', '{{"nickname":"评分同学一"}}'),
          ('{u2}', 'u2@campus.edu', '{{"nickname":"评分同学二"}}'),
          ('{outsider}', 'u3@campus.edu', '{{"nickname":"路人三"}}'),
          ('{admin}', 'admin@campus.edu', '{{"nickname":"评分管理员"}}');
        UPDATE profiles SET role = 'super_admin' WHERE id = '{admin}';
        INSERT INTO categories (id, name, status) VALUES (1, '快餐', 'active');
        INSERT INTO shops (id, name, category_id, status) VALUES
          (101, '公开店铺一', 1, 'published'),
          (102, '公开店铺二', 1, 'published'),
          (103, '下架店铺', 1, 'offline'),
          (104, '待审核店铺', 1, 'pending');
        INSERT INTO shop_ratings (id, shop_id, user_id, score, review, status, hidden_reason) VALUES
          (1, 101, '{u1}', 4.5, '公开有效评分', 'active', ''),
          (2, 101, '{u2}', 1.0, '已隐藏评分', 'hidden', '疑似刷分'),
          (3, 102, '{u2}', 5.0, '公开店铺二评分', 'active', ''),
          (4, 103, '{u1}', 3.5, '下架店铺评分', 'active', '');
        INSERT INTO admin_shop_ratings (id, shop_id, admin_id, score, comment) VALUES
          (1, 101, '{admin}', 4.5, '平台测评');
        INSERT INTO shop_rating_audit (id, shop_id, rating_id, operator_id, operator_role, action, old_score, new_score, reason) VALUES
          (1, 101, 2, '{admin}', 'admin', 'hide', 1.0, 1.0, '疑似刷分');
        INSERT INTO admin_operation_logs (id, admin_id, action, target_type, target_id, reason) VALUES
          (1, '{admin}', 'pin', 'post', '1', '置顶测试');
        INSERT INTO posts (id, user_id, author_id, author_name, title, content, status, is_pinned) VALUES
          (1, '{u1}', '{u1}', '评分同学一', '帖子一', '内容', 'published', FALSE);
        SELECT setval('shop_ratings_id_seq', 10);
        SELECT setval('admin_shop_ratings_id_seq', 10);
        SELECT setval('shop_rating_audit_id_seq', 10);
        SELECT setval('admin_operation_logs_id_seq', 10);
        """
    )

    # ── 游客公开读取 ──
    out = as_role('anon', '', 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM shop_ratings')
    check('RLS：游客只能查看公开店铺 status=active 的评分', out == '1,3', out)
    out = as_role('anon', '', 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM admin_shop_ratings')
    check('RLS：游客可查看公开店铺的平台测评', out == '1', out)
    err, _ = as_role('anon', '', f"INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (101, '{u1}', 5, '游客')", expect_error=True)
    check('RLS：游客不能提交评分', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM shop_rating_audit', expect_error=True)
    check('RLS：游客无权读取评分审计表', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM admin_operation_logs', expect_error=True)
    check('RLS：游客无权读取操作日志表', err)

    # ── 用户评分写入与隔离 ──
    out = as_role(
        'authenticated', outsider,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (101, '%s', 4.5, '我的评分') RETURNING user_id" % outsider,
    )
    check('RLS：登录用户可提交自己的评分', out == outsider, out)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (102, '%s', 5, '冒名评分')" % u1,
        expect_error=True,
    )
    check('RLS：禁止冒用他人 user_id 提交评分', err)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (103, '%s', 5, '下架店评分')" % outsider,
        expect_error=True,
    )
    check('RLS：不能为下架 / 非公开店铺提交评分', err)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (102, '%s', 5, '重复评分')" % u2,
        expect_error=True,
    )
    check('RLS：同一用户同一店铺唯一约束拒绝重复评分', err)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (102, '%s', 4.3, '非半星评分')" % outsider,
        expect_error=True,
    )
    check('约束：评分为 1–5 且仅支持 0.5 半星步进', err)
    out = as_role(
        'authenticated', u1,
        "UPDATE shop_ratings SET score = 5.0, review = '修改自己的评分' WHERE id = 1 RETURNING score",
    )
    check('RLS：用户可以修改自己的评分与评价', out == '5.0', out)
    out = as_role(
        'authenticated', u1,
        "UPDATE shop_ratings SET score = 1.0 WHERE id = 3 RETURNING id",
    )
    check('RLS：用户不能修改他人的评分', out == '', out)
    err, _ = as_role(
        'authenticated', u1,
        "UPDATE shop_ratings SET status = 'hidden' WHERE id = 1",
        expect_error=True,
    )
    check('RLS：普通用户不能隐藏 / 修改评分状态（列权限限制）', err)
    err, _ = as_role(
        'authenticated', u1,
        "UPDATE shop_ratings SET shop_id = 102 WHERE id = 1",
        expect_error=True,
    )
    check('RLS：普通用户不能修改评分店铺 / 用户归属', err)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM shop_ratings WHERE id = 1')
    check('RLS：用户可查看自己的评分记录', out == '1', out)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM shop_ratings WHERE user_id = \'%s\' AND status = \'hidden\'' % u2)
    check('RLS：用户不能查看他人的隐藏评分', out == '0', out)
    out = as_role('authenticated', u1, 'DELETE FROM shop_ratings WHERE id = 3 RETURNING id')
    check('RLS：用户不能删除他人的评分', out == '', out)
    out = as_role('authenticated', outsider, 'DELETE FROM shop_ratings WHERE shop_id = 101 AND user_id = \'%s\' RETURNING id' % outsider)
    check('RLS：用户可以删除自己的评分', out == '11', out)

    # ── 平台测评权限 ──
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO admin_shop_ratings (shop_id, admin_id, score, comment) VALUES (102, '%s', 5, '越权测评')" % u1,
        expect_error=True,
    )
    check('RLS：普通用户不能设置平台测评', err)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO admin_shop_ratings (shop_id, admin_id, score, comment) VALUES (102, '%s', 5, '管理员测评') RETURNING admin_id" % admin,
    )
    check('RLS：管理员可设置平台测评（单独存储）', out == admin, out)
    out = as_role('authenticated', admin, "UPDATE admin_shop_ratings SET score = 4.0 WHERE shop_id = 102 AND admin_id = '%s' RETURNING score" % admin)
    check('RLS：管理员可修改平台测评', out == '4.0', out)
    out = as_role('authenticated', admin, "DELETE FROM admin_shop_ratings WHERE shop_id = 102 AND admin_id = '%s' RETURNING admin_id" % admin)
    check('RLS：管理员可删除平台测评', out == admin, out)

    # ── 管理员评分审核与审计 ──
    out = as_role('authenticated', admin, 'SELECT count(*) FROM shop_ratings')
    check('RLS：管理员可查看全部用户评分（含隐藏 / 下架店铺）', out == '4', out)
    out = as_role(
        'authenticated', admin,
        "UPDATE shop_ratings SET status = 'hidden', hidden_reason = '恶意评分', handled_by = '%s', handled_at = NOW() WHERE id = 1 RETURNING status" % admin,
    )
    check('RLS：管理员可隐藏疑似恶意评分', out == 'hidden', out)
    out = as_role('authenticated', admin, "UPDATE shop_ratings SET status = 'active', hidden_reason = '' WHERE id = 1 RETURNING status")
    check('RLS：管理员可恢复误处理评分', out == 'active', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM shop_rating_audit')
    check('RLS：管理员可查看评分审计记录', out == '1', out)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO shop_rating_audit (shop_id, rating_id, operator_id, operator_role, action, old_score, new_score, reason) VALUES (101, 1, '%s', 'admin', 'restore', 1.0, 1.0, '恢复') RETURNING id" % admin,
    )
    check('RLS：管理员可写入评分审计记录', bool(out), out)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO shop_rating_audit (shop_id, rating_id, operator_id, operator_role, action, reason) VALUES (101, 1, '%s', 'user', 'hide', '伪造审计')" % u1,
        expect_error=True,
    )
    check('RLS：普通用户不能伪造审计记录', err)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM shop_rating_audit')
    check('RLS：普通用户查看评分审计返回 0 行', out == '0', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM admin_operation_logs')
    check('RLS：管理员可查看操作日志', out == '1', out)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO admin_operation_logs (admin_id, action, target_type, target_id) VALUES ('%s', 'pin', 'post', '1')" % u1,
        expect_error=True,
    )
    check('RLS：普通用户不能写入操作日志', err)

    # ── 评分权限限制与帖子置顶字段保护 ──
    err, _ = as_role('authenticated', u1, "UPDATE profiles SET can_rate = FALSE WHERE id = '%s'" % u1, expect_error=True)
    check('RLS：普通用户不能自行修改评分权限 can_rate', err)
    err, _ = as_role('authenticated', u1, 'UPDATE posts SET is_pinned = TRUE WHERE id = 1', expect_error=True)
    check('RLS：普通用户不能自行置顶帖子', err)
    err, _ = as_role('authenticated', u1, 'UPDATE posts SET is_featured = TRUE WHERE id = 1', expect_error=True)
    check('RLS：普通用户不能自行加精帖子', err)
    err, _ = as_role('authenticated', u1, "UPDATE posts SET status = 'hidden' WHERE id = 1", expect_error=True)
    check('RLS：普通用户不能自行隐藏帖子', err)
    out = as_role('authenticated', admin, "UPDATE posts SET is_pinned = TRUE, pin_expires_at = NOW() + INTERVAL '1 day' WHERE id = 1 RETURNING is_pinned")
    check('RLS：管理员可置顶帖子并设置有效期', out == 't', out)
    out = as_role('authenticated', admin, "UPDATE posts SET is_featured = TRUE WHERE id = 1 RETURNING is_featured")
    check('RLS：管理员可加精帖子', out == 't', out)

    # ── 评分举报与举报查询 ──
    out = as_role(
        'authenticated', u1,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'rating', 3, '疑似刷低分') RETURNING target_type" % u1,
    )
    check('RLS：登录用户可以举报他人公开店铺的 active 评分', out == 'rating', out)
    err, _ = as_role(
        'authenticated', u2,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'rating', 3, '举报自己')" % u2,
        expect_error=True,
    )
    check('RLS：用户不能举报自己的评分', err)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'rating', 2, '举报隐藏评分')" % u1,
        expect_error=True,
    )
    check('RLS：不能举报已隐藏 / 非公开店铺的评分', err)

    # ── 账号状态（user_admin_status）与禁言 / 封禁 / 评分权限 RLS ──
    err, _ = as_role('anon', '', 'SELECT count(*) FROM user_admin_status', expect_error=True)
    check('RLS：游客无权读取账号状态表', err)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM user_admin_status')
    check('RLS：普通用户只能看到自己的账号状态（初始 0 行）', out == '0', out)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO user_admin_status (user_id, status, rating_allowed, muted_until, reason, updated_by) "
        "VALUES ('%s', 'muted', TRUE, NOW() + INTERVAL '1 day', '刷屏禁言', '%s') RETURNING status" % (u2, admin),
    )
    check('RLS：管理员可写入账号状态', out == 'muted', out)
    out = as_role('authenticated', u2, 'SELECT status FROM user_admin_status')
    check('RLS：被处理用户可查看自己的账号状态', out == 'muted', out)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM user_admin_status')
    check('RLS：普通用户看不到他人的账号状态', out == '0', out)
    out = as_role(
        'authenticated', u2,
        "UPDATE user_admin_status SET status = 'active' WHERE user_id = '%s' RETURNING status" % u2,
    )
    check('RLS：普通用户不能自行解除禁言', out == '', out)
    err, _ = as_role(
        'authenticated', u2,
        "INSERT INTO shop_ratings (shop_id, user_id, score, review) VALUES (102, '%s', 4.0, '禁言期间评分')" % u2,
        expect_error=True,
    )
    check('RLS：被禁言用户不能提交评分', err)
    err, _ = as_role(
        'authenticated', u2,
        "INSERT INTO posts (user_id, author_id, author_name, title, content, category) "
        "VALUES ('%s', '%s', '评分同学二', '禁言发帖', '禁言期间发帖', 'food')" % (u2, u2),
        expect_error=True,
    )
    check('RLS：被禁言用户不能发帖', err)
    out = as_role(
        'authenticated', admin,
        "UPDATE user_admin_status SET status = 'active', muted_until = NULL, rating_allowed = FALSE WHERE user_id = '%s' RETURNING rating_allowed" % u2,
    )
    check('RLS：管理员可解除禁言并限制评分权限', out == 'f', out)
    out = as_role(
        'authenticated', u2,
        "UPDATE shop_ratings SET score = 5.0 WHERE id = 3 RETURNING score",
    )
    check('RLS：被禁止评分的用户不能修改自己的评分', out == '', out)
    out = as_role('authenticated', admin, "SELECT count(*) FROM user_admin_status")
    check('RLS：管理员可查看全部账号状态', out == '1', out)
    out = as_role(
        'authenticated', admin,
        "INSERT INTO admin_operation_logs (admin_id, action, target_type, target_id, reason) "
        "VALUES ('%s', 'user_mute', 'user', '%s', '违规禁言') RETURNING target_id" % (admin, u2),
    )
    check('RLS：管理员可写入用户管理操作日志', out == u2, out)
    err, _ = as_role('authenticated', admin, "UPDATE profiles SET role = 'super_admin' WHERE id = '%s'" % u1, expect_error=True)
    check('RLS：管理员角色只能由数据库配置（authenticated 不能修改 profiles.role）', err)
    out = as_role('authenticated', u1, "UPDATE profiles SET nickname = '评分同学一' WHERE id = '%s' RETURNING nickname" % u1)
    check('RLS：普通用户仍可修改自己的昵称', out == '评分同学一', out)

    # ── 公开可见性 ──
    out = as_role('anon', '', 'SELECT count(*) FROM shop_ratings WHERE status = \'hidden\'')
    check('RLS：游客看不到隐藏评分', out == '0', out)
    out = as_role('anon', '', 'SELECT count(*) FROM shops WHERE status <> \'published\'')
    check('RLS：游客看不到 pending / offline 店铺', out == '0', out)

    print(f'\nRLS v0.9.0 全部通过：{passed} 项')

    psql(f'DROP DATABASE IF EXISTS {TEST_DB};', db='postgres')


if __name__ == '__main__':
    main()
