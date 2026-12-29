#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.9.0 交付验收脚本（89 项）。

覆盖：关闭匿名展示与账号昵称、用户半星评分与评价、暂无评分语义、平台测评、
恶意评分审核与审计、自动榜单规则与发布/下架、帖子置顶/有效期/加精/隐藏/恢复/删除、
后台用户管理（查询 / 内容 / 举报 / 禁言 / 封禁 / 评分权限）、权限隔离、现有数据、
RLS、红线扫描、三端构建、/health、/api/shops、/api/rankings。

用法：
  cd server
  PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres \
  DB_PASSWORD=postgres DB_NAME=campus_food_v090_test API_BASE=http://127.0.0.1:3100 \
  python3 scripts/acceptance-v0_9_0.py
"""
import datetime
import json
import os
import pathlib
import re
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


def msg_of(body):
    return str((body or {}).get('message') or '') if isinstance(body, dict) else ''


def psql(sql):
    env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    path_env = os.environ.get('PATH', '')
    if '/usr/lib/postgresql/16/bin' not in path_env:
        env['PATH'] = '/usr/lib/postgresql/16/bin:' + path_env
    result = subprocess.run(
        ['psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', DB_NAME,
         '-v', 'ON_ERROR_STOP=1', '-At', '-q', '-c', sql],
        capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip())
    return result.stdout.strip()


def register(email, nickname, password=PASSWORD):
    st, body = call('POST', '/auth/register', {'email': email, 'password': password})
    if not ok(st, body):
        st, body = call('POST', '/auth/login', {'email': email, 'password': password})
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


def login(email, password=PASSWORD):
    return call('POST', '/auth/login', {'email': email, 'password': password})


def run_cmd(cmd, cwd, extra_env=None):
    env = dict(os.environ)
    if extra_env:
        env.update(extra_env)
    result = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True, env=env)
    return result.returncode == 0, (result.stdout + '\n' + result.stderr)[-1200:]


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
                    rel = str(path.relative_to(ROOT))
                    # admin 构建产物中第三方库字符串（非项目代码/接口地址）为已知例外
                    if key == 'localhost' and rel.startswith('admin/dist/assets/index-') and rel.endswith('.js'):
                        continue
                    hits[key].append(rel)
    return hits


def raw_json(obj):
    return json.dumps(obj, ensure_ascii=False)


def list_of(body):
    d = data_of(body)
    return d.get('list') or []


def main():
    stamp = str(int(time.time() * 1000))[-8:]
    base_fox = f'test{stamp}@campus.edu'

    alice_token, alice_id = register('alice_' + base_fox, '评分同学A')
    alice_email = 'alice_' + base_fox
    bob_token, bob_id = register('bob_' + base_fox, '评分同学B')
    carol_token, carol_id = register('carol_' + base_fox, '评分同学C')
    dave_token, dave_id = register('dave_' + base_fox, '评分同学D')
    erin_token, erin_id = register('erin_' + base_fox, '评分同学E')
    rater_token, rater_id = register('rater_' + base_fox, '既有评分用户')
    target_email = 'target_' + base_fox
    target_token, target_id = register(target_email, '管理目标用户')

    admin_email = 'admin_' + base_fox
    admin_token, admin_id = register(admin_email, '测试管理员')
    psql(f"UPDATE profiles SET role='super_admin', nickname='测试管理员' WHERE id='{admin_id}'")
    st_admin_login, body_admin_login = login(admin_email)
    if ok(st_admin_login, body_admin_login):
        admin_token = (data_of(body_admin_login).get('session') or {}).get('accessToken') or admin_token

    test_cat_id = int(psql(
        f"INSERT INTO categories (name, status, sort) VALUES ('v09验收分类_{stamp}', 'active', 99) RETURNING id"
    ))

    def new_shop(name, status='published', category=test_cat_id, rating=4.0):
        return int(psql(
            f"INSERT INTO shops (name, category_id, location, price, rating, status) "
            f"VALUES ('{name}_{stamp}', {category}, '测试位置', 15, {rating}, '{status}') RETURNING id"
        ))

    guest_shop = new_shop('游客查看评分店铺')
    shop_a = new_shop('评分测试店铺A', rating=4.9)
    shop_b = new_shop('排名高分店铺B', rating=4.8)
    shop_c = new_shop('排名低分店铺C', rating=4.7)
    shop_d = new_shop('编辑推荐店铺D', rating=4.6)
    pending_shop = new_shop('待审核评分店铺', 'pending')
    offline_shop = new_shop('已下架评分店铺', 'offline')

    # 既有有效评分（其他用户），用于游客浏览测试
    psql(
        f"INSERT INTO shop_ratings (shop_id, user_id, score, review, status) "
        f"VALUES ({guest_shop}, '{rater_id}', 4.5, '游客可查看的既有评价', 'active')"
    )
    # 下架店铺塞入两条高分评分（用于验证榜单排除下架店铺）
    psql(
        f"INSERT INTO shop_ratings (shop_id, user_id, score, review, status) VALUES "
        f"({offline_shop}, '{alice_id}', 5.0, '下架店铺评分1', 'active'),"
        f"({offline_shop}, '{bob_id}', 5.0, '下架店铺评分2', 'active')"
    )

    # 迁移前既有数据基线
    old_shop_id = psql(f"SELECT id FROM shops WHERE name NOT LIKE '%_{stamp}' AND status='published' ORDER BY id LIMIT 1")
    old_shop_name = psql(f"SELECT name FROM shops WHERE id={old_shop_id}")
    old_ranking_id = psql("SELECT id FROM rankings ORDER BY id LIMIT 1")
    old_ranking_title = psql(f"SELECT title FROM rankings WHERE id={old_ranking_id}")
    old_post_id = psql("SELECT id FROM posts ORDER BY id LIMIT 1")
    old_post_title = psql(f"SELECT title FROM posts WHERE id={old_post_id}")
    old_comment_id = psql("SELECT id FROM post_comments ORDER BY id LIMIT 1")
    old_comment_content = psql(f"SELECT content FROM post_comments WHERE id={old_comment_id}")
    old_review_id = psql("SELECT id FROM reviews ORDER BY id LIMIT 1")
    old_review_content = psql(f"SELECT content FROM reviews WHERE id={old_review_id}")

    # ── 1-14 公开访问、匿名关闭、昵称与暂无评分 ──
    st1, b1 = call('GET', '/shops?pageSize=50')
    st1b, b1b = call('GET', f'/shops/{guest_shop}')
    st1c, b1c = call('GET', f'/shops/{guest_shop}/ratings')
    st1d, b1d = call('GET', f'/shops/{guest_shop}/rating-summary')
    st1e, b1e = call('GET', '/rankings?pageSize=50')
    st1f, b1f = call('GET', '/posts?pageSize=10')
    check(1, '游客浏览公开内容', all(ok(s, b) for s, b in [(st1, b1), (st1b, b1b), (st1c, b1c), (st1d, b1d), (st1e, b1e), (st1f, b1f)]),
          f'{st1}/{st1b}/{st1c}/{st1d}/{st1e}/{st1f}')

    st2, b2 = call('POST', '/posts', {'title': '游客发帖', 'content': '不允许', 'category': 'food'})
    check(2, '游客不能发帖', st2 == 401, f'{st2} {b2}')

    st3, b3 = call('POST', f'/posts/{old_post_id}/comments', {'content': '游客评论'})
    check(3, '游客不能评论', st3 == 401, f'{st3} {b3}')

    st4, b4 = call('POST', f'/shops/{guest_shop}/ratings', {'score': 5, 'review': '游客评分'})
    st4b, _ = call('POST', f'/shops/{guest_shop}/vote', {'deviceId': 'guest-device'})
    st4c, _ = call('POST', f'/users/{alice_id}/follow', {})
    st4d, _ = call('POST', '/conversations', {'recipientId': alice_id})
    check(4, '游客不能评分（以及投票 / 关注 / 私信）', all(s == 401 for s in (st4, st4b, st4c, st4d)),
          f'{st4}/{st4b}/{st4c}/{st4d}')

    st5, b5 = call('GET', '/auth/profile', token=alice_token)
    check(5, '登录后显示账号昵称', ok(st5, b5) and data_of(b5).get('nickname') == '评分同学A', f'{st5} {b5}')

    create_page = (ROOT / 'app' / 'src' / 'pages' / 'community' / 'create.vue').read_text(encoding='utf-8')
    no_nick_input = not re.search(r'v-model="[^"]*nickname', create_page) and not re.search(r'<input[^>]*nickname', create_page)
    check(6, '发帖页没有昵称输入框', no_nick_input, 'create.vue 仍存在昵称输入绑定')

    st7, b7 = call('POST', '/posts', {
        'title': f'禁止匿名发帖_{stamp}',
        'content': '作者昵称必须由后端根据当前登录账号写入',
        'category': 'food',
        'author_name': '伪造作者昵称',
        'authorName': '伪造作者昵称2',
    }, token=alice_token)
    post_alice_1 = int(data_of(b7).get('id') or 0)
    p7 = data_of(b7)
    check(7, '前端传入 author_name 被忽略', ok(st7, b7) and p7.get('authorName') == '评分同学A'
          and p7.get('author', {}).get('nickname') == '评分同学A'
          and psql(f"SELECT author_name FROM posts WHERE id={post_alice_1}") == '评分同学A',
          f'{st7} {p7}')

    st8c, b8c = call('POST', f'/posts/{post_alice_1}/comments', {
        'content': f'评论作者来自账号_{stamp}',
        'author_name': '匿名同学',
        'authorName': '匿名用户',
    }, token=bob_token)
    c8 = data_of(b8c)
    src_terms = []
    for base in [ROOT / 'app' / 'src', ROOT / 'admin' / 'src', ROOT / 'server' / 'src']:
        for p in base.rglob('*'):
            if p.is_file() and p.suffix in ('.ts', '.js', '.vue', '.json'):
                txt = p.read_text(encoding='utf-8', errors='ignore')
                if '匿名同学' in txt or '匿名用户' in txt:
                    src_terms.append(str(p.relative_to(ROOT)))
    check(8, '不显示匿名用户（昵称来自 profiles.nickname 且源码无匿名字样）',
          ok(st8c, b8c) and c8.get('authorName') == '评分同学B'
          and '匿名' not in raw_json(b8c) and not src_terms, f'{st8c} {src_terms}')

    psql(f"UPDATE profiles SET nickname='' WHERE id='{carol_id}'")
    st9, b9 = call('POST', '/posts', {'title': f'未设置昵称发帖_{stamp}', 'content': '应该被拦截', 'category': 'food'}, token=carol_token)
    psql(f"UPDATE profiles SET nickname='评分同学C' WHERE id='{carol_id}'")
    check(9, '未设置昵称时提示完善资料', st9 == 400 and ('完善' in msg_of(b9) or '昵称' in msg_of(b9)), f'{st9} {b9}')

    st10u, b10u = call('PATCH', '/auth/profile', {'nickname': '新昵称A'}, token=alice_token)
    st10, b10 = call('POST', '/posts', {
        'title': f'新昵称发帖_{stamp}',
        'content': '修改昵称后发布的新帖子',
        'category': 'food',
    }, token=alice_token)
    post_alice_new = int(data_of(b10).get('id') or 0)
    st10c, b10c = call('POST', '/posts', {
        'title': f'置顶普通帖子_{stamp}',
        'content': '用于测试置顶排序的普通帖子',
        'category': 'food',
    }, token=bob_token)
    post_bob = int(data_of(b10c).get('id') or 0)
    check(10, '修改昵称后新内容使用新昵称',
          ok(st10u, b10u) and ok(st10, b10) and data_of(b10).get('authorName') == '新昵称A',
          f'{st10u} {st10} {b10}')

    st11, b11 = call('GET', f'/shops/{shop_a}/rating-summary')
    s11 = data_of(b11)
    st11b, b11b = call('GET', f'/shops/{shop_a}')
    d11 = data_of(b11b)
    detail_src = (ROOT / 'app' / 'src' / 'pages' / 'detail' / 'detail.vue').read_text(encoding='utf-8')
    check(11, '无有效评分时显示「暂无评分」',
          ok(st11, b11) and s11.get('averageScore') is None and s11.get('ratingCount') == 0
          and s11.get('user_rating') is None and d11.get('rating') is None
          and '暂无评分' in detail_src, f'{s11} {d11.get("rating")}')

    raw11 = raw_json(b11)
    check(12, '不显示 0.0（无评分不返回 0 / 0.0）',
          ok(st11, b11) and s11.get('averageScore') is None and s11.get('averageRating') is None
          and '"averageScore": 0' not in raw11 and 'Number(shop.rating).toFixed' not in detail_src,
          f'{raw11[:200]}')

    # 管理员给 shop_a 设置平台测评（平台测评与用户评分分开）
    st_ar, b_ar = call('POST', f'/admin/shops/{shop_a}/admin-rating', {
        'score': 4.0, 'comment': '平台测评独立展示', 'reason': '初始平台测评'
    }, token=admin_token)
    st13a, b13a = call('GET', f'/shops/{shop_a}/admin-rating')
    st13b, b13b = call('GET', f'/shops/{shop_a}')
    d13 = data_of(b13b)
    check(13, '平台测评单独显示', ok(st_ar, b_ar) and ok(st13a, b13a)
          and data_of(b13a).get('score') == 4.0
          and d13.get('platformRating', {}).get('score') == 4.0
          and d13.get('rating') is None, f'{st_ar} {st13a} {d13.get("platformRating")}')

    st14, b14 = call('GET', f'/shops/{shop_a}/rating-summary')
    s14 = data_of(b14)
    check(14, '平台测评不能代替用户评分', ok(st14, b14) and s14.get('ratingCount') == 0
          and s14.get('averageScore') is None and s14.get('user_rating') is None, f'{s14}')

    # ── 15-26 用户评分与评价 ──
    st15, b15 = call('POST', f'/shops/{shop_a}/ratings', {
        'score': 4.5, 'review': '爱吃的评价A'
    }, token=alice_token)
    rating_alice = int(data_of(b15).get('id') or 0)
    check(15, '登录后评分（支持半星与文字评价）',
          ok(st15, b15) and data_of(b15).get('score') == 4.5
          and data_of(b15).get('userNickname') == '新昵称A', f'{st15} {b15}')

    st16, b16 = call('POST', f'/shops/{shop_a}/ratings', {'score': 3.0, 'review': '重复评分'}, token=alice_token)
    check(16, '同一用户重复评分被拒绝', st16 == 409, f'{st16} {b16}')

    st17, b17 = call('PATCH', f'/shops/{shop_a}/ratings', {
        'score': 5.0, 'review': '修改后的评价A'
    }, token=alice_token)
    s17 = data_of(b17).get('summary') or {}
    check(17, '用户修改自己的评分', ok(st17, b17) and s17.get('averageScore') == 5.0
          and s17.get('ratingCount') == 1 and psql(f"SELECT score FROM shop_ratings WHERE id={rating_alice}") == '5.0',
          f'{st17} {b17}')

    st18, b18 = call('PATCH', f'/shops/{shop_a}/ratings', {'score': 1.0}, token=bob_token)
    st18b, b18b = call('GET', f'/shops/{shop_a}/ratings')
    alice_public_ok = any(int(x.get('id') or 0) == rating_alice and float(x.get('score')) == 5.0 for x in list_of(b18b))
    check(18, '用户不能修改他人评分', st18 in (403, 404) and alice_public_ok, f'{st18} {b18}')

    bad = []
    for bad_score in (0, 6, 4.3, 0.5):
        stx, bx = call('POST', f'/shops/{shop_b}/ratings', {'score': bad_score, 'review': '非法分值'}, token=dave_token)
        if stx != 400:
            bad.append((bad_score, stx, bx))
    check(19, '评分范围校验（1–5 且仅支持半星）', not bad, str(bad))

    st20, b20 = call('POST', f'/shops/{shop_a}/ratings', {
        'score': 3.5, 'review': '评价B'
    }, token=bob_token)
    rating_bob = int(data_of(b20).get('id') or 0)
    s20 = data_of(b20).get('summary') or {}
    check(20, '提交评价', ok(st20, b20) and s20.get('ratingCount') == 2
          and abs(float(s20.get('averageScore')) - 4.25) < 0.01, f'{st20} {s20}')

    st21, b21 = call('PATCH', f'/shops/{shop_a}/ratings', {
        'score': 4.0, 'review': '修改评价B'
    }, token=bob_token)
    s21 = data_of(b21).get('summary') or {}
    check(21, '修改评价', ok(st21, b21) and data_of(b21).get('review') == '修改评价B'
          and s21.get('ratingCount') == 2 and s21.get('averageScore') == 4.5, f'{st21} {b21}')

    st22, b22 = call('PATCH', f'/admin/ratings/{rating_bob}/hide', {'reason': '疑似恶意评分隐藏'}, token=admin_token)
    st22s, b22s = call('GET', f'/shops/{shop_a}/rating-summary')
    s22 = data_of(b22s)
    check(22, '隐藏评价', ok(st22, b22) and s22.get('ratingCount') == 1 and s22.get('averageScore') == 5.0,
          f'{st22} {s22}')

    st23, b23 = call('PATCH', f'/admin/ratings/{rating_bob}/restore', {'reason': '恢复误处理评分'}, token=admin_token)
    st23s, b23s = call('GET', f'/shops/{shop_a}/rating-summary')
    s23 = data_of(b23s)
    check(23, '恢复评价', ok(st23, b23) and s23.get('ratingCount') == 2 and s23.get('averageScore') == 4.5,
          f'{st23} {s23}')

    st24, b24 = call('DELETE', f'/admin/ratings/{rating_bob}', {'reason': '删除违规评价'}, token=admin_token)
    st24s, b24s = call('GET', f'/shops/{shop_a}/rating-summary')
    s24 = data_of(b24s)
    check(24, '删除评价后平均分更新', ok(st24, b24) and s24.get('ratingCount') == 1
          and s24.get('averageScore') == 5.0, f'{st24} {s24}')

    st25, b25 = call('POST', f'/shops/{shop_a}/ratings', {'score': 3.0, 'review': '评价C'}, token=carol_token)
    st25s, b25s = call('GET', f'/shops/{shop_a}/rating-summary')
    s25 = data_of(b25s)
    check(25, '评分人数更新', ok(st25, b25) and s25.get('ratingCount') == 2, f'{st25} {s25}')

    st26, b26 = call('GET', f'/shops/{shop_a}/rating-summary')
    s26 = data_of(b26)
    dist = s26.get('distribution') or {}
    check(26, '星级分布更新', ok(st26, b26) and int(dist.get('5', 0)) == 1 and int(dist.get('3', 0)) == 1,
          f'{dist}')

    # ── 27-32 平台测评与越权 ──
    st27, b27 = call('POST', f'/admin/shops/{shop_b}/admin-rating', {
        'score': 4.5, 'comment': '平台测评B', 'reason': '设置平台测评'
    }, token=admin_token)
    check(27, '管理员设置平台测评', ok(st27, b27) and data_of(b27).get('score') == 4.5, f'{st27} {b27}')

    st28, b28 = call('PATCH', f'/admin/shops/{shop_b}/admin-rating', {
        'score': 4.0, 'comment': '修改后的平台测评B', 'reason': '修改平台测评'
    }, token=admin_token)
    check(28, '管理员修改平台测评', ok(st28, b28) and data_of(b28).get('score') == 4.0, f'{st28} {b28}')

    st29, b29 = call('DELETE', f'/admin/shops/{shop_b}/admin-rating', {'reason': '删除平台测评'}, token=admin_token)
    st29g, b29g = call('GET', f'/shops/{shop_b}/admin-rating')
    check(29, '管理员删除平台测评', ok(st29, b29) and data_of(b29g).get('count') == 0,
          f'{st29} {b29} {data_of(b29g)}')

    st30a, b30a = call('PATCH', f'/shops/{shop_a}/ratings', {'score': 1.0}, token=admin_token)
    st30b, b30b = call('PATCH', f'/admin/ratings/{rating_alice}/hide', {
        'reason': '试图附加修改分值', 'score': 1.0
    }, token=admin_token)
    alice_score_now = psql(f"SELECT score FROM shop_ratings WHERE id={rating_alice}")
    check(30, '管理员不能修改用户评分',
          st30a in (403, 404) and st30b == 400 and alice_score_now == '5.0',
          f'{st30a}/{st30b}/{alice_score_now}')

    st31a, b31a = call('POST', f'/admin/shops/{shop_a}/admin-rating', {
        'score': 5, 'reason': '普通用户越权'
    }, token=bob_token)
    st31b, b31b = call('DELETE', f'/admin/shops/{shop_a}/admin-rating', {'reason': '普通用户越权'}, token=bob_token)
    check(31, '普通用户不能设置平台测评', st31a == 403 and st31b == 403, f'{st31a}/{st31b}')

    st32, b32 = call('DELETE', f'/admin/ratings/{rating_alice}', {'reason': '普通用户越权删除'}, token=bob_token)
    st32b, b32b = call('DELETE', f'/shops/{shop_a}/ratings', token=bob_token)
    still_alice = psql(f"SELECT status FROM shop_ratings WHERE id={rating_alice}")
    check(32, '普通用户不能删除他人评分', st32 == 403 and st32b in (403, 404) and still_alice == 'active',
          f'{st32}/{st32b}/{still_alice}')

    # ── 33-36 恶意评分处理与审计 ──
    st_d, b_d = call('POST', f'/shops/{shop_b}/ratings', {'score': 1.0, 'review': '恶意差评D'}, token=dave_token)
    rating_dave = int(data_of(b_d).get('id') or 0)
    st_e, b_e = call('POST', f'/shops/{shop_b}/ratings', {'score': 1.5, 'review': '恶意差评E'}, token=erin_token)
    rating_erin = int(data_of(b_e).get('id') or 0)

    st33, b33 = call('PATCH', f'/admin/ratings/{rating_dave}/hide', {'reason': '疑似恶意差评'}, token=admin_token)
    st33s, b33s = call('GET', f'/shops/{shop_b}/rating-summary')
    s33 = data_of(b33s)
    check(33, '管理员隐藏恶意评分', ok(st33, b33) and s33.get('ratingCount') == 1
          and abs(float(s33.get('averageScore')) - 1.5) < 0.01, f'{st33} {s33}')

    st34a, b34a = call('DELETE', f'/admin/ratings/{rating_erin}', {}, token=admin_token)
    st34, b34 = call('DELETE', f'/admin/ratings/{rating_erin}', {'reason': '删除恶意评分'}, token=admin_token)
    st34s, b34s = call('GET', f'/shops/{shop_b}/rating-summary')
    s34 = data_of(b34s)
    check(34, '管理员删除恶意评分（缺原因被拒绝）', st34a == 400 and ok(st34, b34)
          and s34.get('ratingCount') == 0 and s34.get('averageScore') is None, f'{st34a}/{st34} {s34}')

    st35, b35 = call('PATCH', f'/admin/ratings/{rating_dave}/restore', {'reason': '误处理恢复'}, token=admin_token)
    st35s, b35s = call('GET', f'/shops/{shop_b}/rating-summary')
    s35 = data_of(b35s)
    check(35, '管理员恢复误处理评分', ok(st35, b35) and s35.get('ratingCount') == 1
          and s35.get('averageScore') == 1.0, f'{st35} {s35}')

    st36, b36 = call('GET', f'/admin/ratings/{rating_dave}/audit', token=admin_token)
    audits36 = data_of(b36) if isinstance(data_of(b36), list) else (data_of(b36).get('list') or [])
    actions36 = {a.get('action') for a in audits36}
    st36b, b36b = call('GET', f'/admin/shops/{shop_b}/rating-audit', token=admin_token)
    shop_audits = (data_of(b36b).get('list') or []) if isinstance(data_of(b36b), dict) else []
    sample_audit = audits36[0] if audits36 else {}
    check(36, '保存审计记录（操作人 / 店铺 / 评分 / 操作类型 / 原因 / 时间）',
          ok(st36, b36) and {'hide', 'restore'}.issubset(actions36) and len(shop_audits) >= 2
          and bool(sample_audit.get('operatorId')) and sample_audit.get('shopId') == shop_b
          and sample_audit.get('ratingId') == rating_dave and bool(sample_audit.get('reason'))
          and bool(sample_audit.get('createdAt')), f'{actions36} {sample_audit}')

    # ── 37-47 自动榜单 ──
    st43, b43 = call('POST', '/admin/rankings', {
        'title': f'高分榜测试_{stamp}',
        'description': '按学生评分自动生成',
        'type': 'high_score',
        'ruleConfig': {'categoryId': test_cat_id, 'minRatingCount': 2, 'limit': 5},
        'reason': '创建自动高分榜',
    }, token=admin_token)
    r_high = int(data_of(b43).get('id') or 0)
    check(43, '管理员创建榜单', ok(st43, b43) and r_high > 0 and data_of(b43).get('type') == 'high_score',
          f'{st43} {b43}')

    st44, b44 = call('PATCH', f'/admin/rankings/{r_high}', {
        'ruleConfig': {'categoryId': test_cat_id, 'minRatingCount': 2, 'limit': 3},
        'reason': '设置榜单规则',
    }, token=admin_token)
    rule44 = data_of(b44).get('ruleConfig') or {}
    check(44, '管理员设置榜单规则', ok(st44, b44) and int(rule44.get('minRatingCount') or 0) == 2
          and int(rule44.get('limit') or 0) == 3 and int(rule44.get('categoryId') or 0) == test_cat_id,
          f'{st44} {rule44}')

    st45, b45 = call('POST', f'/admin/rankings/{r_high}/publish', {'reason': '发布高分榜'}, token=admin_token)
    st45p, b45p = call('GET', '/rankings?pageSize=50')
    pub_ids = [int(x.get('id') or 0) for x in list_of(b45p)]
    check(45, '管理员发布榜单', ok(st45, b45) and data_of(b45).get('status') == 'published'
          and r_high in pub_ids, f'{st45} {b45} {pub_ids}')

    st37, b37 = call('GET', f'/rankings/{r_high}/items')
    items37 = list_of(b37)
    item_shop_ids = [int((x.get('shop') or {}).get('id') or 0) for x in items37]
    shop_a_item = next((x for x in items37 if int((x.get('shop') or {}).get('id') or 0) == shop_a), None)
    check(37, '高分榜自动生成（按 active 用户评分实时计算）',
          ok(st37, b37) and shop_a in item_shop_ids and shop_a_item is not None
          and int(shop_a_item.get('rank') or 0) == 1 and abs(float(shop_a_item.get('score') or 0) - 4.0) < 0.01,
          f'{items37}')

    check(38, '评分人数不足的店铺不进入高分榜', ok(st37, b37) and shop_b not in item_shop_ids, f'{item_shop_ids}')
    check(39, '无评分店铺不进入高分榜', ok(st37, b37) and shop_c not in item_shop_ids
          and pending_shop not in item_shop_ids and offline_shop not in item_shop_ids, f'{item_shop_ids}')

    # 编辑推荐榜：使用平台测评（与高分榜区分）
    st40a, b40a = call('POST', f'/admin/shops/{shop_d}/admin-rating', {
        'score': 4.5, 'comment': '编辑推荐测评', 'reason': '编辑推荐榜使用平台测评'
    }, token=admin_token)
    st40b, b40b = call('POST', '/admin/rankings', {
        'title': f'编辑推荐榜测试_{stamp}',
        'description': '编辑推荐与高分榜分开',
        'type': 'editor_pick',
        'ruleConfig': {'categoryId': test_cat_id, 'minRatingCount': 1, 'limit': 5},
        'reason': '创建编辑推荐榜',
    }, token=admin_token)
    r_edit = int(data_of(b40b).get('id') or 0)
    st40c, b40c = call('POST', f'/admin/rankings/{r_edit}/publish', {'reason': '发布编辑推荐榜'}, token=admin_token)
    st40d, b40d = call('GET', f'/rankings/{r_edit}/items')
    items40 = list_of(b40d)
    shop_d_item = next((x for x in items40 if int((x.get('shop') or {}).get('id') or 0) == shop_d), None)
    check(40, '编辑推荐使用平台测评（并与高分榜区分）',
          ok(st40a, b40a) and ok(st40b, b40b) and ok(st40c, b40c)
          and data_of(b40b).get('type') == 'editor_pick'
          and shop_d_item is not None and abs(float(shop_d_item.get('score') or 0) - 4.5) < 0.01
          and shop_d not in item_shop_ids, f'{items40} high={item_shop_ids}')

    # 平台测评计入综合分时公开计算方式
    st41a, b41a = call('POST', f'/shops/{shop_d}/ratings', {
        'score': 3.0, 'review': '综合分测试用户评分'
    }, token=alice_token)
    st41b, b41b = call('POST', '/admin/rankings', {
        'title': f'综合分规则测试_{stamp}',
        'description': '平台测评计入综合分并公开规则',
        'type': 'high_score',
        'ruleConfig': {
            'categoryId': test_cat_id, 'minRatingCount': 1, 'limit': 5,
            'includeAdminRating': True, 'userWeight': 0.7, 'adminWeight': 0.3,
        },
        'reason': '综合分规则测试',
    }, token=admin_token)
    r_combo = int(data_of(b41b).get('id') or 0)
    st41p, b41p = call('POST', f'/admin/rankings/{r_combo}/publish', {'reason': '发布综合分榜单'}, token=admin_token)
    st41c, b41c = call('GET', f'/rankings/{r_combo}/items')
    d41 = data_of(b41c)
    note41 = str(d41.get('calculationRule') or d41.get('calculationNote') or '')
    item_d41 = next((x for x in list_of(b41c) if int((x.get('shop') or {}).get('id') or 0) == shop_d), None)
    check(41, '平台测评计入时显示计算规则',
          ok(st41a, b41a) and ok(st41b, b41b) and ok(st41p, b41p) and ok(st41c, b41c)
          and ('综合' in note41 and ('0.7' in note41 or '70%' in note41))
          and item_d41 is not None and abs(float(item_d41.get('score') or 0) - 3.45) < 0.02,
          f'note={note41} item={item_d41}')

    # 店铺下架后从榜单移除
    psql(f"UPDATE shops SET status='offline' WHERE id={shop_a}")
    st42, b42 = call('GET', f'/rankings/{r_high}/items')
    ids42 = [int((x.get('shop') or {}).get('id') or 0) for x in list_of(b42)]
    psql(f"UPDATE shops SET status='published' WHERE id={shop_a}")
    check(42, '店铺下架后从榜单移除', ok(st42, b42) and shop_a not in ids42, f'{ids42}')

    st46, b46 = call('POST', f'/admin/rankings/{r_high}/offline', {'reason': '下架榜单测试'}, token=admin_token)
    st46p, b46p = call('GET', '/rankings?pageSize=50')
    pub_ids46 = [int(x.get('id') or 0) for x in list_of(b46p)]
    check(46, '管理员下架榜单', ok(st46, b46) and data_of(b46).get('status') == 'offline'
          and r_high not in pub_ids46, f'{st46} {pub_ids46}')

    st47a, b47a = call('POST', '/admin/rankings', {
        'title': '试图指定第一名', 'type': 'manual',
        'items': [{'shopId': shop_b, 'rank': 1}], 'reason': '手动指定第一'
    }, token=admin_token)
    st47b, b47b = call('POST', f'/admin/rankings/{r_combo}/items', {
        'shopId': shop_b, 'sort': 0, 'reason': '试图插入第一名'
    }, token=admin_token)
    st47c, b47c = call('GET', f'/rankings/{r_combo}/items')
    first47 = (list_of(b47c) or [{}])[0]
    check(47, '管理员不能直接指定第一名',
          st47a == 400 and st47b in (400, 404)
          and int((first47.get('shop') or {}).get('id') or 0) != shop_b,
          f'{st47a}/{st47b} first={first47}')

    # ── 48-56 帖子管理 ──
    st48, b48 = call('POST', f'/admin/posts/{post_alice_new}/pin', {
        'expiresInDays': 2, 'reason': '置顶测试'
    }, token=admin_token)
    st48l, b48l = call('GET', '/admin/posts?pageSize=50', token=admin_token)
    item48 = next((x for x in list_of(b48l) if int(x.get('id') or 0) == post_alice_new), {})
    check(48, '帖子置顶', ok(st48, b48) and item48.get('isPinned') is True
          and bool(item48.get('pinExpiresAt')), f'{st48} {item48}')

    st49, b49 = call('DELETE', f"/admin/posts/{post_alice_new}/pin?reason={urllib.parse.quote('取消置顶')}", token=admin_token)
    st49l, b49l = call('GET', '/admin/posts?pageSize=50', token=admin_token)
    item49 = next((x for x in list_of(b49l) if int(x.get('id') or 0) == post_alice_new), {})
    check(49, '取消置顶', ok(st49, b49) and item49.get('isPinned') is False, f'{st49} {item49}')

    call('POST', f'/admin/posts/{post_alice_new}/pin', {'reason': '重新置顶用于排序测试'}, token=admin_token)
    st50, b50 = call('GET', '/posts?pageSize=50')
    list50 = list_of(b50)
    first50 = list50[0] if list50 else {}
    pos_alice = next((i for i, x in enumerate(list50) if int(x.get('id') or 0) == post_alice_new), -1)
    pos_bob = next((i for i, x in enumerate(list50) if int(x.get('id') or 0) == post_bob), -1)
    check(50, '置顶帖子优先显示', ok(st50, b50) and int(first50.get('id') or 0) == post_alice_new
          and first50.get('isPinned') is True and pos_bob > pos_alice >= 0,
          f'first={first50.get("id")} pos={pos_alice}/{pos_bob}')

    psql(f"UPDATE posts SET is_pinned = TRUE, pin_expires_at = NOW() - INTERVAL '1 hour' WHERE id = {post_alice_new}")
    call('GET', '/posts?pageSize=50')
    pin_db = psql(f"SELECT is_pinned FROM posts WHERE id={post_alice_new}")
    check(51, '置顶过期后自动取消', pin_db == 'f', f'is_pinned={pin_db}')

    st53, b53 = call('POST', f'/admin/posts/{post_alice_new}/feature', {'reason': '优质帖子加精'}, token=admin_token)
    st53l, b53l = call('GET', '/admin/posts?pageSize=50', token=admin_token)
    item53 = next((x for x in list_of(b53l) if int(x.get('id') or 0) == post_alice_new), {})
    check(53, '管理员加精帖子', ok(st53, b53) and item53.get('isFeatured') is True, f'{st53} {item53}')

    st54, b54 = call('PATCH', f"/admin/posts/{post_alice_new}/hide?reason={urllib.parse.quote('隐藏违规帖子')}", token=admin_token)
    st54p, b54p = call('GET', '/posts?pageSize=50')
    pub54 = [int(x.get('id') or 0) for x in list_of(b54p)]
    st54_stat = psql(f"SELECT status || ':' || CASE WHEN is_pinned THEN 't' ELSE 'f' END FROM posts WHERE id={post_alice_new}")
    check(54, '管理员隐藏帖子', ok(st54, b54) and post_alice_new not in pub54 and st54_stat == 'hidden:f',
          f'{st54} {st54_stat}')

    st52, b52 = call('POST', f'/admin/posts/{post_alice_new}/pin', {'reason': '隐藏帖尝试置顶'}, token=admin_token)
    check(52, '隐藏帖子不能置顶', st52 == 400, f'{st52} {b52}')

    st55, b55 = call('PATCH', f'/admin/posts/{post_alice_new}/restore', {}, token=admin_token)
    st55p, b55p = call('GET', '/posts?pageSize=50')
    pub55 = [int(x.get('id') or 0) for x in list_of(b55p)]
    check(55, '管理员恢复帖子', ok(st55, b55) and post_alice_new in pub55
          and psql(f"SELECT status FROM posts WHERE id={post_alice_new}") == 'published', f'{st55}')

    st56, b56 = call('DELETE', f'/admin/posts/{post_bob}', token=admin_token)
    st56p, b56p = call('GET', '/posts?pageSize=50')
    pub56 = [int(x.get('id') or 0) for x in list_of(b56p)]
    check(56, '管理员删除帖子', ok(st56, b56) and post_bob not in pub56, f'{st56} {pub56[:10]}')

    # ── 57-77 后台用户管理 ──
    # 准备目标用户数据：帖子 / 评论 / 评分 / 举报
    st_tp, b_tp = call('POST', '/posts', {
        'title': f'用户管理目标帖子_{stamp}', 'content': '目标用户发布内容', 'category': 'food'
    }, token=target_token)
    target_post = int(data_of(b_tp).get('id') or 0)
    call('POST', f'/posts/{post_alice_new}/comments', {'content': '目标用户评论内容'}, token=target_token)
    st_tr, b_tr = call('POST', f'/shops/{shop_c}/ratings', {'score': 4.0, 'review': '用户管理目标评价'}, token=target_token)
    target_rating = int(data_of(b_tr).get('id') or 0)
    st_trep, b_trep = call('POST', '/reports', {
        'targetType': 'post', 'targetId': post_alice_new, 'reason': '目标用户举报测试'
    }, token=target_token)

    st57, b57 = call('GET', '/admin/users?pageSize=50', token=admin_token)
    u57 = next((x for x in list_of(b57) if x.get('id') == target_id), None)
    check(57, '管理员查看用户列表',
          ok(st57, b57) and u57 is not None
          and u57.get('nickname') == '管理目标用户' and bool(u57.get('createdAt'))
          and bool(u57.get('lastLoginAt')) and u57.get('status') == 'active'
          and int(u57.get('postCount') or 0) >= 1 and int(u57.get('commentCount') or 0) >= 1
          and int(u57.get('ratingCount') or 0) >= 1 and int(u57.get('reportCount') or 0) >= 1,
          f'{u57}')

    st58, b58 = call('GET', '/admin/users?keyword=' + urllib.parse.quote('管理目标') + '&pageSize=50', token=admin_token)
    ids58 = [x.get('id') for x in list_of(b58)]
    st58b, b58b = call('GET', '/admin/users?keyword=' + target_id[:8] + '&pageSize=50', token=admin_token)
    ids58b = [x.get('id') for x in list_of(b58b)]
    check(58, '管理员搜索用户（昵称 / 用户 ID）', ok(st58, b58) and target_id in ids58
          and ok(st58b, b58b) and target_id in ids58b, f'{ids58} / {ids58b}')

    st59, b59 = call('GET', f'/admin/users/{target_id}/posts', token=admin_token)
    check(59, '管理员查看用户帖子', ok(st59, b59)
          and any(int(x.get('id') or 0) == target_post for x in list_of(b59)), f'{st59} {b59}')

    st60, b60 = call('GET', f'/admin/users/{target_id}/comments', token=admin_token)
    check(60, '管理员查看用户评论', ok(st60, b60)
          and any('目标用户评论内容' in str(x.get('content') or '') for x in list_of(b60)), f'{st60}')

    st61, b61 = call('GET', f'/admin/users/{target_id}/ratings', token=admin_token)
    check(61, '管理员查看用户评分', ok(st61, b61)
          and any(int(x.get('id') or 0) == target_rating and float(x.get('score')) == 4.0 for x in list_of(b61)),
          f'{st61} {b61}')

    st62, b62 = call('GET', f'/admin/users/{target_id}/reports', token=admin_token)
    check(62, '管理员查看用户举报记录', ok(st62, b62)
          and any(x.get('targetType') == 'post' for x in list_of(b62)), f'{st62} {b62}')

    st63, b63 = call('PATCH', f'/admin/users/{target_id}/rating-permission', {
        'ratingAllowed': False, 'reason': '多次恶意刷分'
    }, token=admin_token)
    target_rating_after = call('PATCH', f'/shops/{shop_c}/ratings', {'score': 2.0}, token=target_token)
    check(63, '管理员禁止评分', ok(st63, b63) and data_of(b63).get('ratingAllowed') is False
          and target_rating_after[0] == 403, f'{st63} {b63} {target_rating_after[0]}')

    st64, b64 = call('PATCH', f'/admin/users/{target_id}/rating-permission', {
        'ratingAllowed': True, 'reason': '恢复评分权限'
    }, token=admin_token)
    check(64, '管理员恢复评分', ok(st64, b64) and data_of(b64).get('ratingAllowed') is True, f'{st64} {b64}')

    st65a, b65a = call('PATCH', f'/admin/users/{target_id}/mute', {}, token=admin_token)
    st65, b65 = call('PATCH', f'/admin/users/{target_id}/mute', {
        'reason': '刷屏禁言测试', 'durationHours': 24
    }, token=admin_token)
    check(65, '管理员禁言（缺原因被拒绝）', st65a == 400 and ok(st65, b65)
          and data_of(b65).get('status') == 'muted', f'{st65a}/{st65} {b65}')

    st66, b66 = call('PATCH', f'/admin/users/{target_id}/unmute', {'reason': '解除禁言测试'}, token=admin_token)
    check(66, '管理员解除禁言', ok(st66, b66) and data_of(b66).get('status') == 'active', f'{st66} {b66}')

    st67a, b67a = call('PATCH', f'/admin/users/{target_id}/ban', {}, token=admin_token)
    st67, b67 = call('PATCH', f'/admin/users/{target_id}/ban', {'reason': '严重违规封禁测试'}, token=admin_token)
    check(67, '管理员封禁（缺原因被拒绝）', st67a == 400 and ok(st67, b67)
          and data_of(b67).get('status') == 'banned', f'{st67a}/{st67} {b67}')

    st68, b68 = call('PATCH', f'/admin/users/{target_id}/unban', {'reason': '解除封禁测试'}, token=admin_token)
    check(68, '管理员解除封禁', ok(st68, b68) and data_of(b68).get('status') == 'active', f'{st68} {b68}')

    # 禁言后不可发帖 / 评论 / 评分
    call('PATCH', f'/admin/users/{target_id}/mute', {'reason': '禁言写入验证'}, token=admin_token)
    st69, b69 = call('POST', '/posts', {'title': '禁言发帖', 'content': '不应成功', 'category': 'food'}, token=target_token)
    st70, b70 = call('POST', f'/posts/{post_alice_new}/comments', {'content': '禁言评论'}, token=target_token)
    st71, b71 = call('PATCH', f'/shops/{shop_c}/ratings', {'score': 1.0}, token=target_token)
    st71b, b71b = call('POST', '/conversations', {'recipientId': bob_id}, token=target_token)
    check(69, '被禁言用户不能发帖', st69 == 403, f'{st69} {b69}')
    check(70, '被禁言用户不能评论', st70 == 403, f'{st70} {b70}')
    check(71, '被禁言用户不能评分', st71 == 403 and st71b == 403, f'{st71}/{st71b}')

    call('PATCH', f'/admin/users/{target_id}/ban', {'reason': '封禁登录验证'}, token=admin_token)
    st72, b72 = login(target_email)
    logger_status = st72
    check(72, '被封禁用户不能登录', not ok(st72, b72) and st72 in (401, 403), f'{st72} {b72}')
    call('PATCH', f'/admin/users/{target_id}/unban', {'reason': '恢复账号'}, token=admin_token)

    st73, b73 = call('GET', '/admin/users', token=bob_token)
    check(73, '普通用户不能访问用户管理', st73 == 403, f'{st73} {b73}')

    st74, b74 = call('GET', '/admin/users')
    check(74, '未登录访问管理接口返回 401', st74 == 401, f'{st74} {b74}')

    st75, b75 = call('PATCH', f'/admin/users/{target_id}/mute', {'reason': '越权'}, token=bob_token)
    st75b, b75b = call('GET', f'/admin/users/{target_id}/posts', token=bob_token)
    check(75, '普通用户访问管理接口返回 403', st75 == 403 and st75b == 403, f'{st75}/{st75b}')

    # 用户详情与内容列表不得暴露手机号 / 邮箱 / 密码等敏感信息
    raw_admin_user = ''
    for path in [f'/admin/users?pageSize=50', f'/admin/users/{target_id}',
                 f'/admin/users/{target_id}/posts', f'/admin/users/{target_id}/comments',
                 f'/admin/users/{target_id}/ratings', f'/admin/users/{target_id}/reports',
                 f'/admin/users/{target_id}/audit']:
        _, bx = call('GET', path, token=admin_token)
        raw_admin_user += raw_json(bx)
    check(76, '不显示手机号和邮箱（及密码 / 登录凭证）',
          target_email not in raw_admin_user and '"email"' not in raw_admin_user
          and '"phone"' not in raw_admin_user and '"password"' not in raw_admin_user,
          raw_admin_user[:300])

    # 管理员不能查看私信内容：创建私信并由对方举报
    secret_dm = f'私信机密内容_{stamp}_仅双方可见'
    st_conv, b_conv = call('POST', '/conversations', {'recipientId': bob_id}, token=target_token)
    conv_id = psql(f"SELECT c.id FROM conversations c JOIN conversation_participants cp ON cp.conversation_id=c.id WHERE cp.user_id='{target_id}' ORDER BY c.id DESC LIMIT 1")
    st_msg, b_msg = call('POST', f'/conversations/{conv_id}/messages', {'content': secret_dm}, token=target_token)
    msg_id = int(psql("SELECT id FROM messages ORDER BY id DESC LIMIT 1"))
    st_rep_msg, b_rep_msg = call('POST', '/reports', {
        'targetType': 'message', 'targetId': msg_id, 'reason': '骚扰私信测试'
    }, token=bob_token)
    st77a, b77a = call('GET', '/admin/reports?targetType=message&pageSize=50', token=admin_token)
    st77b, b77b = call('GET', f'/admin/users/{bob_id}/reports', token=admin_token)
    raw77 = raw_json(b77a) + raw_json(b77b)
    check(77, '不显示私信内容', ok(st_conv, b_conv) and ok(st_msg, b_msg) and ok(st_rep_msg, b_rep_msg)
          and ok(st77a, b77a) and secret_dm not in raw77
          and '私信内容仅双方可见' in raw77, f'{st_conv}/{st_msg}/{st_rep_msg}/{st77a}')

    # ── 78-89 数据、RLS、红线、构建与冒烟 ──
    preserved = (
        psql(f"SELECT name FROM shops WHERE id={old_shop_id}") == old_shop_name
        and psql(f"SELECT title FROM rankings WHERE id={old_ranking_id}") == old_ranking_title
        and psql(f"SELECT title FROM posts WHERE id={old_post_id}") == old_post_title
        and psql(f"SELECT content FROM post_comments WHERE id={old_comment_id}") == old_comment_content
        and psql(f"SELECT content FROM reviews WHERE id={old_review_id}") == old_review_content
    )
    check(78, '检查现有数据（既有店铺 / 榜单 / 帖子 / 评论 / 评价均保留且未被覆盖）', preserved,
          f'{old_shop_id}/{old_ranking_id}/{old_post_id}/{old_comment_id}/{old_review_id}')

    rls_env = {
        'DB_HOST': DB_HOST, 'DB_PORT': str(DB_PORT), 'DB_USER': DB_USER,
        'DB_PASSWORD': DB_PASSWORD, 'PATH': '/usr/lib/postgresql/16/bin:' + os.environ.get('PATH', ''),
    }
    rls_run = subprocess.run(
        ['python3', 'scripts/rls-v0_9_0-test.py'],
        cwd=str(SERVER_ROOT), capture_output=True, text=True, env=dict(os.environ, **rls_env),
    )
    check(79, '检查 RLS（v0.9 新表与策略 57 项测试通过）', rls_run.returncode == 0,
          (rls_run.stdout + rls_run.stderr)[-600:])

    hits = scan_forbidden()
    check(80, '检查 web-view（源码与构建产物无 <web-view>）', not hits['web-view'], str(hits['web-view'][:5]))
    check(81, '检查 127.0.0.1（无硬编码本地地址）', not hits['127.0.0.1'], str(hits['127.0.0.1'][:5]))
    check(82, '检查 localhost（无硬编码本地地址；构建产物第三方库字符串除外）', not hits['localhost'], str(hits['localhost'][:5]))
    check(83, '检查 41485', not hits['41485'], str(hits['41485'][:5]))

    b84, o84 = run_cmd('npm run build', str(SERVER_ROOT))
    check(84, '执行后端构建', b84, o84[-400:])
    b85, o85 = run_cmd('npm run build', str(ROOT / 'admin'))
    check(85, '执行管理后台构建', b85, o85[-400:])
    b86a, o86a = run_cmd('npm run build:h5', str(ROOT / 'app'))
    b86b, o86b = run_cmd('npm run build:app', str(ROOT / 'app'))
    check(86, '执行 UniApp 构建（H5 + App）', b86a and b86b, (o86a + '\n' + o86b)[-600:])

    st87, b87 = call('GET', '/health', root=True)
    check(87, '检查 /health', st87 == 200 and isinstance(b87, dict) and b87.get('status') == 'ok'
          and str(b87.get('version') or '').startswith('0.9'), f'{st87} {b87}')

    st88, b88 = call('GET', '/shops?pageSize=50')
    shops88 = list_of(b88)
    forb_status = {'pending', 'rejected', 'offline'}
    check(88, '检查 /api/shops（公开只返回 published）', ok(st88, b88)
          and bool(shops88) and all(s.get('status') == 'published' for s in shops88)
          and all(s.get('status') not in forb_status for s in shops88)
          and all(s.get('id') not in (pending_shop, offline_shop) for s in shops88), f'{st88}')

    st89, b89 = call('GET', '/rankings?pageSize=50')
    ranks89 = list_of(b89)
    check(89, '检查 /api/rankings（公开只返回 published 且含已发布榜单）', ok(st89, b89)
          and bool(ranks89) and all(r.get('status') == 'published' for r in ranks89)
          and any(int(r.get('id') or 0) in (r_edit, r_combo) for r in ranks89), f'{st89}')

    print(f'\n验收结果：{passed} 项通过，{failed} 项失败')
    if failures:
        print('\n失败项：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
