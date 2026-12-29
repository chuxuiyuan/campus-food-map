#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.9.0 交付验收脚本（61 项）。

覆盖：用户半星评分与评价、平台测评、评分审核/隐藏/删除/恢复与审计记录、
自动榜单（高分榜 / 人气榜 / 好评榜 / 编辑推荐榜）、榜单规则与发布/下架、
帖子置顶（含有效期与过期）/加精/隐藏/恢复/删除、权限隔离（401/403）、
现有数据完整性、RLS、红线扫描、三端构建、/health、/api/shops、/api/rankings。

用法：
  cd server
  DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres DB_PASSWORD=postgres \
  DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 \
  python3 scripts/acceptance-v0_9_0.py
"""
import datetime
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
PASSWORD = 'CampusV090Test!'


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
DB_HOST = os.environ.get('DB_HOST', ENV.get('DB_HOST', '127.0.0.1'))
DB_PORT = os.environ.get('DB_PORT', ENV.get('DB_PORT', '5432'))
DB_USER = os.environ.get('DB_USER', ENV.get('DB_USER', 'postgres'))
DB_PASSWORD = os.environ.get('DB_PASSWORD', ENV.get('DB_PASSWORD', 'postgres'))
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
    alice_token, alice_id = register('alice_' + base_fox, '评分同学A')
    bob_token, bob_id = register('bob_' + base_fox, '评分同学B')
    carol_token, carol_id = register('carol_' + base_fox, '评分同学C')
    dave_token, dave_id = register('dave_' + base_fox, '评分同学D')
    erin_token, erin_id = register('erin_' + base_fox, '评分同学E')
    guest_rater_token, guest_rater_id = register('rater_' + base_fox, '既有评分用户')
    admin_email = 'admin_' + base_fox
    admin_token, admin_id = register(admin_email, '测试管理员')
    psql(f"UPDATE profiles SET role='super_admin', nickname='测试管理员' WHERE id='{admin_id}'")
    st_login, body_login = call('POST', '/auth/login', {'email': admin_email, 'password': PASSWORD})
    if ok(st_login, body_login):
        admin_token = (data_of(body_login).get('session') or {}).get('accessToken') or admin_token

    cat_id = psql("SELECT id FROM categories WHERE name='食堂' LIMIT 1")
    if not cat_id:
        cat_id = psql("SELECT id FROM categories WHERE status='active' ORDER BY id LIMIT 1")

    test_cat_id = int(psql(
        f"INSERT INTO categories (name, status, sort) VALUES ('v09测试分类_{stamp}', 'active', 99) RETURNING id"
    ))

    def new_shop(name, status='published', category=test_cat_id):
        return int(psql(
            f"INSERT INTO shops (name, category_id, location, price, rating, status) "
            f"VALUES ('{name}_{stamp}', {category}, '测试位置', 15, 4.0, '{status}') RETURNING id"
        ))

    guest_shop = new_shop('游客查看评分店铺')
    shop_a = new_shop('评分测试店铺A')
    shop_b = new_shop('排名高分店铺B')
    shop_c = new_shop('排名低分店铺C')
    shop_d = new_shop('编辑推荐店铺D')
    pending_shop = new_shop('待审核评分店铺', 'pending')
    offline_shop = new_shop('已下架评分店铺', 'offline')

    # 游客可查看的既有评分（4.5 分 + 文字评价）
    psql(
        f"INSERT INTO shop_ratings (shop_id, user_id, score, review, status) "
        f"VALUES ({guest_shop}, '{guest_rater_id}', 4.5, '游客可查看的既有评价', 'active')"
    )

    # 记录迁移前既有数据基线（用于第 50 项检查）
    old_shop_id = psql("SELECT id FROM shops WHERE status='published' ORDER BY id LIMIT 1")
    old_shop_name = psql(f"SELECT name FROM shops WHERE id={old_shop_id}")
    old_ranking_id = psql("SELECT id FROM rankings ORDER BY id LIMIT 1")
    old_ranking_title = psql(f"SELECT title FROM rankings WHERE id={old_ranking_id}")
    old_post_id = psql("SELECT id FROM posts ORDER BY id LIMIT 1")
    old_post_title = psql(f"SELECT title FROM posts WHERE id={old_post_id}")
    old_comment_id = psql("SELECT id FROM post_comments ORDER BY id LIMIT 1")
    old_comment_content = psql(f"SELECT content FROM post_comments WHERE id={old_comment_id}")
    old_review_id = psql("SELECT id FROM reviews ORDER BY id LIMIT 1")
    old_review_content = psql(f"SELECT content FROM reviews WHERE id={old_review_id}")

    # ── 1-4 游客 ──
    st1, b1 = call('GET', '/shops?pageSize=50')
    st1b, b1b = call('GET', f'/shops/{guest_shop}')
    shops_list = data_of(b1).get('list') if ok(st1, b1) else []
    check(1, '游客查看店铺（公开列表与详情可见，pending / offline 不可见）',
          ok(st1, b1) and ok(st1b, b1b) and data_of(b1b).get('id') == guest_shop
          and all(s.get('status') == 'published' for s in shops_list)
          and call('GET', f'/shops/{pending_shop}')[0] == 404
          and call('GET', f'/shops/{offline_shop}')[0] == 404,
          f'{st1},{st1b}')

    st2, b2 = call('GET', f'/shops/{guest_shop}/ratings')
    st2s, b2s = call('GET', f'/shops/{guest_shop}/rating-summary')
    ratings2 = data_of(b2).get('list') if ok(st2, b2) else []
    check(2, '游客查看评分（评分列表与汇总可访问）',
          ok(st2, b2) and len(ratings2) >= 1
          and ok(st2s, b2s) and float(data_of(b2s).get('averageScore') or 0) == 4.5
          and int(data_of(b2s).get('ratingCount') or 0) >= 1,
          f'{st2},{st2s},{data_of(b2s)}')

    check(3, '游客查看评价（公开评价正文可见）',
          any(r.get('review') == '游客可查看的既有评价' for r in ratings2),
          str(ratings2[:1]))

    st4, _ = call('POST', f'/shops/{shop_a}/ratings', {'score': 5, 'review': '游客评分'})
    check(4, '游客不能评分（未登录返回 401）', st4 == 401, str(st4))

    # ── 5-11 登录用户评分与评价 ──
    st5, b5 = call('POST', f'/shops/{shop_a}/ratings', {'score': 4.5, 'review': '第一次评价'}, alice_token)
    alice_rating = data_of(b5)
    alice_rating_id = alice_rating.get('id')
    check(5, '登录后评分（支持 0.5 半星，实时返回平均分与人数）',
          ok(st5, b5) and float(alice_rating.get('score') or 0) == 4.5
          and alice_rating.get('status') == 'active'
          and float((alice_rating.get('summary') or {}).get('averageScore') or 0) == 4.5
          and int((alice_rating.get('summary') or {}).get('ratingCount') or 0) == 1,
          f'{st5},{b5}')

    st6, b6 = call('POST', f'/shops/{shop_a}/ratings', {'score': 4, 'review': '重复评分'}, alice_token)
    check(6, '同一用户重复评分被拒绝（409）', st6 == 409 and not ok(st6, b6), f'{st6},{b6}')

    st7, b7 = call('PATCH', f'/shops/{shop_a}/ratings', {'score': 5, 'review': '修改后的评价'}, alice_token)
    check(7, '用户修改自己的评分（分值 / 文字评价更新，人数仍为 1）',
          ok(st7, b7) and float(data_of(b7).get('score') or 0) == 5.0
          and data_of(b7).get('review') == '修改后的评价'
          and int((data_of(b7).get('summary') or {}).get('ratingCount') or 0) == 1,
          f'{st7},{b7}')

    st8a, _ = call('PATCH', f'/admin/ratings/{alice_rating_id}', {'score': 1}, bob_token)
    st8b, _ = call('PATCH', f'/shops/{shop_a}/ratings', {'score': 1, 'review': '冒改他人'}, bob_token)
    st8c, b8c = call('GET', f'/shops/{shop_a}/rating-summary', token=alice_token)
    alice_current = data_of(b8c).get('currentUserRating') or {}
    check(8, '用户不能修改他人评分（越权修改被拒绝，原评分不变）',
          st8a in (403, 404) and st8b == 404 and ok(st8c, b8c)
          and float(alice_current.get('score') or 0) == 5.0
          and alice_current.get('review') == '修改后的评价',
          f'{st8a},{st8b},{alice_current}')

    range_checks = [
        call('PATCH', f'/shops/{shop_a}/ratings', {'score': 0.5}, alice_token)[0],
        call('PATCH', f'/shops/{shop_a}/ratings', {'score': 6}, alice_token)[0],
        call('PATCH', f'/shops/{shop_a}/ratings', {'score': 4.3}, alice_token)[0],
        call('POST', f'/shops/{shop_a}/ratings', {'score': 0}, bob_token)[0],
    ]
    extra_field_status = call('POST', f'/shops/{shop_a}/ratings', {'score': 4, 'rating': 4, 'ranking': 1, 'author_name': '伪造'}, bob_token)[0]
    check(9, '评分范围校验（1–5、0.5 步进；前端传入 rating / ranking / author_name 被拒绝）',
          all(s == 400 for s in range_checks) and extra_field_status == 400,
          f'{range_checks},{extra_field_status}')

    st10, b10 = call('POST', f'/shops/{shop_a}/ratings', {'score': 4.0, 'review': '第二条评价'}, carol_token)
    carol_rating_id = data_of(b10).get('id')
    check(10, '提交评价（另一位用户提交 4.0 分与文字评价）',
          ok(st10, b10) and float(data_of(b10).get('score') or 0) == 4.0
          and data_of(b10).get('review') == '第二条评价',
          f'{st10},{b10}')

    st11, b11 = call('PATCH', f'/shops/{shop_a}/ratings', {'review': '修改后的评价二版'}, alice_token)
    check(11, '修改评价（仅修改文字评价，分值不变）',
          ok(st11, b11) and data_of(b11).get('review') == '修改后的评价二版'
          and float(data_of(b11).get('score') or 0) == 5.0,
          f'{st11},{b11}')

    before_del_summary = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1])
    st12, b12 = call('DELETE', f'/shops/{shop_a}/ratings', token=carol_token)
    check(12, '删除评价（用户删除自己的评分与评价）',
          ok(st12, b12) and data_of(b12).get('deleted') is True,
          f'{st12},{b12}')

    # 13 隐藏（管理员）
    st13, b13 = call('PATCH', f'/admin/ratings/{alice_rating_id}/hide', {'reason': '疑似恶意评分'}, admin_token)
    after_hide_summary = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1])
    public_after_hide = data_of(call('GET', f'/shops/{shop_a}/ratings')[1]).get('list') or []
    check(13, '隐藏评价（管理员隐藏后公开列表与汇总不再统计）',
          ok(st13, b13) and data_of(b13).get('status') == 'hidden'
          and data_of(b13).get('hiddenReason') == '疑似恶意评分'
          and int(after_hide_summary.get('ratingCount') or 0) == 0
          and all(str(item.get('id')) != str(alice_rating_id) for item in public_after_hide),
          f'{st13},{after_hide_summary}')

    st14, b14 = call('PATCH', f'/admin/ratings/{alice_rating_id}/restore', {'reason': '误处理恢复'}, admin_token)
    after_restore_summary = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1])
    check(14, '恢复评价（恢复后重新计入平均分与人数）',
          ok(st14, b14) and data_of(b14).get('status') == 'active'
          and int(after_restore_summary.get('ratingCount') or 0) == 1
          and float(after_restore_summary.get('averageScore') or 0) == 5.0,
          f'{st14},{after_restore_summary}')

    check(15, '删除评价后平均分更新（4.5 → 5.0，实时重算）',
          float(before_del_summary.get('averageScore') or 0) == 4.5
          and float(after_restore_summary.get('averageScore') or 0) == 5.0,
          f'{before_del_summary.get("averageScore")}->{after_restore_summary.get("averageScore")}')

    check(16, '评分人数更新（删除前 2 人 → 删除后 1 人）',
          int(before_del_summary.get('ratingCount') or 0) == 2
          and int(after_restore_summary.get('ratingCount') or 0) == 1,
          f'{before_del_summary.get("ratingCount")}->{after_restore_summary.get("ratingCount")}')

    dist_before = before_del_summary.get('distribution') or {}
    dist_after = after_restore_summary.get('distribution') or {}
    check(17, '星级分布更新（4 星计数 1→0，5 星计数保持 1）',
          int(dist_before.get('4') or 0) == 1 and int(dist_after.get('4') or 0) == 0
          and int(dist_after.get('5') or 0) == 1 and int(dist_after.get('4.5') or 0) == 0,
          f'{dist_before} -> {dist_after}')

    # ── 18-23 平台测评与权限 ──
    st18, b18 = call('POST', f'/admin/shops/{shop_a}/admin-rating', {'score': 4.5, 'comment': '编辑实地探访', 'reason': '编辑推荐测评'}, admin_token)
    pub_platform = data_of(call('GET', f'/shops/{shop_a}/admin-rating')[1])
    check(18, '管理员设置平台测评（与用户评分分开存储，详情可查看）',
          ok(st18, b18) and float(data_of(b18).get('score') or 0) == 4.5
          and data_of(b18).get('comment') == '编辑实地探访'
          and float(pub_platform.get('score') or 0) == 4.5
          and int(pub_platform.get('count') or 0) >= 1,
          f'{st18},{b18},{pub_platform}')

    st19, b19 = call('PATCH', f'/admin/shops/{shop_a}/admin-rating', {'score': 5.0, 'comment': '更新平台测评', 'reason': '更正测评'}, admin_token)
    check(19, '管理员修改平台测评（分值 / 说明更新，独立于用户评分）',
          ok(st19, b19) and float(data_of(b19).get('score') or 0) == 5.0
          and data_of(b19).get('comment') == '更新平台测评',
          f'{st19},{b19}')

    st20, b20 = call('DELETE', f'/admin/shops/{shop_a}/admin-rating', {'reason': '编辑误操作删除'}, admin_token)
    pub_after_delete = data_of(call('GET', f'/shops/{shop_a}/admin-rating')[1])
    check(20, '管理员删除平台测评（用户评分不受影响）',
          ok(st20, b20) and data_of(b20).get('deleted') is True
          and pub_after_delete.get('score') is None
          and float(data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1]).get('averageScore') or 0) == 5.0,
          f'{st20},{b20},{pub_after_delete}')

    st21a, _ = call('PATCH', f'/admin/ratings/{alice_rating_id}', {'score': 1}, admin_token)
    st21b, b21b = call('GET', f'/shops/{shop_a}/rating-summary', token=alice_token)
    alice_after_admin_attempt = data_of(b21b).get('currentUserRating') or {}
    check(21, '管理员不能修改用户评分（无修改分值接口，分值保持不变）',
          st21a in (404, 405) and float(alice_after_admin_attempt.get('score') or 0) == 5.0,
          f'{st21a},{alice_after_admin_attempt}')

    st22a, _ = call('POST', f'/admin/shops/{shop_a}/admin-rating', {'score': 5, 'comment': '越权', 'reason': '越权'}, alice_token)
    st22b, _ = call('PATCH', f'/admin/shops/{shop_a}/admin-rating', {'score': 5, 'reason': '越权'}, alice_token)
    st22c, _ = call('DELETE', f'/admin/shops/{shop_a}/admin-rating', {'reason': '越权'}, alice_token)
    check(22, '普通用户不能设置平台测评（管理接口返回 403）',
          st22a == 403 and st22b == 403 and st22c == 403, f'{st22a},{st22b},{st22c}')

    st23a, _ = call('DELETE', f'/admin/ratings/{alice_rating_id}', {'reason': '越权删除'}, bob_token)
    st23b, _ = call('DELETE', f'/shops/{shop_a}/ratings', token=bob_token)
    still_alice = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1]).get('ratingCount')
    check(23, '普通用户不能删除他人评分（越权 403，未拥有评分删除 404，原评分保留）',
          st23a == 403 and st23b == 404 and int(still_alice or 0) == 1,
          f'{st23a},{st23b},{still_alice}')

    # ── 24-27 恶意评分处理与审计 ──
    st_dave, b_dave = call('POST', f'/shops/{shop_a}/ratings', {'score': 1.0, 'review': '疑似恶意差评'}, dave_token)
    dave_rating_id = data_of(b_dave).get('id')
    st24, b24 = call('PATCH', f'/admin/ratings/{dave_rating_id}/hide', {'reason': '疑似恶意刷低分'}, admin_token)
    check(24, '管理员隐藏恶意评分（必须填写原因，写入 handled_by / hidden_reason）',
          ok(st24, b24) and data_of(b24).get('status') == 'hidden'
          and data_of(b24).get('hiddenReason') == '疑似恶意刷低分'
          and bool(data_of(b24).get('handledBy'))
          and bool(data_of(b24).get('handledAt')),
          f'{st24},{b24}')

    st25, b25 = call('DELETE', f'/admin/ratings/{dave_rating_id}', {'reason': '恶意评分删除'}, admin_token)
    summary_after_del_admin = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1])
    check(25, '管理员删除恶意评分（状态 deleted，不计入平均分）',
          ok(st25, b25) and data_of(b25).get('status') == 'deleted'
          and int(summary_after_del_admin.get('ratingCount') or 0) == 1,
          f'{st25},{summary_after_del_admin}')

    st26, b26 = call('PATCH', f'/admin/ratings/{dave_rating_id}/restore', {'reason': '误处理恢复'}, admin_token)
    summary_after_restore_admin = data_of(call('GET', f'/shops/{shop_a}/rating-summary')[1])
    check(26, '管理员恢复误处理评分（deleted → active，重新计入平均分）',
          ok(st26, b26) and data_of(b26).get('status') == 'active'
          and int(summary_after_restore_admin.get('ratingCount') or 0) == 2,
          f'{st26},{summary_after_restore_admin}')

    st27a, b27a = call('GET', f'/admin/ratings/{dave_rating_id}/audit', token=admin_token)
    st27b, b27b = call('GET', f'/admin/shops/{shop_a}/rating-audit', token=admin_token)
    st27c, b27c = call('GET', f'/admin/operation-logs?page=1&pageSize=50', token=admin_token)
    audit_payload = data_of(b27a)
    audit_rows = audit_payload if isinstance(audit_payload, list) else (audit_payload.get('list') or [])
    audit_actions = [item.get('action') for item in audit_rows]
    shop_audit = data_of(b27b).get('list') or []
    st_rep, b_rep = call('POST', '/reports', {
        'targetType': 'rating',
        'targetId': dave_rating_id,
        'reason': '疑似恶意刷低分',
    }, bob_token)
    st_rep_own, _ = call('POST', '/reports', {
        'targetType': 'rating',
        'targetId': dave_rating_id,
        'reason': '举报自己的评分',
    }, dave_token)
    st_rd, b_rd = call('GET', f'/admin/ratings/{dave_rating_id}', token=admin_token)
    rd_reports = data_of(b_rd).get('reports') or []
    st_rep_adm, b_rep_adm = call('GET', '/admin/reports?targetType=rating&pageSize=20', token=admin_token)
    rep_list = data_of(b_rep_adm).get('list') or []
    rep_row = next((r for r in rep_list if str(r.get('id')) == str(data_of(b_rep).get('id'))), None)
    check(27, '保存审计记录与举报记录（记录操作人 / 店铺 / 评分 / 操作类型 / 原因 / 时间，并可在操作日志与举报列表查看）',
          st27a == 200 and 'hide' in audit_actions and 'delete' in audit_actions and 'restore' in audit_actions
          and any(a.get('reason') == '恶意评分删除' and bool(a.get('operatorId')) and bool(a.get('createdAt')) for a in shop_audit)
          and ok(st27c, b27c) and int(data_of(b27c).get('total') or 0) >= 1
          and ok(st_rep, b_rep) and st_rep_own == 400
          and ok(st_rd, b_rd) and int(data_of(b_rd).get('pendingReports') or 0) >= 1
          and any(r.get('reason') == '疑似恶意刷低分' and r.get('status') == 'pending' for r in rd_reports)
          and ok(st_rep_adm, b_rep_adm) and rep_row is not None
          and rep_row.get('targetType') == 'rating'
          and rep_row.get('target', {}).get('shopId') == shop_a
          and float(rep_row.get('target', {}).get('score') or 0) == 1.0,
          f'{st27a},{st27b},{st27c},{audit_actions[:6]},{st_rep},{st_rep_own},{st_rd},{st_rep_adm},{rep_row}')

    # ── 28-37 自动榜单 ──
    # B 店：2 个有效评分（5.0 / 4.5，均分 4.75）满足 minRatingCount=2
    call('POST', f'/shops/{shop_b}/ratings', {'score': 5.0, 'review': '高分评价一'}, alice_token)
    call('POST', f'/shops/{shop_b}/ratings', {'score': 4.5, 'review': '高分评价二'}, bob_token)
    # C 店：仅 1 个评分（2.0），人数不足不进入高分榜
    call('POST', f'/shops/{shop_c}/ratings', {'score': 2.0, 'review': '低分评价'}, dave_token)
    # D 店：获得高平台测评，用于编辑推荐榜
    call('POST', f'/shops/{shop_d}/ratings', {'score': 2.0, 'review': '用户低分'}, erin_token)
    call('POST', f'/admin/shops/{shop_b}/admin-rating', {'score': 3.0, 'comment': '平台测评 B', 'reason': '编辑测评'}, admin_token)
    call('POST', f'/admin/shops/{shop_d}/admin-rating', {'score': 4.5, 'comment': '平台测评 D', 'reason': '编辑测评'}, admin_token)

    high_rule = {
        'categoryId': int(test_cat_id),
        'minRatingCount': 2,
        'limit': 10,
        'timeRangeDays': 30,
        'includeAdminRating': False,
    }
    st33, b33 = call('POST', '/admin/rankings', {
        'title': 'v09 高分榜_' + stamp,
        'description': '按学生有效评分自动生成',
        'type': 'high_score',
        'ruleConfig': high_rule,
        'reason': '创建高分榜',
    }, admin_token)
    high_id = data_of(b33).get('id')
    check(33, '管理员创建榜单（自动高分榜，草稿状态）',
          ok(st33, b33) and bool(high_id) and data_of(b33).get('status') == 'draft'
          and data_of(b33).get('type') == 'high_score',
          f'{st33},{b33}')

    st34, b34 = call('PATCH', f'/admin/rankings/{high_id}', {
        'ruleConfig': high_rule,
        'title': 'v09 高分榜_' + stamp,
        'reason': '设置榜单规则',
    }, admin_token)
    resp_cfg = data_of(b34).get('ruleConfig') or {}
    check(34, '管理员设置榜单规则（分类 / 最少评分人数 / 榜单数量 / 时间范围）',
          ok(st34, b34) and int(resp_cfg.get('minRatingCount') or 0) == 2
          and int(resp_cfg.get('limit') or 0) == 10
          and int(resp_cfg.get('categoryId') or 0) == int(test_cat_id)
          and int(resp_cfg.get('timeRangeDays') or 0) == 30,
          f'{st34},{resp_cfg}')

    st35, b35 = call('POST', f'/admin/rankings/{high_id}/publish', {'reason': '发布高分榜'}, admin_token)
    st35i, b35i = call('GET', f'/rankings/{high_id}/items')
    high_items = data_of(b35i).get('list') or []
    high_shop_ids = [int(i.get('shopId')) for i in high_items]
    b_item = next((i for i in high_items if int(i.get('shopId')) == shop_b), None)
    check(35, '管理员发布榜单（自动高分榜发布成功，公开接口可查看）',
          ok(st35, b35) and data_of(b35).get('status') == 'published'
          and ok(st35i, b35i) and bool(high_items),
          f'{st35},{st35i},{high_shop_ids}')

    check(28, '高分榜自动生成（按有效评分均分计算，B 店得分 4.75）',
          b_item is not None and float(b_item.get('score') or 0) == 4.75
          and int(b_item.get('rank') or 0) >= 1
          and int(b_item.get('ratingCount') or 0) == 2,
          f'{b_item}')

    check(29, '评分人数不足的店铺不进入高分榜（C 店仅 1 人评分被排除）',
          shop_c not in high_shop_ids and shop_d not in high_shop_ids,
          f'{high_shop_ids}')

    # 编辑推荐榜：使用平台测评（D 4.5 > B 3.0，与用户评分无关）
    st30c, b30c = call('POST', '/admin/rankings', {
        'title': 'v09 编辑推荐榜_' + stamp,
        'type': 'editor_pick',
        'ruleConfig': {'categoryId': int(test_cat_id), 'minRatingCount': 1, 'limit': 10},
        'reason': '创建编辑推荐榜',
    }, admin_token)
    editor_id = data_of(b30c).get('id')
    st30p, b30p = call('POST', f'/admin/rankings/{editor_id}/publish', {'reason': '发布编辑推荐榜'}, admin_token)
    st30i, b30i = call('GET', f'/rankings/{editor_id}/items')
    editor_items = data_of(b30i).get('list') or []
    check(30, '编辑推荐使用平台测评（D 店平台 4.5 排第一，不采用用户评分）',
          ok(st30c, b30c) and ok(st30p, b30p) and ok(st30i, b30i)
          and len(editor_items) >= 2 and int(editor_items[0].get('shopId')) == shop_d
          and int(editor_items[1].get('shopId')) == shop_b
          and float(editor_items[0].get('score') or 0) == 4.5,
          f'{st30c},{st30p},{[(i.get("shopId"), i.get("score")) for i in editor_items]}')

    # 高分榜计入平台测评：公开计算方式
    st31u, b31u = call('PATCH', f'/admin/rankings/{high_id}', {
        'ruleConfig': {**high_rule, 'includeAdminRating': True, 'userWeight': 0.7, 'adminWeight': 0.3},
        'reason': '平台测评计入综合分',
    }, admin_token)
    st31d, b31d = call('GET', f'/rankings/{high_id}')
    note = str(data_of(b31d).get('calculationNote') or data_of(b31d).get('calculationRule') or '')
    check(31, '平台测评计入时显示计算规则（高分榜综合分公开权重与计算方式）',
          ok(st31u, b31u) and ok(st31d, b31d)
          and '平台测评' in note and '30%' in note and '70%' in note
          and bool((data_of(b31d).get('ruleConfig') or {}).get('includeAdminRating')),
          f'{st31u},{st31d},{note}')

    # 店铺下架后从公开榜单移除
    psql(f"UPDATE shops SET status='offline' WHERE id={shop_b}")
    st32i, b32i = call('GET', f'/rankings/{high_id}/items')
    ids_after_offline = [int(i.get('shopId')) for i in (data_of(b32i).get('list') or [])]
    st32d, b32d = call('GET', f'/rankings/{high_id}')
    pub_payload = data_of(b32d)
    pub_item_ids = [int((i.get('shop') or {}).get('id') or i.get('shopId')) for i in (pub_payload.get('items') or [])]
    check(32, '店铺下架后从榜单移除（公开榜单只返回 published 店铺）',
          ok(st32i, b32i) and shop_b not in ids_after_offline and shop_b not in pub_item_ids,
          f'{ids_after_offline},{pub_item_ids}')
    psql(f"UPDATE shops SET status='published' WHERE id={shop_b}")

    st36, b36 = call('POST', f'/admin/rankings/{editor_id}/offline', {'reason': '下架测试'}, admin_token)
    st36d, _ = call('GET', f'/rankings/{editor_id}')
    st36l, b36l = call('GET', '/rankings?pageSize=50')
    pub_ids = [int(r.get('id')) for r in (data_of(b36l).get('list') or [])]
    check(36, '管理员下架榜单（公开详情 404，列表不再展示）',
          ok(st36, b36) and data_of(b36).get('status') == 'offline'
          and st36d == 404 and editor_id not in pub_ids,
          f'{st36},{st36d},{pub_ids}')

    st37a, _ = call('POST', '/admin/rankings', {
        'title': '越权指定第一_' + stamp,
        'type': 'high_score',
        'firstShopId': shop_b,
        'ranking': [shop_b, shop_c],
        'reason': '试图指定第一名',
    }, admin_token)
    st37b, _ = call('POST', '/admin/rankings', {
        'title': '手工指定第一_' + stamp,
        'type': 'manual',
        'reason': '试图创建手工榜',
    }, admin_token)
    st37c, _ = call('POST', f'/admin/rankings/{high_id}/items', {
        'shopId': shop_c,
        'sort': 1,
        'reason': '手动插队',
    }, admin_token)
    st37i, b37i = call('GET', f'/rankings/{high_id}/items')
    items37 = data_of(b37i).get('list') or []
    check(37, '管理员不能直接指定第一名（拒绝手动指定字段 / 手工榜 / 自动榜手动加条目）',
          st37a == 400 and st37b == 400 and st37c == 400
          and (len(items37) <= 1 or float(items37[0].get('score') or 0) >= float(items37[1].get('score') or 0)),
          f'{st37a},{st37b},{st37c},{[(i.get("shopId"), i.get("score")) for i in items37]}')

    # 人气榜与好评榜生成（补充自动榜单类型验证）
    call('POST', '/admin/rankings', {
        'title': 'v09 人气榜_' + stamp,
        'type': 'popular',
        'ruleConfig': {'categoryId': int(test_cat_id), 'limit': 10, 'minRatingCount': 0},
        'reason': '创建人气榜',
    }, admin_token)
    call('POST', '/admin/rankings', {
        'title': 'v09 好评榜_' + stamp,
        'type': 'recent_good',
        'ruleConfig': {'categoryId': int(test_cat_id), 'limit': 10, 'minRatingCount': 1, 'timeRangeDays': 30},
        'reason': '创建好评榜',
    }, admin_token)

    # ── 38-46 帖子管理 ──
    st_post, b_post = call('POST', '/posts', {
        'title': 'v09 置顶测试帖_' + stamp,
        'content': '用于验证置顶、取消置顶、过期与加精',
        'category': 'food',
    }, alice_token)
    post_id = data_of(b_post).get('id')
    exp1 = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=2)).isoformat()
    st38, b38 = call('POST', f'/admin/posts/{post_id}/pin', {'expiresAt': exp1, 'reason': '活动置顶'}, admin_token)
    st38d, b38d = call('GET', f'/posts/{post_id}')
    check(38, '帖子置顶（管理员置顶并设置有效期，返回 pinExpiresAt）',
          ok(st_post, b_post) and ok(st38, b38)
          and bool(data_of(b38).get('isPinned'))
          and bool(data_of(b38).get('pinExpiresAt'))
          and bool(data_of(b38d).get('isPinned')),
          f'{st_post},{st38},{data_of(b38)}')

    st39, b39 = call('DELETE', f'/admin/posts/{post_id}/pin?reason=' + urllib.parse.quote('取消置顶'), token=admin_token)
    st39d, b39d = call('GET', f'/posts/{post_id}')
    check(39, '取消置顶（管理员取消后公开详情 isPinned=false）',
          ok(st39, b39) and not data_of(b39).get('isPinned')
          and not data_of(b39d).get('isPinned'),
          f'{st39},{data_of(b39d)}')

    # 40 置顶帖子优先显示
    st40pin, _ = call('POST', f'/admin/posts/{post_id}/pin', {'reason': '优先展示测试'}, admin_token)
    st_norm, b_norm = call('POST', '/posts', {
        'title': 'v09 普通帖子_' + stamp,
        'content': '普通帖子不应排在置顶帖之前',
        'category': 'food',
    }, bob_token)
    normal_post_id = data_of(b_norm).get('id')
    st40, b40 = call('GET', '/posts?page=1&pageSize=30')
    list40 = data_of(b40).get('list') or []
    idx_pin = next((idx for idx, p in enumerate(list40) if int(p.get('id')) == int(post_id)), -1)
    idx_norm = next((idx for idx, p in enumerate(list40) if int(p.get('id')) == int(normal_post_id)), -1)
    check(40, '置顶帖子优先显示（置顶帖排在普通帖之前且带置顶标识）',
          st40pin == 200 and ok(st40, b40) and idx_pin >= 0 and idx_norm >= 0 and idx_pin < idx_norm
          and bool(list40[idx_pin].get('isPinned')),
          f'{idx_pin},{idx_norm}')

    # 41 置顶过期
    st40un, _ = call('DELETE', f'/admin/posts/{post_id}/pin', token=admin_token)
    exp_soon = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(seconds=2)).isoformat()
    st41p, b41p = call('POST', f'/admin/posts/{post_id}/pin', {'expiresAt': exp_soon, 'reason': '短时置顶'}, admin_token)
    time.sleep(3.2)
    st41d, b41d = call('GET', f'/posts/{post_id}')
    st41l, b41l = call('GET', '/posts?page=1&pageSize=30')
    list41 = data_of(b41l).get('list') or []
    expired_post = next((p for p in list41 if int(p.get('id')) == int(post_id)), {})
    check(41, '置顶过期（超过有效期后自动取消置顶，公开接口 isPinned=false）',
          ok(st41p, b41p) and ok(st41d, b41d) and not data_of(b41d).get('isPinned')
          and bool(expired_post) and not expired_post.get('isPinned'),
          f'{data_of(b41d).get("isPinned")},{expired_post.get("isPinned")}')

    # 42 隐藏帖子不能置顶
    st42h, b42h = call('PATCH', f'/admin/posts/{post_id}/hide?reason=' + urllib.parse.quote('违规隐藏'), token=admin_token)
    st42p, b42p = call('POST', f'/admin/posts/{post_id}/pin', {'reason': '隐藏后试图置顶'}, admin_token)
    check(42, '隐藏帖子不能置顶（隐藏后置顶接口返回 400）',
          ok(st42h, b42h) and st42p == 400,
          f'{st42h},{st42p},{b42p}')

    # 恢复后再做加精 / 隐藏 / 恢复 / 删除
    st42r, b42r = call('PATCH', f'/admin/posts/{post_id}/restore', token=admin_token)
    st43, b43 = call('POST', f'/admin/posts/{post_id}/feature', {'reason': '优质内容加精'}, admin_token)
    st43d, b43d = call('GET', f'/posts/{post_id}')
    check(43, '管理员加精帖子（公开详情 isFeatured=true）',
          ok(st42r, b42r) and ok(st43, b43) and bool(data_of(b43).get('isFeatured'))
          and bool(data_of(b43d).get('isFeatured')),
          f'{st43},{data_of(b43d)}')

    st44, b44 = call('PATCH', f'/admin/posts/{post_id}/hide?reason=' + urllib.parse.quote('隐藏测试'), token=admin_token)
    st44d, _ = call('GET', f'/posts/{post_id}')
    st44a, b44a = call('GET', '/admin/posts?keyword=' + urllib.parse.quote('v09 置顶测试帖_' + stamp), token=admin_token)
    hidden_row = next((p for p in (data_of(b44a).get('list') or []) if int(p.get('id')) == int(post_id)), None)
    check(44, '管理员隐藏帖子（公开详情 404，隐藏后清除置顶状态）',
          ok(st44, b44) and st44d == 404 and hidden_row is not None
          and hidden_row.get('status') == 'hidden' and not hidden_row.get('isPinned'),
          f'{st44},{st44d},{hidden_row}')

    st45, b45 = call('PATCH', f'/admin/posts/{post_id}/restore', token=admin_token)
    st45d, b45d = call('GET', f'/posts/{post_id}')
    check(45, '管理员恢复帖子（恢复 published 后公开详情可访问）',
          ok(st45, b45) and data_of(b45).get('status') == 'published'
          and ok(st45d, b45d) and data_of(b45d).get('title') == 'v09 置顶测试帖_' + stamp,
          f'{st45},{st45d}')

    st46, b46 = call('DELETE', f'/admin/posts/{post_id}', token=admin_token)
    st46d, _ = call('GET', f'/posts/{post_id}')
    st46a, b46a = call('GET', '/admin/posts?status=hidden&pageSize=50', token=admin_token)
    deleted_row = next((p for p in (data_of(b46a).get('list') or []) if int(p.get('id')) == int(post_id)), None)
    check(46, '管理员删除帖子（用户端不可见，管理端保留记录便于追溯）',
          ok(st46, b46) and st46d == 404 and deleted_row is not None
          and deleted_row.get('status') == 'hidden',
          f'{st46},{st46d},{deleted_row}')

    # ── 47-49 权限隔离 ──
    st47 = [
        call('GET', '/admin/ratings', token=alice_token)[0],
        call('GET', '/admin/rankings', token=alice_token)[0],
        call('GET', '/admin/operation-logs', token=alice_token)[0],
        call('GET', '/admin/dashboard', token=alice_token)[0],
    ]
    check(47, '普通用户不能访问管理接口（评分 / 榜单 / 日志 / 概览全部被拒绝）',
          all(s == 403 for s in st47), str(st47))

    st48 = [
        call('GET', '/admin/ratings')[0],
        call('GET', '/admin/rankings')[0],
        call('PATCH', '/admin/ratings/1/hide', {'reason': '未登录'})[0],
        call('POST', '/admin/rankings', {'title': '未登录', 'type': 'high_score'})[0],
    ]
    check(48, '未登录访问管理接口返回 401',
          all(s == 401 for s in st48), str(st48))

    st49, b49 = call('GET', '/admin/ratings', token=bob_token)
    check(49, '普通用户访问管理接口返回 403（统一响应 code=403）',
          st49 == 403 and isinstance(b49, dict) and b49.get('code') == 403,
          f'{st49},{b49}')

    # ── 50 检查现有数据 ──
    shop_ok = psql(f"SELECT count(*) FROM shops WHERE id={old_shop_id} AND name='{old_shop_name.replace(chr(39), chr(39)*2)}' AND status='published'") == '1'
    ranking_ok = psql(f"SELECT count(*) FROM rankings WHERE id={old_ranking_id} AND title='{old_ranking_title.replace(chr(39), chr(39)*2)}'") == '1'
    post_ok = psql(f"SELECT count(*) FROM posts WHERE id={old_post_id} AND title='{old_post_title.replace(chr(39), chr(39)*2)}'") == '1'
    comment_ok = psql(f"SELECT count(*) FROM post_comments WHERE id={old_comment_id} AND content='{old_comment_content.replace(chr(39), chr(39)*2)}'") == '1'
    review_ok = psql(f"SELECT count(*) FROM reviews WHERE id={old_review_id} AND content='{old_review_content.replace(chr(39), chr(39)*2)}'") == '1'
    db_counts = psql("SELECT (SELECT count(*) FROM shops)||','||(SELECT count(*) FROM rankings)||','||(SELECT count(*) FROM posts)||','||(SELECT count(*) FROM post_comments)||','||(SELECT count(*) FROM reviews)")
    check(50, '检查现有数据（既有店铺 / 榜单 / 帖子 / 评论 / 评价均保留且未被覆盖）',
          shop_ok and ranking_ok and post_ok and comment_ok and review_ok,
          f'{shop_ok},{ranking_ok},{post_ok},{comment_ok},{review_ok},{db_counts}')

    # ── 51 RLS ──
    rls_env = dict(os.environ, DB_HOST=DB_HOST, DB_PASSWORD=DB_PASSWORD)
    rls_run = subprocess.run(
        [sys.executable, 'scripts/rls-v0_9_0-test.py'],
        cwd=SERVER_ROOT, capture_output=True, text=True, env=rls_env,
    )
    check(51, '检查 RLS（v0.9 新表与策略 43 项测试通过）', rls_run.returncode == 0,
          (rls_run.stdout + rls_run.stderr)[-500:])

    # ── 56-58 构建 ──
    ok_server_build, out_server = run_cmd('npm run build', SERVER_ROOT)
    ok_admin_build, out_admin = run_cmd('npm run build', ROOT / 'admin')
    ok_app_h5, out_app_h5 = run_cmd('npm run build:h5', ROOT / 'app')
    ok_app_app, out_app_app = run_cmd('npm run build:app', ROOT / 'app')
    check(56, '执行后端构建', ok_server_build, out_server[-300:])
    check(57, '执行管理后台构建', ok_admin_build, out_admin[-300:])
    check(58, '执行 UniApp 构建（H5 + App）', ok_app_h5 and ok_app_app, (out_app_h5 + out_app_app)[-300:])

    # ── 52-55 红线扫描 ──
    hits = scan_forbidden()
    check(52, '检查 web-view（未使用 <web-view）', not hits['web-view'], str(hits['web-view'][:5]))
    check(53, '检查 127.0.0.1（源码 / 构建产物 0 命中）', not hits['127.0.0.1'], str(hits['127.0.0.1'][:5]))
    non_vendor_localhost = [
        item for item in hits['localhost']
        if not item.startswith('admin/dist/assets/index-')
    ]
    check(54, '检查 localhost（业务源码 / App 构建产物 0 命中；管理后台产物仅第三方依赖内置字符串）',
          not non_vendor_localhost, str(non_vendor_localhost[:5]))
    check(55, '检查 41485（源码 / 构建产物 0 命中）', not hits['41485'], str(hits['41485'][:5]))

    # ── 59-61 health / shops / rankings ──
    st59, b59 = call('GET', '/health', root=True)
    check(59, '检查 /health（200 且版本 0.9.0）',
          st59 == 200 and isinstance(b59, dict) and b59.get('status') == 'ok'
          and b59.get('version') == '0.9.0',
          f'{st59} {b59}')

    st60, b60 = call('GET', '/shops?pageSize=100')
    shops60 = data_of(b60).get('list') if ok(st60, b60) else []
    check(60, '检查 /api/shops（只返回 published 且分类 active，不含 pending / offline）',
          ok(st60, b60) and len(shops60) >= 2
          and all(s.get('status') == 'published' for s in shops60)
          and all(str(s.get('id')) not in (str(pending_shop), str(offline_shop)) for s in shops60)
          and all('isVerifiedMerchant' in s for s in shops60),
          f'{st60},{len(shops60)}')

    st61, b61 = call('GET', '/rankings?pageSize=50')
    rankings61 = data_of(b61).get('list') if ok(st61, b61) else []
    check(61, '检查 /api/rankings（只返回 published 榜单，自动榜单含类型与公开计算规则）',
          ok(st61, b61) and len(rankings61) >= 1
          and all(r.get('status') == 'published' for r in rankings61)
          and any(int(r.get('id')) == int(high_id) and r.get('type') == 'high_score'
                  and bool(r.get('calculationNote') or r.get('calculationRule')) for r in rankings61),
          f'{st61},{[(r.get("id"), r.get("type"), r.get("status")) for r in rankings61]}')

    print(f'\n验收结果：{passed} 项通过，{failed} 项失败')
    if failures:
        print('失败项：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
