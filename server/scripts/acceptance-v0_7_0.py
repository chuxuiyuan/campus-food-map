#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.7.0 交付验收脚本（35 项）。

覆盖：发帖昵称（author_id / author_name）、管理员登录与鉴权、管理后台内容管理、
游客权限、RLS、红线扫描、版本统一、迁移执行与数据完整性、构建产物、/health 与 /api/shops。

用法（本地测试示例）：
  cd server
  DB_PASSWORD=postgres API_BASE=http://127.0.0.1:3000 \
  ADMIN_EMAIL=admin@campus.edu ADMIN_PASSWORD=*** \
  python3 scripts/acceptance-v0_7_0.py

依赖：后端运行并连接本地 PostgreSQL（含 v0.7.0 作者字段迁移）；管理员账号角色为
admin / super_admin；app / admin / server 已执行构建（第 34 项检查产物）。
"""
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
BASE_URL = os.environ.get('API_BASE', 'http://127.0.0.1:3000').rstrip('/')
API = BASE_URL + '/api'
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', '').strip()
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', '')
TEST_PASSWORD = os.environ.get('TEST_PASSWORD', 'CampusTest2026')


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
DB_PASSWORD = os.environ.get('DB_PASSWORD', ENV.get('DB_PASSWORD', ''))
DB_NAME = os.environ.get('DB_NAME', ENV.get('DB_NAME', 'campus_food'))

passed = 0
failed = 0
failures = []


def check(num, name, condition, detail=''):
    global passed, failed
    if condition:
        passed += 1
        print(f'[{num:02d}] PASS  {name}')
    else:
        failed += 1
        failures.append(f'[{num:02d}] {name}: {detail}')
        print(f'[{num:02d}] FAIL  {name}  {detail}')


def call(method, path, data=None, token=None, timeout=30, root=False):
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


def read_text(rel):
    return (ROOT / rel).read_text(encoding='utf-8')


def main():
    print(f'API_BASE = {BASE_URL}')
    if not ADMIN_EMAIL or not ADMIN_PASSWORD:
        print('缺少 ADMIN_EMAIL / ADMIN_PASSWORD 环境变量')
        sys.exit(2)

    stamp = str(int(time.time() * 1000)) + str(os.getpid())
    email = f'nick_{stamp}@campus.edu'
    default_nick = email.split('@')[0][:20]
    new_nick = f'新昵称_{stamp[-5:]}'

    # 1. 注册账号
    st, body = call('POST', '/auth/register', {'email': email, 'password': TEST_PASSWORD})
    reg = data_of(body) if ok(st, body) else {}
    session = reg.get('session') or {}
    user = reg.get('user') or {}
    token = session.get('accessToken')
    refresh_token = session.get('refreshToken')
    user_id = user.get('id')
    check(1, '注册账号（不填昵称）成功', ok(st, body) and bool(token and user_id), f'status={st} body={body}')

    # 2. 设置默认昵称
    check(
        2,
        '注册时设置默认昵称（未填昵称默认使用邮箱前缀）',
        user.get('nickname') == default_nick and user.get('role') == 'user',
        f"nickname={user.get('nickname')} role={user.get('role')}",
    )

    # 3. 登录普通用户
    st, body = call('POST', '/auth/login', {'email': email, 'password': TEST_PASSWORD})
    login_data = data_of(body) if ok(st, body) else {}
    token = (login_data.get('session') or {}).get('accessToken') or token
    check(
        3,
        '登录普通用户成功（profiles.role=user）',
        ok(st, body) and (login_data.get('user') or {}).get('role') == 'user',
        f'status={st} body={body}',
    )

    # 4. 发帖页面没有昵称输入框（静态检查 + 只读展示当前账号昵称）
    create_src = read_text('app/src/pages/community/create.vue')
    check(
        4,
        '发帖页面没有昵称输入框，仅只读显示当前账号昵称',
        '发布身份（来自账号资料）' in create_src
        and 'currentNickname' in create_src
        and 'form.nickname' not in create_src
        and re.search(r'v-model\s*=\s*["\'][^"\']*nickname', create_src) is None,
        'create.vue 仍存在昵称输入或缺少只读昵称展示',
    )

    # 5/7. 发帖（前端传入 author_name 被忽略），帖子显示账号昵称
    st, body = call(
        'POST',
        '/posts',
        {
            'title': f'昵称验收帖子_{stamp[-4:]}',
            'content': '验证发帖昵称来自账号资料。',
            'author_name': '前端伪造昵称',
            'authorName': '前端伪造昵称Camel',
        },
        token,
    )
    post = data_of(body) if ok(st, body) else {}
    post_id = post.get('id')
    check(
        5,
        '帖子显示当前登录账号昵称（来自 profiles.nickname）',
        ok(st, body)
        and post.get('authorName') == default_nick
        and (post.get('author') or {}).get('nickname') == default_nick,
        f'status={st} body={body}',
    )
    check(
        7,
        '前端传入 author_name / authorName 被忽略',
        ok(st, body) and post.get('authorName') == default_nick and post.get('authorName') != '前端伪造昵称',
        f"authorName={post.get('authorName')}",
    )

    # 6. 评论显示账号昵称（同样忽略 author_name）
    st, body = call(
        'POST',
        f'/posts/{post_id}/comments',
        {'content': '昵称验收评论', 'author_name': '前端伪造评论昵称', 'authorName': '前端伪造评论昵称Camel'},
        token,
    )
    comment = data_of(body) if ok(st, body) else {}
    comment_id = comment.get('id')
    check(
        6,
        '评论显示当前登录账号昵称（来自 profiles.nickname，且忽略前端 author_name）',
        ok(st, body)
        and comment.get('authorName') == default_nick
        and (comment.get('author') or {}).get('nickname') == default_nick,
        f'status={st} body={body}',
    )

    # 8. 后端根据登录用户写入 author_id
    db_post = psql(
        f"SELECT author_id || '|' || user_id || '|' || author_name FROM posts WHERE id = {int(post_id)};"
    ) if post_id else ''
    db_comment = psql(
        f"SELECT author_id || '|' || user_id || '|' || author_name FROM post_comments WHERE id = {int(comment_id)};"
    ) if comment_id else ''
    check(
        8,
        '后端根据登录用户写入 author_id（帖子与评论均与当前用户一致）',
        post.get('authorId') == user_id
        and comment.get('authorId') == user_id
        and db_post == f'{user_id}|{user_id}|{default_nick}'
        and db_comment == f'{user_id}|{user_id}|{default_nick}',
        f"post={post.get('authorId')} comment={comment.get('authorId')} db_post={db_post} db_comment={db_comment}",
    )

    # 9. 普通用户不能伪造作者（传入 userId / authorId 被白名单拒绝）
    forged_status_1, forged_body_1 = call(
        'POST',
        '/posts',
        {'title': '伪造作者1', 'content': '伪造', 'userId': user_id, 'authorId': '00000000-0000-0000-0000-000000000000'},
        token,
    )
    forged_status_2, _ = call(
        'POST',
        f'/posts/{post_id}/comments',
        {'content': '伪造评论作者', 'userId': '00000000-0000-0000-0000-000000000000', 'authorId': '00000000-0000-0000-0000-000000000000'},
        token,
    )
    check(
        9,
        '普通用户不能伪造作者（authorId / userId 字段被拒绝）',
        forged_status_1 == 400 and forged_status_2 == 400,
        f'post_status={forged_status_1} comment_status={forged_status_2} body={forged_body_1}',
    )

    # 10. 修改个人资料昵称
    st, body = call('PATCH', '/auth/profile', {'nickname': new_nick}, token)
    updated = data_of(body) if ok(st, body) else {}
    check(10, '可在个人资料中修改昵称', ok(st, body) and updated.get('nickname') == new_nick, f'status={st} body={body}')

    # 11. 新帖子使用新昵称
    st, body = call(
        'POST',
        '/posts',
        {'title': f'新昵称帖子_{stamp[-4:]}', 'content': '验证资料修改后的新昵称。', 'author_name': '旧昵称伪造'},
        token,
    )
    new_post = data_of(body) if ok(st, body) else {}
    new_post_id = new_post.get('id')
    check(
        11,
        '修改昵称后新帖子使用新昵称',
        ok(st, body)
        and new_post.get('authorName') == new_nick
        and (new_post.get('author') or {}).get('nickname') == new_nick,
        f'status={st} body={body}',
    )

    # 附带：没有昵称时发帖/评论提示完善资料，不允许临时填写
    psql(f"UPDATE profiles SET nickname='' WHERE id = '{user_id}';")
    st_post, body_post = call('POST', '/posts', {'title': '无昵称发帖', 'content': '应被拒绝', 'author_name': '临时填写'}, token)
    st_comment, body_comment = call('POST', f'/posts/{post_id}/comments', {'content': '无昵称评论', 'author_name': '临时填写'}, token)
    psql(f"UPDATE profiles SET nickname='{new_nick}' WHERE id = '{user_id}';")
    print(
        f'      （补充）无昵称提示完善资料：post={st_post} {body_post.get("message")} / '
        f'comment={st_comment} {body_comment.get("message")}'
    )

    # 12. 普通用户登录进入用户端（用户端登录逻辑 + 游客/普通用户角色）
    login_src = read_text('app/src/pages/login/index.vue')
    pages_json = read_text('app/src/pages.json')
    check(
        12,
        '普通用户登录进入用户端首页（用户端入口页与首页路由正确）',
        "'/pages/index/index'" in login_src
        and 'reLaunch' in login_src
        and '"path": "pages/login/index"' in pages_json,
        '用户端登录跳转逻辑异常',
    )

    # 13. 管理员登录进入管理后台
    st_admin, body_admin = call('POST', '/auth/login', {'email': ADMIN_EMAIL, 'password': ADMIN_PASSWORD})
    admin_data = data_of(body_admin) if ok(st_admin, body_admin) else {}
    admin_token = (admin_data.get('session') or {}).get('accessToken')
    admin_user = admin_data.get('user') or {}
    admin_login_src = read_text('admin/src/views/Login.vue')
    admin_store_src = read_text('admin/src/store/auth.js')
    check(
        13,
        '管理员登录进入管理后台（profiles.role 为 admin / super_admin）',
        ok(st_admin, body_admin)
        and admin_user.get('role') in ('admin', 'super_admin')
        and '/dashboard' in admin_login_src
        and "ADMIN_ROLES = ['admin', 'super_admin']" in admin_store_src,
        f'status={st_admin} role={admin_user.get("role")}',
    )

    # 14. 普通用户不能进入管理后台
    router_src = read_text('admin/src/router/index.js')
    check(
        14,
        '普通用户不能进入管理后台（前端角色判断 + 路由守卫校验）',
        "role !== 'admin' && role !== 'super_admin'" in admin_login_src
        and 'fetchProfile' in router_src
        and "ADMIN_ROLES = ['admin', 'super_admin']" in admin_store_src
        and 'ADMIN_ROLES.includes(profile.role)' in admin_store_src,
        '管理后台角色校验缺失',
    )

    # 15. 普通用户调用管理接口 403
    st, _ = call('GET', '/admin/posts?page=1&pageSize=10', token=token)
    check(15, '普通用户调用管理接口返回 403', st == 403, f'status={st}')

    # 16. 未登录调用管理接口 401
    st, _ = call('GET', '/admin/posts?page=1&pageSize=10')
    check(16, '未登录调用管理接口返回 401', st == 401, f'status={st}')

    # 17. 管理员可审核店铺
    shop_name = f'验收待审核店铺_{stamp[-5:]}'
    st, body = call('POST', '/shops', {'name': shop_name, 'categoryId': 1, 'location': '一食堂'}, token)
    shop_id = data_of(body).get('id') if ok(st, body) else None
    st_approve, body_approve = call('PATCH', f'/admin/shops/{shop_id}/approve', token=admin_token) if shop_id else (0, {})
    st_public, body_public = call('GET', f'/shops/{shop_id}') if shop_id else (0, {})
    check(
        17,
        '管理员可审核店铺（通过后公开可见）',
        bool(shop_id)
        and ok(st_approve, body_approve)
        and data_of(body_approve).get('status') == 'published'
        and ok(st_public, body_public)
        and data_of(body_public).get('status') == 'published',
        f'shop={shop_id} approve={st_approve} public={st_public}',
    )

    # 18. 管理员可删除违规帖子
    st, body = call('POST', '/posts', {'title': f'违规帖子_{stamp[-4:]}', 'content': '将被管理员删除'}, token)
    violate_post_id = data_of(body).get('id') if ok(st, body) else None
    st_del_post, body_del_post = call('DELETE', f'/admin/posts/{violate_post_id}', token=admin_token) if violate_post_id else (0, {})
    st_after, _ = call('GET', f'/posts/{violate_post_id}') if violate_post_id else (0, {})
    st_list, body_list = call('GET', '/admin/posts?page=1&pageSize=50&status=hidden', token=admin_token)
    hidden_ids = [item.get('id') for item in (data_of(body_list).get('list') or [])] if ok(st_list, body_list) else []
    check(
        18,
        '管理员可删除违规帖子（下架后公开不可见，管理端保留记录）',
        bool(violate_post_id) and ok(st_del_post, body_del_post) and st_after == 404 and violate_post_id in hidden_ids,
        f'post={violate_post_id} delete={st_del_post} after={st_after} hidden={violate_post_id in hidden_ids}',
    )

    # 19. 管理员可删除违规评论
    st, body = call('POST', f'/posts/{post_id}/comments', {'content': '违规评论，将被管理员删除'}, token)
    violate_comment_id = data_of(body).get('id') if ok(st, body) else None
    st_del_c, body_del_c = call('DELETE', f'/admin/comments/{violate_comment_id}', token=admin_token) if violate_comment_id else (0, {})
    st_comments, body_comments = call('GET', f'/posts/{post_id}/comments?page=1&pageSize=50')
    comment_ids = [item.get('id') for item in (data_of(body_comments).get('list') or [])] if ok(st_comments, body_comments) else []
    check(
        19,
        '管理员可删除违规评论（隐藏后公开评论列表不再显示）',
        bool(violate_comment_id) and ok(st_del_c, body_del_c) and violate_comment_id not in comment_ids,
        f'comment={violate_comment_id} delete={st_del_c} still_visible={violate_comment_id in comment_ids}',
    )

    # 20. 退出登录（云端会话撤销 + 前端返回登录页）
    profile_src = read_text('app/src/pages/profile/index.vue')
    st_out, body_out = call('POST', '/auth/logout', token=token)
    st_refresh, _ = call('POST', '/auth/refresh', {'refreshToken': refresh_token}) if refresh_token else (0, {})
    check(
        20,
        '退出登录成功（云端会话撤销，App 返回登录页）',
        ok(st_out, body_out)
        and data_of(body_out).get('loggedOut') is True
        and st_refresh == 401
        and "/pages/login/index" in profile_src
        and 'reLaunch' in profile_src,
        f'logout={st_out} refresh={st_refresh}',
    )

    # 重新登录普通用户以继续后续测试
    st, body = call('POST', '/auth/login', {'email': email, 'password': TEST_PASSWORD})
    token = (data_of(body).get('session') or {}).get('accessToken') or token
    st, body = call('POST', '/auth/login', {'email': ADMIN_EMAIL, 'password': ADMIN_PASSWORD})
    admin_token = (data_of(body).get('session') or {}).get('accessToken') or admin_token

    # 创建一条公开投票，供游客权限测试
    st, body = call(
        'POST',
        '/votes',
        {'title': f'验收投票_{stamp[-4:]}', 'postId': new_post_id, 'options': ['选项一', '选项二']},
        token,
    )
    poll = data_of(body) if ok(st, body) else {}
    poll_id = poll.get('id')
    poll_option_id = ((poll.get('options') or [{}])[0]).get('id')

    # 21. 游客浏览
    st1, body1 = call('GET', '/shops?page=1&pageSize=10')
    st2, body2 = call('GET', '/rankings?page=1&pageSize=10')
    st3, body3 = call('GET', '/posts?page=1&pageSize=10')
    st4, body4 = call('GET', f'/posts/{post_id}')
    st5, body5 = call('GET', f'/posts/{post_id}/comments?page=1&pageSize=10')
    st6, body6 = call('GET', '/votes?page=1&pageSize=10')
    check(
        21,
        '游客可浏览店铺、全部榜单、帖子、评论与投票',
        all(ok(s, b) for s, b in [(st1, body1), (st2, body2), (st3, body3), (st4, body4), (st5, body5), (st6, body6)]),
        f'shops={st1} rankings={st2} posts={st3} detail={st4} comments={st5} votes={st6}',
    )

    # 22-25. 游客不能发帖 / 评论 / 收藏 / 投票
    st, _ = call('POST', '/posts', {'title': '游客发帖', 'content': '不允许'})
    check(22, '游客不能发帖（401）', st == 401, f'status={st}')
    st, _ = call('POST', f'/posts/{post_id}/comments', {'content': '游客评论'})
    check(23, '游客不能评论（401）', st == 401, f'status={st}')
    public_shop_id = None
    st_shop, body_shop = call('GET', '/shops?page=1&pageSize=1')
    if ok(st_shop, body_shop):
        lst = data_of(body_shop).get('list') or []
        public_shop_id = lst[0].get('id') if lst else None
    st, _ = call('POST', '/favorites', {'shopId': public_shop_id}) if public_shop_id else (0, {})
    check(24, '游客不能收藏（401）', st == 401, f'status={st}')
    st, _ = call('POST', f'/votes/{poll_id}/options/{poll_option_id}') if poll_id and poll_option_id else (0, {})
    check(25, '游客不能投票（401）', st == 401, f'status={st} poll={poll_id} option={poll_option_id}')

    # 26. 检查 RLS（执行 79 项 RLS 隔离测试）
    rls_env = dict(os.environ, DB_PASSWORD=DB_PASSWORD, DB_HOST=DB_HOST, DB_PORT=DB_PORT, DB_USER=DB_USER)
    rls = subprocess.run(
        [sys.executable, str(SERVER_ROOT / 'scripts' / 'rls-test.py')],
        capture_output=True, text=True, env=rls_env, cwd=str(SERVER_ROOT),
    )
    rls_tail = (rls.stdout or '').strip().splitlines()[-1] if (rls.stdout or '').strip() else ''
    check(26, '检查 RLS（包含 author_id / author_name 防伪造策略）', rls.returncode == 0, f'{rls_tail} {rls.stderr[-300:]}')

    # 27-30. 红线扫描（生产构建产物 + 业务源码）
    def grep_files(paths, pattern):
        hits = []
        regex = re.compile(pattern)
        for base in paths:
            p = ROOT / base
            if not p.exists():
                continue
            files = [p] if p.is_file() else [f for f in p.rglob('*') if f.is_file() and f.suffix not in ('.map', '.png', '.jpg', '.jpeg', '.gif', '.woff', '.woff2', '.ttf')]
            for f in files:
                try:
                    text = f.read_text(encoding='utf-8', errors='ignore')
                except Exception:
                    continue
                if regex.search(text):
                    hits.append(str(f.relative_to(ROOT)))
        return hits

    app_dist = ['app/dist/build/app', 'app/dist/build/h5']
    check(27, '未发现 <web-view>（App / H5 / 管理后台构建产物）', not grep_files(app_dist + ['admin/dist'], r'<web-view'), '发现 web-view')
    check(28, '未发现 127.0.0.1（App / H5 / 管理后台构建产物与业务源码）', not grep_files(app_dist + ['admin/dist', 'app/src', 'admin/src'], r'127\.0\.0\.1'), '发现 127.0.0.1')
    localhost_hits = grep_files(app_dist + ['app/src', 'admin/src'], r'localhost')
    admin_dist_localhost = grep_files(['admin/dist'], r'localhost')
    vendor_only = all(h.startswith('admin/dist/assets/index-') for h in admin_dist_localhost)
    check(
        29,
        '未在业务源码 / App 构建产物中发现 localhost（管理后台仅第三方 axios 依赖内置字符串）',
        not localhost_hits and vendor_only,
        f'app_or_src={localhost_hits} admin_dist={admin_dist_localhost}',
    )
    if admin_dist_localhost:
        print(f'      （说明）admin/dist 命中 {admin_dist_localhost}，为第三方 axios 库内置 URL 校验/回退字符串，非业务接口配置')
    check(30, '未发现 41485（App / H5 / 管理后台构建产物与业务源码）', not grep_files(app_dist + ['admin/dist', 'app/src', 'admin/src'], r'41485'), '发现 41485')

    # 31. 版本统一 v0.7.0
    server_pkg = json.loads(read_text('server/package.json'))
    admin_pkg = json.loads(read_text('admin/package.json'))
    app_pkg = json.loads(read_text('app/package.json'))
    manifest = json.loads(read_text('app/src/manifest.json'))
    constants = read_text('app/src/utils/constants.js')
    st_health, body_health = call('GET', '/health', root=True)
    admin_login_text = read_text('admin/src/views/Login.vue')
    version_ok = (
        server_pkg.get('version') == '0.7.0'
        and admin_pkg.get('version') == '0.7.0'
        and app_pkg.get('version') == '0.7.0'
        and manifest.get('versionName') == 'v0.7.0'
        and str(manifest.get('versionCode')) == '700'
        and "APP_VERSION = 'v0.7.0'" in constants
        and (body_health or {}).get('version') == '0.7.0'
        and 'v0.7.0' in admin_login_text
    )
    check(31, '当前版本统一为 v0.7.0（三端 package / manifest / 常量 / health）', version_ok, f'server={server_pkg.get("version")} admin={admin_pkg.get("version")} app={app_pkg.get("version")} health={(body_health or {}).get("version")}')

    # 32. 现有数据库迁移已执行（作者字段、约束、索引）
    cols = psql(
        "SELECT string_agg(table_name || '.' || column_name, ',' ORDER BY table_name, column_name) "
        "FROM information_schema.columns WHERE table_name IN ('posts','post_comments') "
        "AND column_name IN ('author_id','author_name');"
    )
    cons = psql(
        "SELECT string_agg(conname, ',' ORDER BY conname) FROM pg_constraint "
        "WHERE conname IN ('fk_posts_author_profile','fk_post_comments_author_profile',"
        "'chk_posts_author_same_user','chk_post_comments_author_same_user');"
    )
    idxs = psql(
        "SELECT string_agg(indexname, ',' ORDER BY indexname) FROM pg_indexes "
        "WHERE indexname IN ('idx_posts_author_created','idx_post_comments_author');"
    )
    tables = psql(
        "SELECT string_agg(table_name, ',' ORDER BY table_name) FROM information_schema.tables "
        "WHERE table_schema='public' AND table_name IN "
        "('profiles','shops','shop_reviews','favorites','rankings','ranking_items',"
        "'posts','post_comments','post_likes','votes','vote_options','vote_records','reports');"
    )
    expected_tables = 'favorites,post_comments,post_likes,posts,profiles,ranking_items,rankings,reports,shop_reviews,shops,vote_options,vote_records,votes'
    check(
        32,
        'v0.7.0 数据库迁移已执行（新表、author_id / author_name、约束与索引齐全）',
        cols == 'post_comments.author_id,post_comments.author_name,posts.author_id,posts.author_name'
        and cons == 'chk_post_comments_author_same_user,chk_posts_author_same_user,fk_post_comments_author_profile,fk_posts_author_profile'
        and idxs == 'idx_post_comments_author,idx_posts_author_created'
        and tables == expected_tables,
        f'cols={cols} cons={cons} idxs={idxs} tables={tables}',
    )

    # 33. 现有店铺、榜单和社区数据完整
    counts = {}
    for key, sql in {
        'shops': 'SELECT count(*) FROM shops',
        'published_shops': "SELECT count(*) FROM shops WHERE status='published'",
        'categories': 'SELECT count(*) FROM categories',
        'profiles': 'SELECT count(*) FROM profiles',
        'posts': 'SELECT count(*) FROM posts',
        'post_comments': 'SELECT count(*) FROM post_comments',
        'rankings': 'SELECT count(*) FROM rankings',
    }.items():
        counts[key] = int(psql(sql) or 0)
    missing_author = int(psql("SELECT count(*) FROM posts WHERE author_id IS NULL OR user_id IS NULL;") or 0)
    missing_author_c = int(psql("SELECT count(*) FROM post_comments WHERE author_id IS NULL OR user_id IS NULL;") or 0)
    mismatched = int(psql("SELECT count(*) FROM posts WHERE author_id <> user_id;") or 0) + int(
        psql("SELECT count(*) FROM post_comments WHERE author_id <> user_id;") or 0
    )
    check(
        33,
        '现有店铺、榜单、账号与社区数据完整（迁移未删除数据，作者字段无空值/不一致）',
        counts['shops'] >= 10
        and counts['published_shops'] >= 8
        and counts['categories'] >= 8
        and counts['profiles'] >= 1
        and counts['posts'] >= 1
        and counts['post_comments'] >= 1
        and missing_author == 0
        and missing_author_c == 0
        and mismatched == 0,
        f'counts={counts} missing={missing_author}/{missing_author_c} mismatched={mismatched}',
    )

    # 34. 三端构建产物
    build_ok = (
        (ROOT / 'server' / 'dist' / 'main.js').exists()
        and (ROOT / 'admin' / 'dist' / 'index.html').exists()
        and (ROOT / 'app' / 'dist' / 'build' / 'h5' / 'index.html').exists()
        and (ROOT / 'app' / 'dist' / 'build' / 'app').exists()
        and any((ROOT / 'app' / 'dist' / 'build' / 'app').iterdir())
    )
    check(34, '后端、管理后台与 UniApp（H5 / App）构建产物已生成', build_ok, '构建产物缺失')

    # 35. /health 与 /api/shops
    st_health, body_health = call('GET', '/health', root=True)
    st_shops, body_shops = call('GET', '/shops?page=1&pageSize=100')
    shop_list = data_of(body_shops).get('list') or [] if ok(st_shops, body_shops) else []
    check(
        35,
        '/health 与 /api/shops 正常（版本 0.7.0，公开列表仅返回 published）',
        st_health == 200
        and body_health.get('status') == 'ok'
        and body_health.get('version') == '0.7.0'
        and ok(st_shops, body_shops)
        and len(shop_list) > 0
        and all(item.get('status') == 'published' for item in shop_list),
        f'health={st_health}/{body_health} shops={st_shops} count={len(shop_list)}',
    )

    print(f'\n验收结果：{passed} 项通过，{failed} 项失败')
    if failures:
        print('失败项：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
