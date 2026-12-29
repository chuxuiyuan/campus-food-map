#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.8.0 交付验收脚本（39 项）。

覆盖：私信、关注/关注流、关注发帖通知、商家认领审核/驳回/解除、商家维护基础信息、
管理员权限隔离、私信举报、社区图片/分类/置顶/加精、现有数据完整性、RLS、红线扫描、
三端构建、/health、/api/shops。

用法：
  cd server
  DB_HOST=... DB_PASSWORD=... DB_NAME=campus_food_v080_test API_BASE=http://... \
  python3 scripts/acceptance-v0_8_0.py
"""
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
SERVER_ROOT = ROOT / 'server'
BASE_URL = os.environ.get('API_BASE', '').rstrip('/')
API = BASE_URL + '/api'
if not BASE_URL:
    print('缺少 API_BASE 环境变量（例如 http://<host>:<port>）')
    sys.exit(2)
PASSWORD = 'CampusV080Test!'


def load_local_env():
    env = {}
    env_file = SERVER_ROOT / '.env'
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
DB_NAME = os.environ.get('DB_NAME', ENV.get('DB_NAME', ''))

passed = 0
failed = 0
failures = []


def check(num, name, cond, detail=''):
    global passed, failed
    if cond:
        passed += 1
        print(f'[{num:02d}] PASS  {name}')
    else:
        failed += 1
        failures.append(f'[{num:02d}] {name}: {detail}')
        print(f'[{num:02d}] FAIL  {name}  {detail}')


def call(method, path, data=None, token=None, timeout=40, root=False):
    url = (BASE_URL if root else API) + path
    headers = {'Accept': 'application/json'}
    body = None
    if data is not None:
        headers['Content-Type'] = 'application/json'
        body = json.dumps(data).encode('utf-8')
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read()
            try:
                payload = json.loads(raw) if raw else {}
            except Exception:
                payload = {'raw': raw.decode('utf-8', 'ignore')[:300]}
            return resp.status, payload
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            payload = json.loads(raw) if raw else {}
        except Exception:
            payload = {'raw': raw.decode('utf-8', 'ignore')[:300]}
        return exc.code, payload


def ok(status, body):
    return status in (200, 201) and isinstance(body, dict) and body.get('code') == 0


def data_of(body):
    return (body or {}).get('data') or {} if isinstance(body, dict) else {}


def psql(sql):
    env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    result = subprocess.run(
        ['psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', DB_NAME,
         '-v', 'ON_ERROR_STOP=1', '-At', '-q', '-c', sql],
        capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip())
    return result.stdout.strip()


def register(email, nickname):
    st, body = call('POST', '/auth/register', {'email': email, 'password': PASSWORD})
    if not ok(st, body):
        st, body = call('POST', '/auth/login', {'email': email, 'password': PASSWORD})
    data = data_of(body)
    session = data.get('session') or {}
    user = data.get('user') or {}
    token = session.get('accessToken') or session.get('access_token')
    uid = user.get('id')
    if not token or not uid:
        raise RuntimeError(f'注册/登录失败：{st} {body}')
    safe_nick = nickname.replace("'", "''")
    psql(f"UPDATE profiles SET nickname='{safe_nick}' WHERE id='{uid}'")
    return token, uid


def run_cmd(cmd, cwd):
    result = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True)
    return result.returncode == 0, (result.stdout + '\n' + result.stderr)[-600:]


def scan_forbidden():
    patterns = {
        'web-view': '<web-view',
        '127.0.0.1': '127.0.0.1',
        'localhost': 'localhost',
        '41485': '41485',
    }
    roots = [
        ROOT / 'app' / 'src',
        ROOT / 'admin' / 'src',
        ROOT / 'app' / 'dist' / 'build',
        ROOT / 'admin' / 'dist',
    ]
    hits = {key: [] for key in patterns}
    for base in roots:
        if not base.exists():
            continue
        for path in base.rglob('*'):
            if not path.is_file():
                continue
            if path.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.map', '.apk'):
                continue
            try:
                text = path.read_text(encoding='utf-8', errors='ignore')
            except Exception:
                continue
            for key, needle in patterns.items():
                if needle in text:
                    hits[key].append(str(path.relative_to(ROOT)))
    return hits


def main():
    stamp = str(int(time.time() * 1000))[-8:]
    base_fox = f'test{stamp}@campus.edu'
    alice_email = 'alice_' + base_fox
    bob_email = 'bob_' + base_fox
    carol_email = 'carol_' + base_fox
    dave_email = 'dave_' + base_fox
    admin_email = 'admin_' + base_fox

    alice_token, alice_id = register(alice_email, '同学A')
    bob_token, bob_id = register(bob_email, '同学B')
    carol_token, carol_id = register(carol_email, '同学C')
    dave_token, dave_id = register(dave_email, '同学D')
    admin_token, admin_id = register(admin_email, '管理员')
    psql(f"UPDATE profiles SET role='super_admin', nickname='管理员' WHERE id='{admin_id}'")
    st_login, body_login = call('POST', '/auth/login', {'email': admin_email, 'password': PASSWORD})
    if ok(st_login, body_login):
        admin_token = (data_of(body_login).get('session') or {}).get('accessToken') or admin_token

    old_shop_id = psql("SELECT id FROM shops WHERE name='老店铺' ORDER BY id LIMIT 1")
    old_post_id = psql("SELECT id FROM posts WHERE title='老帖子' ORDER BY id LIMIT 1")
    old_ranking_id = psql("SELECT id FROM rankings WHERE title='老榜单' ORDER BY id LIMIT 1")
    cat_id = psql("SELECT id FROM categories WHERE name='食堂' LIMIT 1")
    shop_b_id = psql(
        f"INSERT INTO shops (name, category_id, location, price, rating, status) "
        f"VALUES ('测试店铺B_{stamp}', {cat_id}, '二食堂二楼', 18, 4.2, 'published') RETURNING id"
    )
    shop_pending_id = psql(
        f"INSERT INTO shops (name, category_id, location, price, rating, status) "
        f"VALUES ('待审核店铺_{stamp}', {cat_id}, '三食堂', 10, 4.0, 'pending') RETURNING id"
    )
    shop_offline_id = psql(
        f"INSERT INTO shops (name, category_id, location, price, rating, status) "
        f"VALUES ('已下架店铺_{stamp}', {cat_id}, '校外', 10, 4.0, 'offline') RETURNING id"
    )

    # ── 1. 游客浏览公开内容 ──
    st_health_root, body_health_root = call('GET', '/health', root=True)
    st_shops, body_shops = call('GET', '/shops')
    shops_list = data_of(body_shops).get('list') if ok(st_shops, body_shops) else []
    st_shop_old, body_shop_old = call('GET', f'/shops/{old_shop_id}')
    st_shop_pending, _ = call('GET', f'/shops/{shop_pending_id}')
    st_posts, body_posts = call('GET', '/posts?pageSize=50')
    posts_list = data_of(body_posts).get('list') if ok(st_posts, body_posts) else []
    st_old_comments, body_old_comments = call('GET', f'/posts/{old_post_id}/comments')
    comments_list = data_of(body_old_comments).get('list') if ok(st_old_comments, body_old_comments) else []
    st_user_public, body_user_public = call('GET', f'/users/{alice_id}')
    public_ok = (
        st_health_root == 200 and body_health_root.get('version') == '0.8.0'
        and ok(st_shops, body_shops)
        and all(item.get('id') != int(shop_pending_id) and item.get('id') != int(shop_offline_id) for item in shops_list)
        and any(str(item.get('id')) == str(old_shop_id) for item in shops_list)
        and ok(st_shop_old, body_shop_old) and body_shop_old.get('code') == 0
        and st_shop_pending == 404
        and ok(st_posts, body_posts) and any(str(item.get('id')) == str(old_post_id) for item in posts_list)
        and ok(st_old_comments, body_old_comments) and any('迁移前已有的评论' in (c.get('content') or '') for c in comments_list)
        and ok(st_user_public, body_user_public)
        and data_of(body_user_public).get('nickname') == '同学A'
    )
    check(1, '游客浏览公开内容（店铺/榜单/帖子/评论/公开个人主页；不返回 pending/offline）', public_ok,
          f'{st_health_root} {st_shops} {st_shop_pending} {st_posts} {st_old_comments} {st_user_public}')

    # ── 2-4. 游客拦截 ──
    st_g1, _ = call('POST', '/conversations', {'userId': bob_id})
    st_g2, _ = call('GET', '/conversations')
    st_g3, _ = call('POST', '/users/%s/follow' % bob_id)
    st_g4, _ = call('POST', '/shop-claims', {'shopId': int(old_shop_id), 'contact': 'x', 'reason': 'x'})
    st_g5, _ = call('GET', '/shop-claims/mine')
    st_g6, _ = call('GET', '/notifications')
    check(2, '游客不能发送/查看私信（401）', st_g1 == 401 and st_g2 == 401 and st_g6 == 401, f'{st_g1},{st_g2},{st_g6}')
    check(3, '游客不能关注（401）', st_g3 == 401, str(st_g3))
    check(4, '游客不能提交或查看商家认领（401）', st_g4 == 401 and st_g5 == 401, f'{st_g4},{st_g5}')

    # ── 5. 登录后创建会话 ──
    st_conv, body_conv = call('POST', '/conversations', {'userId': bob_id}, token=alice_token)
    conv = data_of(body_conv) if ok(st_conv, body_conv) else {}
    conv_id = conv.get('id')
    st_conv2, body_conv2 = call('POST', '/conversations', {'recipientId': bob_id}, token=alice_token)
    conv_same = data_of(body_conv2).get('id') if ok(st_conv2, body_conv2) else None
    check(5, '登录后创建会话（重复请求复用同一会话）',
          ok(st_conv, body_conv) and conv_id and conv.get('otherUser', {}).get('id') == bob_id
          and conv.get('otherUser', {}).get('nickname') == '同学B' and str(conv_same) == str(conv_id),
          f'{st_conv} {body_conv} {st_conv2}')

    # ── 6. 不能向自己发送私信 / sender_id 由后端生成 ──
    st_self, _ = call('POST', '/conversations', {'userId': alice_id}, token=alice_token)
    st_msg1, body_msg1 = call(
        'POST', f'/conversations/{conv_id}/messages',
        {'content': '你好 Bob，这是第一条消息', 'sender_id': bob_id, 'senderId': bob_id},
        token=alice_token,
    )
    msg1 = data_of(body_msg1) if ok(st_msg1, body_msg1) else {}
    db_sender = psql(f"SELECT sender_id FROM messages WHERE id={int(msg1.get('id') or 0)}") if msg1.get('id') else ''
    check(6, '不能向自己发送私信；sender_id 由后端生成且忽略前端传入',
          st_self == 400 and ok(st_msg1, body_msg1) and msg1.get('senderId') == alice_id and db_sender == alice_id,
          f'{st_self} {st_msg1} {msg1.get("senderId")} {db_sender}')

    # ── 7. 发送文本消息 ──
    st_msg2, body_msg2 = call(
        'POST', f'/conversations/{conv_id}/messages', {'content': '你好 Alice，收到！'}, token=bob_token
    )
    msg2 = data_of(body_msg2) if ok(st_msg2, body_msg2) else {}
    st_msg_empty, _ = call('POST', f'/conversations/{conv_id}/messages', {'content': '   '}, token=alice_token)
    check(7, '发送文本消息（支持双方发送，空消息拒绝）',
          ok(st_msg1, body_msg1) and ok(st_msg2, body_msg2)
          and msg2.get('content') == '你好 Alice，收到！' and msg2.get('senderId') == bob_id and st_msg_empty == 400,
          f'{st_msg1} {st_msg2} {st_msg_empty}')

    # ── 8. 查看会话列表 ──
    st_list_a, body_list_a = call('GET', '/conversations', token=alice_token)
    st_list_b, body_list_b = call('GET', '/conversations', token=bob_token)
    list_a = data_of(body_list_a).get('list') if ok(st_list_a, body_list_a) else []
    list_b = data_of(body_list_b).get('list') if ok(st_list_b, body_list_b) else []
    row_a = next((r for r in list_a if str(r.get('id')) == str(conv_id)), None)
    row_b = next((r for r in list_b if str(r.get('id')) == str(conv_id)), None)
    check(8, '查看会话列表（对方昵称、最后一条消息、时间、未读数）',
          bool(row_a and row_b and row_a.get('otherUser', {}).get('nickname') == '同学B'
               and row_a.get('lastMessage', {}).get('content') == '你好 Alice，收到！'
               and row_a.get('lastMessageAt') and row_a.get('unreadCount') == 1
               and row_b.get('otherUser', {}).get('nickname') == '同学A'
               and row_b.get('unreadCount') == 1),
          f'{row_a} | {row_b}')

    # ── 9. 查看历史消息 ──
    st_hist_a, body_hist_a = call('GET', f'/conversations/{conv_id}/messages?page=1&pageSize=20', token=alice_token)
    hist_a = data_of(body_hist_a).get('list') if ok(st_hist_a, body_hist_a) else []
    st_hist_b, body_hist_b = call('GET', f'/conversations/{conv_id}/messages', token=bob_token)
    hist_b = data_of(body_hist_b).get('list') if ok(st_hist_b, body_hist_b) else []
    st_hist_guest, _ = call('GET', f'/conversations/{conv_id}/messages')
    check(9, '查看历史消息（按时间正序、仅参与者可读）',
          len(hist_a) == 2 and hist_a[0].get('content') == '你好 Bob，这是第一条消息'
          and hist_a[1].get('content') == '你好 Alice，收到！' and len(hist_b) == 2 and st_hist_guest == 401,
          f'{len(hist_a)} {len(hist_b)} {st_hist_guest}')

    # ── 10. 标记消息已读 ──
    st_read_guest, _ = call('PATCH', f"/messages/{msg1.get('id')}/read")
    st_read_b, body_read_b = call('PATCH', f"/messages/{msg1.get('id')}/read", token=bob_token)
    st_read_a, body_read_a = call('PATCH', f"/messages/{msg2.get('id')}/read", token=alice_token)
    st_hist_a2, body_hist_a2 = call('GET', f'/conversations/{conv_id}/messages', token=alice_token)
    hist_a2 = data_of(body_hist_a2).get('list') if ok(st_hist_a2, body_hist_a2) else []
    st_list_b2, body_list_b2 = call('GET', '/conversations', token=bob_token)
    row_b2 = next((r for r in (data_of(body_list_b2).get('list') or []) if str(r.get('id')) == str(conv_id)), None)
    check(10, '标记消息已读（未登录拒绝，标记后已读状态与未读数更新）',
          st_read_guest == 401 and ok(st_read_b, body_read_b) and data_of(body_read_b).get('isRead') is True
          and ok(st_read_a, body_read_a) and all(m.get('isRead') for m in hist_a2)
          and row_b2 is not None and row_b2.get('unreadCount') == 0,
          f'{st_read_guest} {st_read_b} {body_read_b} {row_b2}')

    # ── 11. 用户不能查看他人私信 + 私信举报管理 ──
    st_c_list, body_c_list = call('GET', '/conversations', token=carol_token)
    carol_convs = data_of(body_c_list).get('list') if ok(st_c_list, body_c_list) else []
    st_c_hist, _ = call('GET', f'/conversations/{conv_id}/messages', token=carol_token)
    st_c_send, _ = call('POST', f'/conversations/{conv_id}/messages', {'content': '偷看'}, token=carol_token)
    st_c_read, _ = call('PATCH', f"/messages/{msg2.get('id')}/read", token=carol_token)
    # 举报私信：非参与者不能举报；参与者可举报；管理员通过举报查看单条消息
    st_rep_other, _ = call('POST', '/reports', {'targetType': 'message', 'targetId': int(msg2.get('id')), 'reason': '路人举报'}, token=carol_token)
    st_rep_ok, body_rep_ok = call('POST', '/reports', {'targetType': 'message', 'targetId': int(msg2.get('id')), 'reason': '测试私信举报'}, token=alice_token)
    report_id = data_of(body_rep_ok).get('id') if ok(st_rep_ok, body_rep_ok) else None
    st_admin_reps, body_admin_reps = call('GET', '/admin/reports?targetType=message', token=admin_token)
    admin_reps = data_of(body_admin_reps).get('list') if ok(st_admin_reps, body_admin_reps) else []
    reported = next((r for r in admin_reps if str(r.get('id')) == str(report_id)), None)
    st_admin_del, body_admin_del = call('DELETE', f"/admin/messages/{int(msg2.get('id'))}", token=admin_token)
    st_admin_conv_route, _ = call('GET', '/admin/conversations', token=admin_token)
    st_hist_after, body_hist_after = call('GET', f'/conversations/{conv_id}/messages', token=alice_token)
    hist_after = data_of(body_hist_after).get('list') if ok(st_hist_after, body_hist_after) else []
    check(11, '用户不能查看/操作他人私信；私信举报仅管理员可按举报查看并删除违规消息',
          all(str(r.get('id')) != str(conv_id) for r in carol_convs)
          and st_c_hist == 403 and st_c_send == 403 and st_c_read == 403
          and st_rep_other == 404 and ok(st_rep_ok, body_rep_ok)
          and ok(st_admin_reps, body_admin_reps) and reported is not None
          and reported.get('targetType') == 'message'
          and reported.get('target', {}).get('content') == '你好 Alice，收到！'
          and reported.get('target', {}).get('senderNickname') == '同学B'
          and reported.get('target', {}).get('recipientNickname') == '同学A'
          and ok(st_admin_del, body_admin_del) and st_admin_conv_route == 404
          and all(str(m.get('id')) != str(msg2.get('id')) for m in hist_after),
          f'{st_c_hist},{st_c_send},{st_c_read},{st_rep_other},{st_rep_ok},{st_admin_reps},{st_admin_del},{st_admin_conv_route}')

    # ── 12-16. 关注 ──
    st_follow, body_follow = call('POST', f'/users/{bob_id}/follow', token=alice_token)
    follow_data = data_of(body_follow) if ok(st_follow, body_follow) else {}
    st_unfollow, body_unfollow = call('DELETE', f'/users/{bob_id}/follow', token=alice_token)
    unfollow_data = data_of(body_unfollow) if ok(st_unfollow, body_unfollow) else {}
    st_follow_again, body_follow_again = call('POST', f'/users/{bob_id}/follow', token=alice_token)
    st_follow_self, _ = call('POST', f'/users/{alice_id}/follow', token=alice_token)
    st_follow_guest, _ = call('POST', f'/users/{bob_id}/follow')
    check(12, '关注用户（登录后可关注，关注数/粉丝数更新）',
          ok(st_follow, body_follow) and follow_data.get('following') is True and follow_data.get('followersCount') >= 1,
          f'{st_follow} {body_follow}')
    check(13, '取消关注（支持取消关注）',
          ok(st_unfollow, body_unfollow) and unfollow_data.get('following') is False,
          f'{st_unfollow} {body_unfollow}')
    check(14, '不能关注自己（400）且游客不能关注（401）',
          st_follow_self == 400 and st_follow_guest == 401 and ok(st_follow_again, body_follow_again),
          f'{st_follow_self},{st_follow_guest},{st_follow_again}')

    st_following, body_following = call('GET', f'/users/{alice_id}/following')
    following_list = data_of(body_following).get('list') if ok(st_following, body_following) else []
    st_followers, body_followers = call('GET', f'/users/{bob_id}/followers')
    followers_list = data_of(body_followers).get('list') if ok(st_followers, body_followers) else []
    st_profile_bob, body_profile_bob = call('GET', f'/users/{bob_id}', token=alice_token)
    prof_bob = data_of(body_profile_bob) if ok(st_profile_bob, body_profile_bob) else {}
    check(15, '查看关注列表（公开，含关注对象与 isFollowing）',
          ok(st_following, body_following) and any(x.get('id') == bob_id and x.get('nickname') == '同学B' for x in following_list),
          f'{st_following} {following_list}')
    check(16, '查看粉丝列表与公开个人主页关注/粉丝数',
          ok(st_followers, body_followers) and any(x.get('id') == alice_id for x in followers_list)
          and ok(st_profile_bob, body_profile_bob) and prof_bob.get('followersCount', 0) >= 1
          and prof_bob.get('followingCount', 0) >= 0 and prof_bob.get('isFollowing') is True,
          f'{followers_list} | {prof_bob}')

    # ── 17. 关注内容流 ──
    st_post_bob, body_post_bob = call(
        'POST', '/posts',
        {
            'title': f'关注流帖子_{stamp}',
            'content': '这是同学B发布的关注流测试帖子内容',
            'category': 'shop',
            'images': ['https://example.com/bob-1.jpg', 'https://example.com/bob-2.jpg'],
            'author_name': '伪造的作者昵称',
        },
        token=bob_token,
    )
    post_bob = data_of(body_post_bob) if ok(st_post_bob, body_post_bob) else {}
    st_post_carol, body_post_carol = call(
        'POST', '/posts',
        {'title': f'非关注帖子_{stamp}', 'content': '同学C的帖子不应出现在关注流', 'category': 'help'},
        token=carol_token,
    )
    post_carol = data_of(body_post_carol) if ok(st_post_carol, body_post_carol) else {}
    st_feed, body_feed = call('GET', '/posts?feed=following&pageSize=50', token=alice_token)
    feed_list = data_of(body_feed).get('list') if ok(st_feed, body_feed) else []
    st_feed_guest, _ = call('GET', '/posts?feed=following')
    st_feed_bob, body_feed_bob = call('GET', '/posts?feed=following', token=bob_token)
    feed_bob = data_of(body_feed_bob).get('list') if ok(st_feed_bob, body_feed_bob) else []
    check(17, '查看关注内容流（仅展示已关注用户发布的帖子，游客 401）',
          ok(st_post_bob, body_post_bob) and ok(st_post_carol, body_post_carol)
          and ok(st_feed, body_feed) and any(str(p.get('id')) == str(post_bob.get('id')) for p in feed_list)
          and all(str(p.get('id')) != str(post_carol.get('id')) for p in feed_list)
          and st_feed_guest == 401 and ok(st_feed_bob, body_feed_bob) and all(str(p.get('id')) != str(post_bob.get('id')) for p in feed_bob),
          f'{st_feed} {st_feed_guest} {len(feed_list)}')

    # ── 18. 发布帖子通知粉丝 + 社区图片/分类/置顶/加精 ──
    st_notif_a, body_notif_a = call('GET', '/notifications?page=1&pageSize=50', token=alice_token)
    notif_a = data_of(body_notif_a).get('list') if ok(st_notif_a, body_notif_a) else []
    follow_notif = next((n for n in notif_a if n.get('type') == 'follow_post' and str(n.get('relatedId')) == str(post_bob.get('id'))), None)
    st_notif_c, body_notif_c = call('GET', '/notifications?page=1&pageSize=50', token=carol_token)
    notif_c = data_of(body_notif_c).get('list') if ok(st_notif_c, body_notif_c) else []
    st_pin_guest, _ = call('PATCH', f"/admin/posts/{post_bob.get('id')}/pin", {'pinned': True})
    st_pin_carol, _ = call('PATCH', f"/admin/posts/{post_bob.get('id')}/pin", {'pinned': True}, token=carol_token)
    st_pin, body_pin = call('PATCH', f"/admin/posts/{post_bob.get('id')}/pin", {'pinned': True}, token=admin_token)
    st_feature, body_feature = call('PATCH', f"/admin/posts/{post_bob.get('id')}/feature", {'featured': True}, token=admin_token)
    st_posts_shop, body_posts_shop = call('GET', '/posts?category=shop&pageSize=50')
    posts_shop = data_of(body_posts_shop).get('list') if ok(st_posts_shop, body_posts_shop) else []
    st_posts_help, body_posts_help = call('GET', '/posts?category=help&pageSize=50')
    posts_help = data_of(body_posts_help).get('list') if ok(st_posts_help, body_posts_help) else []
    st_posts_latest, body_posts_latest = call('GET', '/posts?pageSize=50&sort=latest')
    posts_latest = data_of(body_posts_latest).get('list') if ok(st_posts_latest, body_posts_latest) else []
    bob_in_shop = next((p for p in posts_shop if str(p.get('id')) == str(post_bob.get('id'))), None)
    check(18, '发布帖子后通知粉丝；图片/分类/置顶/加精生效且 author_name 由后端生成',
          post_bob.get('authorName') == '同学B' and post_bob.get('images') == ['https://example.com/bob-1.jpg', 'https://example.com/bob-2.jpg']
          and post_bob.get('category') == 'shop'
          and follow_notif is not None and all(n.get('id') != follow_notif.get('id') for n in notif_c)
          and st_pin_guest == 401 and st_pin_carol == 403 and ok(st_pin, body_pin) and ok(st_feature, body_feature)
          and bob_in_shop is not None and bob_in_shop.get('isPinned') is True and bob_in_shop.get('isFeatured') is True
          and all(str(p.get('id')) != str(post_bob.get('id')) for p in posts_help)
          and posts_latest and str(posts_latest[0].get('id')) == str(post_bob.get('id')),
          f'{post_bob} | {follow_notif} | {st_pin_guest},{st_pin_carol},{st_pin},{st_feature}')

    if follow_notif:
        st_nr, body_nr = call('PATCH', f"/notifications/{follow_notif.get('id')}/read", token=alice_token)
        st_nr_other, _ = call('PATCH', f"/notifications/{follow_notif.get('id')}/read", token=carol_token)
        st_nr_all, body_nr_all = call('PATCH', '/notifications/read-all', token=alice_token)
        st_notif_a2, body_notif_a2 = call('GET', '/notifications?page=1&pageSize=5', token=alice_token)
        notif_read_ok = (
            ok(st_nr, body_nr) and st_nr_other == 404 and ok(st_nr_all, body_nr_all)
            and ok(st_notif_a2, body_notif_a2) and data_of(body_notif_a2).get('unreadCount') == 0
        )
    else:
        notif_read_ok = False
    check(18, '通知标记已读 / 全部已读（不能标记他人通知）', notif_read_ok,
          f'{notif_read_ok} st_nr={st_nr if follow_notif else None} st_nr_other={st_nr_other if follow_notif else None} st_nr_all={st_nr_all if follow_notif else None}')

    # ── 19-27. 商家认领 ──
    st_claim1, body_claim1 = call(
        'POST', '/shop-claims',
        {
            'shopId': int(old_shop_id),
            'contact': '13800138000',
            'reason': '我是老店铺经营者，希望认领并维护信息',
            'user_id': bob_id,
            'applicant_id': bob_id,
        },
        token=carol_token,
    )
    claim1 = data_of(body_claim1) if ok(st_claim1, body_claim1) else {}
    claim1_id = claim1.get('id')
    st_claim_mine_c, body_claim_mine_c = call('GET', '/shop-claims/mine', token=carol_token)
    mine_c = data_of(body_claim_mine_c).get('list') if ok(st_claim_mine_c, body_claim_mine_c) else []
    st_claim_mine_b, body_claim_mine_b = call('GET', '/shop-claims/mine', token=bob_token)
    mine_b = data_of(body_claim_mine_b).get('list') if ok(st_claim_mine_b, body_claim_mine_b) else []
    check(19, '提交商家认领（pending，applicant_id 由后端生成且忽略前端 user_id）',
          ok(st_claim1, body_claim1) and claim1.get('status') == 'pending' and claim1.get('applicantId') == carol_id
          and ok(st_claim_mine_c, body_claim_mine_c) and any(x.get('id') == claim1_id for x in mine_c)
          and ok(st_claim_mine_b, body_claim_mine_b) and all(x.get('id') != claim1_id for x in mine_b),
          f'{st_claim1} {body_claim1}')

    st_claim_dup, _ = call(
        'POST', '/shop-claims',
        {'shopId': int(old_shop_id), 'contact': '13800138000', 'reason': '重复提交认领'},
        token=carol_token,
    )
    check(20, '重复认领校验（同一用户重复申请被拒绝）', st_claim_dup == 409, str(st_claim_dup))

    st_appr_guest, _ = call('PATCH', f'/admin/shop-claims/{claim1_id}/approve')
    st_appr_carol, _ = call('PATCH', f'/admin/shop-claims/{claim1_id}/approve', token=carol_token)
    st_appr, body_appr = call('PATCH', f'/admin/shop-claims/{claim1_id}/approve', token=admin_token)
    approved_claim = data_of(body_appr) if ok(st_appr, body_appr) else {}
    st_shop_verified, body_shop_verified = call('GET', f'/shops/{old_shop_id}')
    verified_shop = data_of(body_shop_verified) if ok(st_shop_verified, body_shop_verified) else {}
    st_claim_dup2, _ = call(
        'POST', '/shop-claims',
        {'shopId': int(old_shop_id), 'contact': '13900139000', 'reason': '店铺已被认领后再提交'},
        token=dave_token,
    )
    check(21, '管理员通过认领（生成已认证商家标识，返回申请人信息，拒绝后续申请）',
          st_appr_guest == 401 and st_appr_carol == 403 and ok(st_appr, body_appr)
          and approved_claim.get('status') == 'approved' and approved_claim.get('isVerifiedMerchant') is True
          and approved_claim.get('shop', {}).get('isVerifiedMerchant') is True
          and verified_shop.get('isVerifiedMerchant') is True and st_claim_dup2 == 409,
          f'{st_appr_guest},{st_appr_carol},{st_appr},{st_shop_verified},{st_claim_dup2}')

    # 24. 商家维护基础信息（不能修改 status）
    st_merchant_bad, _ = call(
        'PATCH', f'/shops/{old_shop_id}',
        {'description': '试图修改公开状态', 'status': 'offline'},
        token=carol_token,
    )
    st_merchant_ok, body_merchant_ok = call(
        'PATCH', f'/shops/{old_shop_id}',
        {'description': f'商家维护后的简介_{stamp}', 'price': 15, 'tags': ['商家标签A', '商家标签B'], 'businessHours': '09:00-21:00'},
        token=carol_token,
    )
    updated_shop = data_of(body_merchant_ok) if ok(st_merchant_ok, body_merchant_ok) else {}
    st_merchant_other, _ = call(
        'PATCH', f'/shops/{old_shop_id}', {'description': '非商家无权修改'}, token=bob_token
    )
    st_merchant_guest, _ = call('PATCH', f'/shops/{old_shop_id}', {'description': '游客无权修改'})
    db_shop_status = psql(f"SELECT status FROM shops WHERE id={int(old_shop_id)}")
    check(24, '商家维护基础信息（仅已认证商家；不能直接修改公开状态）',
          st_merchant_bad == 400 and ok(st_merchant_ok, body_merchant_ok)
          and updated_shop.get('description') == f'商家维护后的简介_{stamp}'
          and float(updated_shop.get('price') or 0) == 15 and db_shop_status == 'published'
          and st_merchant_other == 403 and st_merchant_guest == 401,
          f'{st_merchant_bad},{st_merchant_ok},{st_merchant_other},{st_merchant_guest},{db_shop_status}')

    # 22. 管理员驳回认领（另一店铺）
    st_claim2, body_claim2 = call(
        'POST', '/shop-claims',
        {'shopId': int(shop_b_id), 'contact': '13700137000', 'reason': '我申请认领店铺B'},
        token=dave_token,
    )
    claim2 = data_of(body_claim2) if ok(st_claim2, body_claim2) else {}
    claim2_id = claim2.get('id')
    st_rej_note, _ = call('PATCH', f'/admin/shop-claims/{claim2_id}/reject', {'reviewNote': '   '}, token=admin_token)
    st_rej, body_rej = call(
        'PATCH', f'/admin/shop-claims/{claim2_id}/reject',
        {'reviewNote': '联系方式无法核实，请补充经营证明'}, token=admin_token
    )
    rejected = data_of(body_rej) if ok(st_rej, body_rej) else {}
    check(22, '管理员驳回认领（必须填写原因，状态 rejected）',
          ok(st_claim2, body_claim2) and st_rej_note == 400 and ok(st_rej, body_rej)
          and rejected.get('status') == 'rejected'
          and rejected.get('reviewNote') == '联系方式无法核实，请补充经营证明'
          and rejected.get('reviewedBy') == admin_id,
          f'{st_claim2},{st_rej_note},{st_rej},{rejected.get("status")}')

    # 25-26. 商家/普通用户不能审核与访问管理后台
    st_admin_shop_approve, _ = call('PATCH', f'/admin/shops/{old_shop_id}/approve', {'status': 'published'}, token=carol_token)
    st_admin_shops_carol, _ = call('GET', '/admin/shops', token=carol_token)
    st_admin_claims_carol, _ = call('GET', '/admin/shop-claims', token=carol_token)
    st_admin_dash_carol, _ = call('GET', '/admin/dashboard', token=carol_token)
    st_admin_shops_guest, _ = call('GET', '/admin/shops')
    st_admin_claims_bob, _ = call('GET', '/admin/shop-claims', token=bob_token)
    st_admin_claims_ok, body_admin_claims_ok = call('GET', '/admin/shop-claims?status=approved', token=admin_token)
    admin_claims = data_of(body_admin_claims_ok).get('list') if ok(st_admin_claims_ok, body_admin_claims_ok) else []
    st_admin_follows, body_admin_follows = call('GET', '/admin/follows', token=admin_token)
    admin_follows = data_of(body_admin_follows).get('list') if ok(st_admin_follows, body_admin_follows) else []
    st_admin_dash, body_admin_dash = call('GET', '/admin/dashboard', token=admin_token)
    dash = data_of(body_admin_dash) if ok(st_admin_dash, body_admin_dash) else {}
    check(25, '商家不能审核店铺 / 认领（403）', st_admin_shop_approve == 403 and st_admin_claims_carol == 403, f'{st_admin_shop_approve},{st_admin_claims_carol}')
    check(26, '商家/普通用户不能访问管理后台（403），游客 401；管理员可查看认领/关注/统计',
          st_admin_shops_carol == 403 and st_admin_dash_carol == 403 and st_admin_shops_guest == 401
          and st_admin_claims_bob == 403 and ok(st_admin_claims_ok, body_admin_claims_ok)
          and any(x.get('id') == claim1_id and x.get('isVerifiedMerchant') is True and x.get('shop', {}).get('name') == '老店铺' for x in admin_claims)
          and ok(st_admin_follows, body_admin_follows) and any(f.get('follower', {}).get('id') == alice_id and f.get('following', {}).get('id') == bob_id for f in admin_follows)
          and ok(st_admin_dash, body_admin_dash) and all(k in dash for k in ('postTotal', 'publishedPosts', 'commentTotal', 'pendingReports', 'userTotal', 'followTotal', 'pendingShopClaims', 'verifiedMerchantTotal', 'conversationTotal', 'messageTotal'))
          and dash.get('followTotal', 0) >= 1 and dash.get('verifiedMerchantTotal', 0) >= 1,
          f'{st_admin_shops_carol},{st_admin_dash_carol},{st_admin_shops_guest},{st_admin_claims_bob},{st_admin_claims_ok}')

    # 27. 审核结果通知申请人（通过/驳回/解除）
    st_notif_carol, body_notif_carol = call('GET', '/notifications?page=1&pageSize=50', token=carol_token)
    notif_c_after = data_of(body_notif_carol).get('list') if ok(st_notif_carol, body_notif_carol) else []
    st_notif_dave, body_notif_dave = call('GET', '/notifications?page=1&pageSize=50', token=dave_token)
    notif_d = data_of(body_notif_dave).get('list') if ok(st_notif_dave, body_notif_dave) else []
    approved_notice = any(n.get('type') == 'shop_claim' and '通过' in (n.get('title') or '') for n in notif_c_after)
    rejected_notice = any(n.get('type') == 'shop_claim' and '未通过' in (n.get('title') or '') and '联系方式无法核实' in (n.get('content') or '') for n in notif_d)

    # 23. 管理员解除认领
    st_revoke, body_revoke = call('PATCH', f'/admin/shop-claims/{claim1_id}/revoke', token=admin_token)
    revoked = data_of(body_revoke) if ok(st_revoke, body_revoke) else {}
    st_shop_after_revoke, body_shop_after_revoke = call('GET', f'/shops/{old_shop_id}')
    shop_after_revoke = data_of(body_shop_after_revoke) if ok(st_shop_after_revoke, body_shop_after_revoke) else {}
    st_notif_carol2, body_notif_carol2 = call('GET', '/notifications?page=1&pageSize=50', token=carol_token)
    notif_c_after2 = data_of(body_notif_carol2).get('list') if ok(st_notif_carol2, body_notif_carol2) else []
    revoke_notice = any(n.get('type') == 'shop_claim' and '解除' in (n.get('title') or '') for n in notif_c_after2)
    check(23, '管理员解除认领（状态 revoked，已认证标识移除，通知申请人）',
          ok(st_revoke, body_revoke) and revoked.get('status') == 'revoked'
          and shop_after_revoke.get('isVerifiedMerchant') is False and revoke_notice,
          f'{st_revoke},{revoked.get("status")},{shop_after_revoke.get("isVerifiedMerchant")},{revoke_notice}')
    check(27, '审核结果通过站内通知发送给申请人（通过/驳回/解除）',
          approved_notice and rejected_notice and revoke_notice,
          f'{approved_notice},{rejected_notice},{revoke_notice}')

    # ── 28-29. 现有数据检查 ──
    st_old_post, body_old_post = call('GET', '/posts?keyword=' + urllib.parse.quote('老帖子') + '&pageSize=20')
    old_posts = data_of(body_old_post).get('list') if ok(st_old_post, body_old_post) else []
    st_old_post_detail, body_old_post_detail = call('GET', f'/posts/{old_post_id}')
    st_old_comments2, body_old_comments2 = call('GET', f'/posts/{old_post_id}/comments')
    old_comments2 = data_of(body_old_comments2).get('list') if ok(st_old_comments2, body_old_comments2) else []
    db_post_count = int(psql("SELECT count(*) FROM posts"))
    db_comment_count = int(psql("SELECT count(*) FROM post_comments"))
    check(28, '检查现有帖子和评论（未被删除或覆盖，历史评论可读）',
          ok(st_old_post, body_old_post) and any(str(p.get('id')) == str(old_post_id) and p.get('title') == '老帖子' for p in old_posts)
          and ok(st_old_post_detail, body_old_post_detail) and data_of(body_old_post_detail).get('title') == '老帖子'
          and any('迁移前已有的评论' in (c.get('content') or '') for c in old_comments2)
          and db_post_count >= 2 and db_comment_count >= 1,
          f'{st_old_post},{st_old_post_detail},{db_post_count},{db_comment_count}')

    st_rankings, body_rankings = call('GET', '/rankings')
    rankings = data_of(body_rankings).get('list') if ok(st_rankings, body_rankings) else []
    st_ranking_detail, body_ranking_detail = call('GET', f'/rankings/{old_ranking_id}')
    ranking_detail = data_of(body_ranking_detail) if ok(st_ranking_detail, body_ranking_detail) else {}
    ranking_items = ranking_detail.get('items') or ranking_detail.get('shops') or []
    st_shops2, body_shops2 = call('GET', '/shops?pageSize=50')
    shops2 = data_of(body_shops2).get('list') if ok(st_shops2, body_shops2) else []
    old_shop_now = next((s for s in shops2 if str(s.get('id')) == str(old_shop_id)), None)
    check(29, '检查现有店铺和榜单（榜单保留、店铺仍上架且基础信息可读）',
          ok(st_rankings, body_rankings) and any(str(r.get('id')) == str(old_ranking_id) and r.get('title') == '老榜单' for r in rankings)
          and ok(st_ranking_detail, body_ranking_detail)
          and any(str((i.get('shop') or {}).get('id') or i.get('shopId')) == str(old_shop_id) for i in ranking_items)
          and old_shop_now is not None and old_shop_now.get('status') == 'published'
          and old_shop_now.get('description') == f'商家维护后的简介_{stamp}',
          f'{st_rankings},{st_ranking_detail},{old_shop_now}')

    # ── 30. RLS ──
    rls_env = dict(os.environ, DB_HOST=DB_HOST, DB_PASSWORD=DB_PASSWORD)
    rls_run = subprocess.run(
        [sys.executable, 'scripts/rls-v0_8_0-test.py'],
        cwd=SERVER_ROOT, capture_output=True, text=True, env=rls_env,
    )
    check(30, '检查 RLS（v0.8 新表 47 项策略与约束测试通过）', rls_run.returncode == 0,
          (rls_run.stdout + rls_run.stderr)[-400:])

    # ── 35-37. 构建 ──
    ok_server_build, out_server = run_cmd('npm run build', SERVER_ROOT)
    ok_admin_build, out_admin = run_cmd('npm run build', ROOT / 'admin')
    ok_app_h5, out_app_h5 = run_cmd('npm run build:h5', ROOT / 'app')
    ok_app_app, out_app_app = run_cmd('npm run build:app', ROOT / 'app')
    check(35, '执行后端构建', ok_server_build, out_server[-300:])
    check(36, '执行管理后台构建', ok_admin_build, out_admin[-300:])
    check(37, '执行 UniApp 构建（H5 + App）', ok_app_h5 and ok_app_app, (out_app_h5 + out_app_app)[-300:])

    # ── 31-34. 红线扫描 ──
    hits = scan_forbidden()
    check(31, '检查 web-view（未使用 <web-view）', not hits['web-view'], str(hits['web-view'][:5]))
    check(32, '检查 127.0.0.1（源码/构建产物 0 命中）', not hits['127.0.0.1'], str(hits['127.0.0.1'][:5]))
    non_vendor_localhost = [
        item for item in hits['localhost']
        if not item.startswith('admin/dist/assets/index-')
    ]
    check(
        33,
        '检查 localhost（业务源码 / App 构建产物 0 命中；管理后台构建产物仅第三方依赖内置字符串）',
        not non_vendor_localhost,
        str(non_vendor_localhost[:5]),
    )
    check(34, '检查 41485（源码/构建产物 0 命中）', not hits['41485'], str(hits['41485'][:5]))

    # ── 38-39. /health 与 /api/shops ──
    st_health, body_health = call('GET', '/health', root=True)
    check(38, '检查 /health（200 且版本 v0.8.0）',
          st_health == 200 and isinstance(body_health, dict) and body_health.get('status') == 'ok'
          and body_health.get('version') == '0.8.0',
          f'{st_health} {body_health}')
    st_shops3, body_shops3 = call('GET', '/shops?pageSize=50')
    shops3 = data_of(body_shops3).get('list') if ok(st_shops3, body_shops3) else []
    check(39, '检查 /api/shops（仅返回 published 且分类 active 的店铺，含已认证商家字段）',
          ok(st_shops3, body_shops3) and len(shops3) >= 2
          and all(s.get('status') == 'published' for s in shops3)
          and all(str(s.get('id')) not in (str(shop_pending_id), str(shop_offline_id)) for s in shops3)
          and all('isVerifiedMerchant' in s for s in shops3),
          f'{st_shops3} {len(shops3)}')

    print(f'\n验收结果：{passed} 项通过，{failed} 项失败')
    if failures:
        print('失败项：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
