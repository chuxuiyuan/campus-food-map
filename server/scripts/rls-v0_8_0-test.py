#!/usr/bin/env python3
"""v0.8.0 新增表 RLS 策略本地验证脚本（本地 PostgreSQL，仅开发测试使用）。

覆盖：conversations / conversation_participants / messages / user_follows / shop_claims / notifications
以及私信举报 RLS 与管理员权限。用法：
  cd server && DB_PASSWORD=... python3 scripts/rls-v0_8_0-test.py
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
DB_HOST = os.environ.get('DB_HOST', ENV.get('DB_HOST', ''))
DB_PORT = os.environ.get('DB_PORT', ENV.get('DB_PORT', '5432'))
DB_USER = os.environ.get('DB_USER', ENV.get('DB_USER', 'postgres'))
DB_PASSWORD = os.environ.get('DB_PASSWORD', ENV.get('DB_PASSWORD', ''))
TEST_DB = 'campus_food_rls_v080_test'

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print(f'FAIL  {name}  {detail}')
        sys.exit(1)
    passed += 1
    print(f'PASS  {name}')


def psql(sql, db=TEST_DB, expect_error=False):
    if not DB_HOST:
        print('缺少 DB_HOST / DB_PASSWORD，请通过环境变量注入本地测试数据库连接信息')
        sys.exit(2)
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
    check('schema.sql（含 v0.8 RLS 策略块）执行成功', True)

    u1, u2, outsider, admin = (str(uuid.uuid4()) for _ in range(4))
    psql(
        f"""
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('{u1}', 'u1@campus.edu', '{{"nickname":"同学一"}}'),
          ('{u2}', 'u2@campus.edu', '{{"nickname":"同学二"}}'),
          ('{outsider}', 'u3@campus.edu', '{{"nickname":"路人三"}}'),
          ('{admin}', 'admin@campus.edu', '{{"nickname":"管理员"}}');
        UPDATE profiles SET role = 'super_admin' WHERE id = '{admin}';
        INSERT INTO categories (id, name, status) VALUES (1, '快餐', 'active');
        INSERT INTO shops (id, name, category_id, status) VALUES
          (101, '已上架店铺一', 1, 'published'),
          (102, '已上架店铺二', 1, 'published'),
          (103, '已上架店铺三', 1, 'published');
        INSERT INTO conversations (id) VALUES (1), (2);
        INSERT INTO conversation_participants (conversation_id, user_id) VALUES
          (1, '{u1}'), (1, '{u2}'), (2, '{u2}'), (2, '{admin}');
        INSERT INTO messages (id, conversation_id, sender_id, content) VALUES
          (1, 1, '{u1}', '你好，请问二食堂几点开门？'),
          (2, 1, '{u2}', '早上七点开门。'),
          (3, 2, '{u2}', '管理员你好');
        INSERT INTO user_follows (id, follower_id, following_id) VALUES
          (1, '{u1}', '{u2}');
        INSERT INTO shop_claims (id, shop_id, applicant_id, contact, reason, status) VALUES
          (1, 101, '{u1}', '13800138000', '我是店铺经营者', 'pending'),
          (2, 102, '{u2}', '13900139000', '朋友委托我认领', 'pending'),
          (3, 103, '{u2}', '13900139000', '已通过认领示例', 'approved');
        INSERT INTO notifications (id, user_id, type, title, content, related_type, related_id) VALUES
          (1, '{u1}', 'follow_post', '你关注的同学发布了新帖子', '同学二 发布了《测试》', 'post', 1),
          (2, '{u2}', 'shop_claim', '商家认领审核通过', '你的认领已通过', 'shop', 103);
        SELECT setval('conversations_id_seq', 10);
        SELECT setval('messages_id_seq', 10);
        SELECT setval('user_follows_id_seq', 10);
        SELECT setval('shop_claims_id_seq', 10);
        SELECT setval('notifications_id_seq', 10);
        """
    )

    # ── 游客 anon ──
    err, _ = as_role('anon', '', 'SELECT count(*) FROM conversations', expect_error=True)
    check('RLS：游客无权读取 conversations', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM conversation_participants', expect_error=True)
    check('RLS：游客无权读取 conversation_participants', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM messages', expect_error=True)
    check('RLS：游客无权读取 messages', err)
    out = as_role('anon', '', 'SELECT count(*) FROM user_follows')
    check('RLS：游客可查看公开关注关系', out == '1', out)
    err, _ = as_role('anon', '', f"INSERT INTO user_follows (follower_id, following_id) VALUES ('{u2}', '{u1}')", expect_error=True)
    check('RLS：游客不能关注用户', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM shop_claims', expect_error=True)
    check('RLS：游客无权读取 shop_claims', err)
    err, _ = as_role(
        'anon', '',
        "INSERT INTO shop_claims (shop_id, applicant_id, contact, reason) VALUES (101, '%s', '电话', '原因')" % u1,
        expect_error=True,
    )
    check('RLS：游客不能提交商家认领', err)
    err, _ = as_role('anon', '', 'SELECT count(*) FROM notifications', expect_error=True)
    check('RLS：游客无权读取 notifications', err)

    # ── 私信隔离 ──
    out = as_role('authenticated', u1, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM conversations')
    check('RLS：用户的会话列表只返回自己参与的会话', out == '1', out)
    out = as_role('authenticated', outsider, 'SELECT count(*) FROM conversations')
    check('RLS：普通用户看不到他人的会话', out == '0', out)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM messages')
    check('RLS：会话参与者可读取会话内消息', out == '2', out)
    out = as_role('authenticated', outsider, 'SELECT count(*) FROM messages')
    check('RLS：非参与者看不到他人私信内容', out == '0', out)
    out = as_role('authenticated', u1, 'SELECT count(*) FROM conversation_participants')
    check('RLS：用户只能看到自己参与的会话成员行', out == '1', out)
    out = as_role(
        'authenticated', u1,
        "INSERT INTO messages (conversation_id, sender_id, content) VALUES (1, '%s', '新消息') RETURNING sender_id" % u1,
    )
    check('RLS：参与者可写入自己的消息（sender_id=auth.uid()）', out == u1, out)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO messages (conversation_id, sender_id, content) VALUES (1, '%s', '冒名消息')" % u2,
        expect_error=True,
    )
    check('RLS：禁止冒用他人 sender_id 写入私信', err)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO messages (conversation_id, sender_id, content) VALUES (1, '%s', '非法消息')" % outsider,
        expect_error=True,
    )
    check('RLS：非参与者不能向他人会话写入消息', err)
    out = as_role('authenticated', outsider, "UPDATE messages SET is_read = TRUE WHERE id = 1 RETURNING id")
    check('RLS：非参与者不能标记他人私信已读', out == '', out)
    out = as_role('authenticated', u2, "UPDATE messages SET is_read = TRUE WHERE id = 1 RETURNING is_read")
    check('RLS：参与者可标记收到消息已读', out == 't', out)
    err, _ = as_role('authenticated', u1, "UPDATE messages SET content = '篡改' WHERE id = 1", expect_error=True)
    check('RLS：普通用户无权限修改消息正文（列权限限制）', err)

    # ── 关注权限 ──
    out = as_role(
        'authenticated', u1,
        "INSERT INTO user_follows (follower_id, following_id) VALUES ('%s', '%s') RETURNING follower_id" % (u1, outsider),
    )
    check('RLS：用户可关注其他用户且 follower_id 为本人', out == u1, out)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO user_follows (follower_id, following_id) VALUES ('%s', '%s')" % (u2, outsider),
        expect_error=True,
    )
    check('RLS：禁止冒用他人身份关注', err)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO user_follows (follower_id, following_id) VALUES ('%s', '%s')" % (u1, u1),
        expect_error=True,
    )
    check('RLS：禁止关注自己（CHECK 约束）', err)
    out = as_role('authenticated', u1, f"DELETE FROM user_follows WHERE follower_id = '{u2}' AND following_id = '{outsider}' RETURNING id")
    check('RLS：不能取消他人的关注关系', out == '', out)
    out = as_role('authenticated', u1, f"DELETE FROM user_follows WHERE follower_id = '{u1}' AND following_id = '{u2}' RETURNING id")
    check('RLS：可以取消自己的关注关系', out == '1', out)

    # ── 商家认领权限 ──
    out = as_role('authenticated', u1, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM shop_claims')
    check('RLS：普通用户只能查看自己的认领申请', out == '1', out)
    out = as_role('authenticated', u2, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM shop_claims')
    check('RLS：申请人只能看到自己的多条认领申请', out == '2,3', out)
    out = as_role('authenticated', outsider, 'SELECT count(*) FROM shop_claims')
    check('RLS：未申请用户看不到他人认领申请', out == '0', out)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO shop_claims (shop_id, applicant_id, contact, reason) VALUES (102, '%s', '电话', '冒名认领')" % u2,
        expect_error=True,
    )
    check('RLS：禁止冒用他人 applicant_id 提交认领', err)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO shop_claims (shop_id, applicant_id, contact, reason, status) VALUES (102, '%s', '电话', '越权通过', 'approved')" % u1,
        expect_error=True,
    )
    check('RLS：普通用户提交认领不能直接设为 approved', err)
    err, _ = as_role(
        'authenticated', u1,
        "INSERT INTO shop_claims (shop_id, applicant_id, contact, reason) VALUES (103, '%s', '电话', '重复认领已通过店铺')" % u1,
        expect_error=True,
    )
    check('RLS：已存在 approved 认领的店铺拒绝新认领', err)
    err, _ = as_role(
        'authenticated', u1,
        "UPDATE shop_claims SET status = 'approved' WHERE id = 1",
        expect_error=True,
    )
    if not err:
        # 无 UPDATE 策略时 PostgreSQL 可能表现为 0 行受影响：确认状态未被修改
        err = psql('SELECT status FROM shop_claims WHERE id = 1') == 'pending'
    check('RLS：普通用户不能直接审核认领申请', err)

    # ── 通知权限 ──
    out = as_role('authenticated', u1, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM notifications')
    check('RLS：普通用户只能读取自己的通知', out == '1', out)
    out = as_role('authenticated', u2, 'SELECT string_agg(id::text, \',\' ORDER BY id) FROM notifications')
    check('RLS：其他用户只能读取自己的通知', out == '2', out)
    out = as_role('authenticated', outsider, 'SELECT count(*) FROM notifications')
    check('RLS：无通知用户看不到他人通知', out == '0', out)
    out = as_role('authenticated', u2, 'UPDATE notifications SET is_read = TRUE WHERE id = 1 RETURNING id')
    check('RLS：不能标记他人通知已读', out == '', out)
    out = as_role('authenticated', u1, 'UPDATE notifications SET is_read = TRUE WHERE id = 1 RETURNING is_read')
    check('RLS：可标记自己的通知已读', out == 't', out)

    # ── 私信举报 ──
    out = as_role(
        'authenticated', u2,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'message', 1, '私信违规') RETURNING status" % u2,
    )
    check('RLS：会话参与者可举报会话内私信', out == 'pending', out)
    err, _ = as_role(
        'authenticated', outsider,
        "INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES ('%s', 'message', 1, '路人举报他人私信')" % outsider,
        expect_error=True,
    )
    check('RLS：非参与者不能举报他人私信', err)

    # ── 管理员 ──
    out = as_role('authenticated', admin, 'SELECT count(*) FROM conversations')
    check('RLS：管理员可管理全部会话', out == '2', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM messages')
    check('RLS：管理员仅能读取自己参与的会话消息（v0.9.0 起无 messages_admin_all，不能读取他人私信）', out == '1', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM shop_claims')
    check('RLS：管理员可查看全部认领申请', out == '3', out)
    out = as_role('authenticated', admin, "UPDATE shop_claims SET status = 'approved', reviewed_by = '%s', reviewed_at = NOW() WHERE id = 1 RETURNING status" % admin)
    check('RLS：管理员可审核通过认领申请', out == 'approved', out)
    out = as_role('authenticated', admin, 'SELECT count(*) FROM user_follows')
    check('RLS：管理员可查看全部关注关系', out == '1', out)
    out = as_role('authenticated', admin, "INSERT INTO notifications (user_id, type, title, content) VALUES ('%s', 'shop_claim', '测试通知', '内容') RETURNING id" % u1)
    check('RLS：管理员可写入通知', bool(out), out)

    # ── 数据库约束 ──
    err, _ = psql(
        f"INSERT INTO conversation_participants (conversation_id, user_id) VALUES (1, '{outsider}')",
        expect_error=True,
    )
    check('约束：一个会话最多包含两个参与者', err)
    err, _ = psql(
        f"INSERT INTO shop_claims (shop_id, applicant_id, contact, reason, status) VALUES (101, '{outsider}', '电话', '二次通过', 'approved')",
        expect_error=True,
    )
    check('约束：一个店铺只能有一个 approved 认领记录（唯一索引）', err)

    print(f'\nRLS v0.8.0 全部通过：{passed} 项')

    psql(f'DROP DATABASE IF EXISTS {TEST_DB};', db='postgres')
    for role in ('anon', 'authenticated'):
        psql(f'DROP ROLE IF EXISTS {role};', db='postgres')


if __name__ == '__main__':
    main()
