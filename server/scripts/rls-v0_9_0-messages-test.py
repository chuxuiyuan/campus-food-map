#!/usr/bin/env python3
"""v0.9.0 消息提醒 / 通知设置 / 公告 / 私信 RLS 本地验证脚本（本地 PostgreSQL，仅开发测试使用）。

覆盖：notifications / notification_settings / announcements / conversations / conversation_participants / messages
用法：
  cd server && DB_HOST=127.0.0.1 DB_PASSWORD=postgres python3 scripts/rls-v0_9_0-messages-test.py
"""
import os
import pathlib
import subprocess
import sys
import uuid

ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV_DB_HOST = os.environ.get('DB_HOST', '127.0.0.1')
ENV_DB_PORT = os.environ.get('DB_PORT', '5432')
ENV_DB_USER = os.environ.get('DB_USER', 'postgres')
ENV_DB_PASSWORD = os.environ.get('DB_PASSWORD', 'postgres')
TEST_DB = 'campus_food_rls_v090_msg_test'

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print(f'FAIL  {name}  {detail}')
        sys.exit(1)
    passed += 1
    print(f'PASS  {name}')


def psql(sql, db=TEST_DB, expect_error=False):
    env = dict(os.environ, PGPASSWORD=ENV_DB_PASSWORD)
    cmd = [
        'psql', '-h', ENV_DB_HOST, '-p', str(ENV_DB_PORT), '-U', ENV_DB_USER, '-d', db,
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
    env = dict(os.environ, PGPASSWORD=ENV_DB_PASSWORD)
    result = subprocess.run(
        ['psql', '-h', ENV_DB_HOST, '-p', str(ENV_DB_PORT), '-U', ENV_DB_USER, '-d', TEST_DB,
         '-v', 'ON_ERROR_STOP=1', '-f', str(ROOT / 'sql' / 'schema.sql')],
        capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        print(result.stderr)
        print('FAIL  schema.sql 执行失败')
        sys.exit(1)
    check('schema.sql（含通知 / 公告 / 私信 RLS 策略块）执行成功', True)

    # 迁移 SQL 也可重复执行且不破坏已有数据
    result = subprocess.run(
        ['psql', '-h', ENV_DB_HOST, '-p', str(ENV_DB_PORT), '-U', ENV_DB_USER, '-d', TEST_DB,
         '-v', 'ON_ERROR_STOP=1', '-f', str(ROOT / 'sql' / 'migrations' / '20261229_v0_9_0_notifications_realtime.sql')],
        capture_output=True, text=True, env=env,
    )
    check('v0.9.0 通知迁移 SQL 可在已有库上重复执行', result.returncode == 0, result.stderr[:300])

    u1, u2, outsider, admin = (str(uuid.uuid4()) for _ in range(4))
    psql(
        f"""
        INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
          ('{u1}', 'u1@campus.edu', '{{"nickname":"同学一"}}'),
          ('{u2}', 'u2@campus.edu', '{{"nickname":"同学二"}}'),
          ('{outsider}', 'u3@campus.edu', '{{"nickname":"路人三"}}'),
          ('{admin}', 'admin@campus.edu', '{{"nickname":"管理员"}}');
        UPDATE profiles SET role = 'super_admin' WHERE id = '{admin}';
        INSERT INTO notifications (id, user_id, type, title, content, is_read, event_key) VALUES
          (1, '{u1}', 'comment', '通知一', '内容一', FALSE, 'comment:1'),
          (2, '{u2}', 'like', '通知二', '内容二', FALSE, 'like:1');
        INSERT INTO notification_settings (user_id, comment_enabled) VALUES ('{u1}', FALSE);
        INSERT INTO announcements (id, title, content, created_by, recipient_count) VALUES
          (1, '公告一', '公告内容', '{admin}', 2);
        INSERT INTO conversations (id) VALUES (1);
        INSERT INTO conversation_participants (conversation_id, user_id) VALUES (1, '{u1}'), (1, '{u2}');
        INSERT INTO messages (id, conversation_id, sender_id, content, is_read) VALUES
          (1, 1, '{u1}', '私信正文一', FALSE),
          (2, 1, '{u2}', '私信正文二', FALSE);
        SELECT setval('notifications_id_seq', 10);
        SELECT setval('announcements_id_seq', 10);
        SELECT setval('conversations_id_seq', 10);
        SELECT setval('messages_id_seq', 10);
        """
    )

    # ── notifications ──
    out = as_role('authenticated', u1, 'SELECT COUNT(*) FROM notifications;')
    check('普通用户只能读取自己的通知', out == '1', out)
    out = as_role('authenticated', outsider, 'SELECT COUNT(*) FROM notifications;')
    check('其他用户读取不到他人通知', out == '0', out)
    err, stderr = as_role('anon', '', 'SELECT COUNT(*) FROM notifications;', expect_error=True)
    check('游客（anon）不能读取通知', err, stderr[:200])
    out = as_role('authenticated', u1, 'UPDATE notifications SET is_read = TRUE WHERE id = 1 RETURNING id;')
    check('用户可标记自己的通知已读', out == '1', out)
    out = as_role('authenticated', u1, 'UPDATE notifications SET is_read = TRUE WHERE id = 2 RETURNING id;')
    check('用户不能标记他人通知已读', out == '', out)
    err, stderr = as_role('authenticated', u1, "INSERT INTO notifications (user_id, type, title, content) VALUES ('%s', 'announcement', '伪造', '内容');" % u1, expect_error=True)
    check('客户端不能直接伪造通知', err, stderr[:200])
    out = as_role('authenticated', admin, 'SELECT COUNT(*) FROM notifications;')
    check('管理员可查看通知发送记录（RLS admin_all）', out == '2', out)

    # ── notification_settings ──
    out = as_role('authenticated', u1, 'SELECT comment_enabled FROM notification_settings;')
    check('用户可读取自己的通知设置', out == 'f', out)
    out = as_role('authenticated', outsider, 'SELECT COUNT(*) FROM notification_settings;')
    check('其他用户读取不到他人通知设置', out == '0', out)
    err, stderr = as_role('anon', '', 'SELECT COUNT(*) FROM notification_settings;', expect_error=True)
    check('游客（anon）不能读取通知设置', err, stderr[:200])
    out = as_role('authenticated', u1, 'UPDATE notification_settings SET like_enabled = FALSE WHERE user_id = \'%s\' RETURNING user_id;' % u1)
    check('用户可更新自己的通知设置', out == u1, out)
    out = as_role('authenticated', u1, 'UPDATE notification_settings SET like_enabled = FALSE WHERE user_id = \'%s\' RETURNING user_id;' % u2)
    check('用户不能更新他人通知设置', out == '', out)

    # ── announcements ──
    out = as_role('authenticated', outsider, 'SELECT COUNT(*) FROM announcements;')
    check('登录用户可阅读社区公告', out == '1', out)
    err, stderr = as_role('authenticated', outsider, "INSERT INTO announcements (title, content) VALUES ('伪造公告', '内容');", expect_error=True)
    check('普通用户不能发布公告', err, stderr[:200])

    # ── 私信：仅参与者可见；管理员不可读 ──
    out = as_role('authenticated', u1, 'SELECT COUNT(*) FROM messages;')
    check('会话参与者可读取自己参与的私信', out == '2', out)
    out = as_role('authenticated', outsider, 'SELECT COUNT(*) FROM messages;')
    check('非参与者不能查看他人私信', out == '0', out)
    out = as_role('authenticated', admin, 'SELECT COUNT(*) FROM messages;')
    check('管理员不能查看普通用户私信（messages 无管理员策略）', out == '0', out)
    out = as_role('authenticated', admin, 'SELECT COUNT(*) FROM conversations;')
    check('管理员不能读取普通用户会话', out == '0', out)
    out = as_role('authenticated', admin, 'SELECT COUNT(*) FROM conversation_participants;')
    check('管理员不能读取会话参与者', out == '0', out)
    err, stderr = as_role('anon', '', 'SELECT COUNT(*) FROM messages;', expect_error=True)
    check('游客（anon）不能读取私信', err, stderr[:200])
    out = as_role('authenticated', u1, "INSERT INTO messages (conversation_id, sender_id, content) VALUES (1, '%s', '伪造发送者');" % u2, expect_error=True)[0]
    check('用户不能伪造他人 sender_id 发送私信', out)

    print(f'\n全部 {passed} 项 RLS 检查通过')
    psql(f'DROP DATABASE IF EXISTS {TEST_DB};', db='postgres')


if __name__ == '__main__':
    main()
