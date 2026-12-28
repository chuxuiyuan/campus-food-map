#!/usr/bin/env python3
"""v0.7.0 社区 / 投票 / 举报 / 权限 e2e 测试脚本

用法（默认指向正式环境，可通过 API_BASE 覆盖）：
  API_BASE=http://127.0.0.1:3000/api ADMIN_EMAIL=admin@campus.edu ADMIN_PASSWORD=*** \
    python3 scripts/community-test.py
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE_URL = os.environ.get(
    'API_BASE', 'https://campus-food-map-api-production.up.railway.app/api'
).rstrip('/')
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', '')
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', '')
TEST_PASSWORD = os.environ.get('TEST_PASSWORD', 'CampusTest2026')

passed = 0
failed = 0
failures = []


def check(name, condition, detail=''):
    global passed, failed
    if condition:
        passed += 1
        print(f'  PASS  {name}')
    else:
        failed += 1
        failures.append(f'{name}: {detail}')
        print(f'  FAIL  {name}  {detail}')


def call(method, path, data=None, token=None, timeout=30):
    url = BASE_URL + path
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
                payload = {'raw': raw.decode('utf-8', 'ignore')[:200]}
            return resp.status, payload
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        try:
            payload = json.loads(raw) if raw else {}
        except Exception:
            payload = {'raw': raw.decode('utf-8', 'ignore')[:200]}
        return exc.code, payload


def is_ok(status, body):
    return status in (200, 201) and isinstance(body, dict) and body.get('code') == 0


def register_or_login(prefix):
    stamp = f'{int(time.time() * 1000)}{os.getpid()}'
    email = f'{prefix}_{stamp}@campus.edu'
    status, body = call('POST', '/auth/register', {
        'email': email,
        'password': TEST_PASSWORD,
        'nickname': f'{prefix}_{stamp[-4:]}',
    })
    if status in (200, 201) and isinstance(body, dict) and body.get('code') == 0:
        data = body.get('data') or {}
        session = data.get('session') or {}
        token = session.get('accessToken')
        if token:
            return email, token, (data.get('user') or {})
    status, body = call('POST', '/auth/login', {
        'email': email,
        'password': TEST_PASSWORD,
    })
    if status == 200 and body.get('code') == 0:
        data = body.get('data') or {}
        return email, (data.get('session') or {}).get('accessToken'), (data.get('user') or {})
    return email, None, {}


def main():
    print(f'API_BASE = {BASE_URL}')
    if not ADMIN_EMAIL or not ADMIN_PASSWORD:
        print('缺少 ADMIN_EMAIL / ADMIN_PASSWORD 环境变量')
        sys.exit(2)

    # ── 管理员与普通用户登录 ──
    status, body = call('POST', '/auth/login', {
        'email': ADMIN_EMAIL,
        'password': ADMIN_PASSWORD,
    })
    check('管理员登录成功且角色为管理员', is_ok(status, body) and (body['data']['user'].get('role') in ('admin', 'super_admin')),
          f'status={status} body={body}')
    admin_token = ((body.get('data') or {}).get('session') or {}).get('accessToken')
    admin_user = ((body.get('data') or {}).get('user') or {})

    email_a, token_a, user_a = register_or_login('community_a')
    email_b, token_b, user_b = register_or_login('community_b')
    check('注册 / 登录普通用户 A', bool(token_a and user_a.get('id')), f'{email_a}')
    check('注册 / 登录普通用户 B', bool(token_b and user_b.get('id')), f'{email_b}')
    check('注册用户默认角色为 user', user_a.get('role') == 'user' and user_b.get('role') == 'user',
          f"a={user_a.get('role')} b={user_b.get('role')}")

    # ── 公开接口与游客访问 ──
    status, body = call('GET', '/posts?page=1&pageSize=10')
    check('游客可浏览帖子列表', is_ok(status, body) and isinstance((body.get('data') or {}).get('list'), list), f'status={status}')
    status, body = call('GET', '/shops?page=1&pageSize=50')
    shops = ((body.get('data') or {}).get('list') or []) if isinstance(body, dict) else []
    published_shops = [s for s in shops if s.get('status') == 'published']
    check('游客店铺列表只返回 published 店铺', is_ok(status, body) and len(published_shops) > 0 and all(s.get('status') == 'published' for s in shops),
          f'count={len(shops)}')
    shop_id = int(published_shops[0]['id']) if published_shops else None

    status, body = call('GET', '/shops?page=1&pageSize=100')
    all_public = ((body.get('data') or {}).get('list') or []) if isinstance(body, dict) else []
    status_rank, body_rank = call('GET', '/rankings?page=1&pageSize=50&sortBy=sort')
    rankings = ((body_rank.get('data') or {}).get('list') or []) if isinstance(body_rank, dict) else []
    check('公开榜单接口正常且只含已发布榜单', is_ok(status_rank, body_rank) and all(r.get('status') == 'published' for r in rankings),
          f'status={status_rank} count={len(rankings)}')

    # ── 游客写操作必须被拒绝 ──
    status, body = call('POST', '/posts', {'title': 'guest', 'content': 'guest'})
    check('游客不能发帖（401）', status == 401, f'status={status}')
    status, body = call('GET', '/posts/mine')
    check('游客不能查看我的帖子（401）', status == 401, f'status={status}')
    if shop_id:
        status, body = call('POST', '/favorites', {'shopId': shop_id})
        check('游客不能收藏（401）', status == 401, f'status={status}')
        status, body = call('POST', f'/shops/{shop_id}/reviews', {'rating': 5, 'content': '游客不能评价', 'deviceId': 'guest-test'})
        check('游客不能发表店铺评价（401）', status == 401, f'status={status}')
        status, body = call('POST', f'/shops/{shop_id}/vote', {'deviceId': 'guest-test'})
        check('游客不能进行店铺人气投票（401）', status == 401, f'status={status}')

    # ── 发帖 / 编辑 / 删除权限 ──
    status, body = call('POST', '/posts', {
        'title': '二食堂新窗口测评',
        'content': '分量很足，微辣刚刚好。',
        'shopId': shop_id,
    }, token_a)
    check('登录用户 A 发帖成功', is_ok(status, body) and (body['data'].get('status') == 'published'), f'status={status} body={body}')
    post = (body.get('data') or {}) if is_ok(status, body) else {}
    post_id = post.get('id')
    check('帖子 user_id 来自当前登录用户', post.get('userId') == user_a.get('id'), f"userId={post.get('userId')}")

    status, body = call('POST', '/posts', {'title': '第二条帖子', 'content': '用于删除测试'}, token_a)
    temp_post_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None
    check('用户 A 创建第二条测试帖子', bool(temp_post_id), f'status={status}')

    status, body = call('GET', f'/posts/{post_id}')
    check('游客可查看帖子详情', is_ok(status, body) and (body['data'].get('id') == post_id), f'status={status}')

    status, body = call('PATCH', f'/posts/{post_id}', {'title': '二食堂新窗口测评（更新）'}, token_a)
    check('用户 A 编辑自己的帖子成功', is_ok(status, body) and body['data'].get('title') == '二食堂新窗口测评（更新）', f'status={status} body={body}')

    status, body = call('PATCH', f'/posts/{post_id}', {'title': '越权编辑'}, token_b)
    check('普通用户不能编辑他人帖子（403）', status == 403, f'status={status}')
    status, body = call('DELETE', f'/posts/{post_id}', token=token_b)
    check('普通用户不能删除他人帖子（403）', status == 403, f'status={status}')

    status, body = call('DELETE', f'/posts/{temp_post_id}', token=token_a)
    check('用户 A 删除自己的帖子成功', is_ok(status, body), f'status={status}')
    status, body = call('GET', f'/posts/{temp_post_id}')
    check('已删除帖子公开访问返回 404', status == 404, f'status={status}')

    # ── 点赞 ──
    status, body = call('POST', f'/posts/{post_id}/like', token=token_b)
    check('登录用户 B 点赞成功', is_ok(status, body) and body['data'].get('liked') is True and body['data'].get('likeCount') == 1,
          f'status={status} body={body}')
    status, body = call('POST', f'/posts/{post_id}/like', token=token_b)
    check('重复点赞不重复计数', is_ok(status, body) and body['data'].get('likeCount') == 1, f'status={status} body={body}')
    status, body = call('GET', f'/posts/{post_id}', token=token_b)
    check('登录用户查看详情返回 likedByMe=true', is_ok(status, body) and body['data'].get('likedByMe') is True, f'status={status}')
    status, body = call('DELETE', f'/posts/{post_id}/like', token=token_b)
    check('取消点赞成功', is_ok(status, body) and body['data'].get('liked') is False and body['data'].get('likeCount') == 0,
          f'status={status} body={body}')
    # 再点赞一次用于后续计数
    call('POST', f'/posts/{post_id}/like', token=token_b)

    # ── 评论 ──
    status, body = call('POST', f'/posts/{post_id}/comments', {'content': '游客评论应失败'})
    check('游客不能发表评论（401）', status == 401, f'status={status}')
    status, body = call('POST', f'/posts/{post_id}/comments', {'content': '同意，微辣确实刚刚好。'}, token=token_b)
    check('登录用户 B 发表评论成功', is_ok(status, body) and body['data'].get('content') == '同意，微辣确实刚刚好。', f'status={status} body={body}')
    comment_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None
    status, body = call('GET', f'/posts/{post_id}/comments')
    check('游客可查看评论列表', is_ok(status, body) and any(c.get('id') == comment_id for c in (body['data'].get('list') or [])),
          f'status={status} body={body}')
    status, body = call('POST', f'/posts/{post_id}/comments', {'content': '第二条评论用于管理测试'}, token=token_b)
    second_comment_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None
    check('再创建一条评论用于举报 / 管理测试', bool(second_comment_id), f'status={status}')
    status, body = call('DELETE', f'/comments/{second_comment_id}', token=token_a)
    check('普通用户不能删除他人评论（403）', status == 403, f'status={status}')

    # 创建一条单独评论用于删除测试
    status, body = call('POST', f'/posts/{post_id}/comments', {'content': '待删除的评论'}, token=token_a)
    own_comment_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None
    status, body = call('DELETE', f'/comments/{own_comment_id}', token=token_a)
    check('登录用户删除自己的评论成功', is_ok(status, body), f'status={status}')
    status, body = call('GET', f'/posts/{post_id}/comments')
    check('已删除评论不再公开显示', is_ok(status, body) and all(c.get('id') != own_comment_id for c in (body['data'].get('list') or [])),
          f'status={status}')

    # ── 投票 ──
    status, body = call('POST', '/votes', {
        'postId': post_id,
        'title': '这周去二食堂吃哪家？',
        'options': ['麻辣香锅', '黄焖鸡', '螺蛳粉'],
    }, token_a)
    check('登录用户 A 创建帖子投票成功', is_ok(status, body) and len((body['data'].get('options') or [])) == 3, f'status={status} body={body}')
    poll = (body.get('data') or {}) if is_ok(status, body) else {}
    poll_id = poll.get('id')
    option_ids = [opt.get('id') for opt in (poll.get('options') or [])]
    check('投票关联帖子 postId 正确', poll.get('postId') == post_id, f"postId={poll.get('postId')}")

    status, body = call('GET', f'/votes/{poll_id}')
    check('游客可查看投票详情与结果', is_ok(status, body) and body['data'].get('totalVotes') == 0, f'status={status} body={body}')
    status, body = call('GET', '/votes?page=1&pageSize=20')
    check('游客可查看投票列表', is_ok(status, body) and any(v.get('id') == poll_id for v in (body['data'].get('list') or [])),
          f'status={status}')
    status, body = call('POST', f'/votes/{poll_id}/options/{option_ids[0]}')
    check('游客不能投票（401）', status == 401, f'status={status}')
    status, body = call('POST', f'/votes/{poll_id}/options/{option_ids[0]}', token=token_b)
    check('登录用户 B 投票成功', is_ok(status, body) and body['data'].get('hasVoted') is True and body['data'].get('totalVotes') == 1,
          f'status={status} body={body}')
    check('投票记录回显 myOptionId', body['data'].get('myOptionId') == option_ids[0], f"myOptionId={body['data'].get('myOptionId')}")
    status, body = call('POST', f'/votes/{poll_id}/options/{option_ids[1]}', token=token_b)
    check('同一用户重复投票被拒绝（400）', status == 400, f'status={status} body={body}')
    status, body = call('GET', f'/votes/{poll_id}', token=token_b)
    check('重复投票后票数仍为 1', is_ok(status, body) and body['data'].get('totalVotes') == 1, f"totalVotes={body.get('data', {}).get('totalVotes')}")
    status, body = call('GET', f'/votes/{poll_id}')
    check('游客查看结果不返回 myOptionId', is_ok(status, body) and body['data'].get('myOptionId') is None and body['data'].get('totalVotes') == 1,
          f"myOptionId={body.get('data', {}).get('myOptionId')}")
    status, body = call('GET', f'/posts/{post_id}')
    check('帖子详情显示含投票标记', is_ok(status, body) and body['data'].get('hasVote') is True, f'status={status}')

    # ── 举报 ──
    status, body = call('POST', '/reports', {'targetType': 'post', 'targetId': post_id, 'reason': '包含广告营销'})
    check('游客不能举报（401）', status == 401, f'status={status}')
    status, body = call('POST', '/reports', {'targetType': 'post', 'targetId': post_id, 'reason': '包含广告营销'}, token=token_b)
    check('登录用户举报帖子成功', is_ok(status, body) and body['data'].get('status') == 'pending', f'status={status} body={body}')
    report_post_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None
    status, body = call('POST', '/reports', {'targetType': 'comment', 'targetId': comment_id, 'reason': '人身攻击'}, token=token_b)
    check('登录用户举报评论成功', is_ok(status, body), f'status={status} body={body}')
    report_comment_id = ((body.get('data') or {}).get('id')) if is_ok(status, body) else None

    # ── 管理后台鉴权与审核 ──
    status, body = call('GET', '/admin/posts')
    check('游客访问管理接口返回 401', status == 401, f'status={status}')
    status, body = call('GET', '/admin/posts', token=token_a)
    check('普通用户访问管理接口返回 403', status == 403, f'status={status}')
    status, body = call('GET', '/admin/posts?keyword=' + urllib.parse.quote('二食堂'), token=admin_token)
    check('管理员可查看帖子管理列表', is_ok(status, body) and any(p.get('id') == post_id for p in (body['data'].get('list') or [])),
          f'status={status} body={body}')
    status, body = call('GET', '/admin/comments?keyword=' + urllib.parse.quote('微辣'), token=admin_token)
    check('管理员可查看评论管理列表', is_ok(status, body) and any(c.get('id') == comment_id for c in (body['data'].get('list') or [])),
          f'status={status} body={body}')
    status, body = call('GET', '/admin/reports?status=pending&page=1&pageSize=50', token=admin_token)
    reports = ((body.get('data') or {}).get('list') or []) if isinstance(body, dict) else []
    target_report = next((r for r in reports if r.get('id') == report_post_id), None)
    check('管理员可查看举报列表及原因', is_ok(status, body) and target_report is not None and target_report.get('reason') == '包含广告营销',
          f'status={status} report={target_report}')
    check('举报列表包含被举报内容摘要与举报人', bool(target_report and target_report.get('target') and target_report.get('reporterNickname')),
          f'report={target_report}')

    status, body = call('PATCH', f'/admin/reports/{report_comment_id}', {'status': 'rejected'}, token=admin_token)
    check('管理员可驳回举报', is_ok(status, body) and body['data'].get('status') == 'rejected', f'status={status} body={body}')
    status, body = call('PATCH', f'/admin/reports/{report_post_id}', {'status': 'resolved'}, token=admin_token)
    check('管理员可标记举报已处理', is_ok(status, body) and body['data'].get('status') == 'resolved', f'status={status} body={body}')

    status, body = call('DELETE', f'/admin/posts/{post_id}', token=admin_token)
    check('管理员可删除 / 下架违规帖子', is_ok(status, body) and body['data'].get('status') == 'hidden', f'status={status} body={body}')
    status, body = call('GET', f'/posts/{post_id}')
    check('被管理员下架的帖子公开访问返回 404', status == 404, f'status={status}')
    status, body = call('GET', f'/posts/{post_id}/comments')
    check('被管理员下架的帖子评论不可公开访问', status == 404, f'status={status}')
    status, body = call('GET', '/posts?page=1&pageSize=50')
    check('被下架帖子不出现在公开帖子列表', is_ok(status, body) and all(p.get('id') != post_id for p in (body['data'].get('list') or [])),
          f'status={status}')
    status, body = call('GET', f'/votes/{poll_id}')
    check('被下架帖子的投票同步下架（404）', status == 404, f'status={status}')

    status, body = call('DELETE', f'/admin/comments/{comment_id}', token=admin_token)
    check('管理员可隐藏违规评论', is_ok(status, body) and body['data'].get('status') == 'hidden', f'status={status} body={body}')
    status, body = call('PATCH', f'/admin/posts/{post_id}/restore', token=admin_token)
    check('管理员可恢复已下架帖子', is_ok(status, body) and body['data'].get('status') == 'published', f'status={status} body={body}')
    status, body = call('GET', f'/posts/{post_id}/comments')
    check('被隐藏评论不再公开显示', is_ok(status, body) and all(c.get('id') != comment_id for c in (body['data'].get('list') or [])),
          f'status={status}')
    # 清理：下架测试帖子
    status, body = call('DELETE', f'/admin/posts/{post_id}', token=admin_token)

    # ── 榜单与店铺兼容性 ──
    status, body = call('GET', '/admin/rankings?page=1&pageSize=10', token=admin_token)
    check('管理员榜单管理接口保持可用', is_ok(status, body), f'status={status}')
    status, body = call('GET', '/admin/shops?page=1&pageSize=10', token=admin_token)
    check('管理员店铺审核接口保持可用', is_ok(status, body), f'status={status}')
    status, body = call('GET', '/rankings?page=1&pageSize=50')
    check('全部榜单公开接口返回已发布榜单', is_ok(status, body), f'status={status}')

    print(f'\n结果：{passed} 项通过，{failed} 项失败')
    if failures:
        print('失败项：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
