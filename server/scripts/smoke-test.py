#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.6.0 接口端到端测试（无第三方依赖）。

前置条件：
- 后端运行在 API_BASE（默认 http://127.0.0.1:3000），已连接数据库并执行 v0.6.0 迁移；
- 后端已配置 Supabase Auth（本地测试可用 scripts/mock-supabase-auth.mjs）；
- 环境变量提供已配置为管理员角色的账号：
    ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=****** npm run test:e2e
"""
import json
import os
import random
import string
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid

BASE = os.environ.get('API_BASE', 'http://127.0.0.1:3000')
API = BASE + '/api'
ADMIN_EMAIL = os.environ.get('ADMIN_EMAIL', '').strip()
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', '')
if not ADMIN_EMAIL or not ADMIN_PASSWORD:
    print('缺少 ADMIN_EMAIL / ADMIN_PASSWORD：请先在数据库中将测试管理员 profiles.role 设为 admin/super_admin')
    sys.exit(2)

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print(f'FAIL  {name}  {detail}')
        sys.exit(1)
    passed += 1
    print(f'PASS  {name}')


def request(method, path, body=None, token=None):
    url = path if path.startswith('http') else API + path
    data = None
    headers = {'Accept': 'application/json'}
    if body is not None:
        data = json.dumps(body).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    if token:
        headers['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = resp.read()
            parsed = json.loads(payload.decode('utf-8')) if payload else None
            return resp.status, parsed
    except urllib.error.HTTPError as err:
        payload = err.read()
        try:
            parsed = json.loads(payload.decode('utf-8'))
        except Exception:
            parsed = payload
        return err.code, parsed


def data_of(res):
    return res[1].get('data') if isinstance(res[1], dict) else None


def random_password():
    suffix = ''.join(random.choices(string.ascii_letters + string.digits, k=6))
    return f'Test{suffix}1234'


def main():
    suffix = uuid.uuid4().hex[:8]
    user_email = f'e2e_user_{suffix}@campus.edu'
    user2_email = f'e2e_user2_{suffix}@campus.edu'
    user_password = random_password()
    user2_password = random_password()

    # 1. 游客浏览
    status, body = request('GET', '/shops?page=1&pageSize=100&sort=default&order=desc')
    check('游客可浏览公开店铺（200 + 统一响应）', status == 200 and body.get('code') == 0)
    shops = body['data']['list']
    check('公开列表仅返回 published 店铺', all(s.get('status') == 'published' for s in shops))
    status, body = request('GET', '/rankings?page=1&pageSize=100')
    check('游客可浏览公开榜单', status == 200 and body.get('code') == 0)
    rankings = body['data']['list'] if isinstance(body.get('data'), dict) else []
    check('公开榜单仅返回 published', all(r.get('status') == 'published' for r in rankings))

    # 2. 用户注册
    res = request(
        'POST',
        '/auth/register',
        {'email': user_email, 'password': user_password, 'nickname': '端到端同学'},
    )
    check('用户注册成功', res[0] == 200 and data_of(res).get('requiresEmailConfirmation') is False, str(res))
    reg = data_of(res)
    check('注册默认角色为 user', reg['user']['role'] == 'user')
    user_token = reg['session']['accessToken']
    refresh_token = reg['session']['refreshToken']
    user_id = reg['user']['id']

    res = request('POST', '/auth/register', {'email': user_email, 'password': user_password})
    check('重复邮箱注册返回 409', res[0] == 409, str(res))

    # 3. 用户登录
    res = request('POST', '/auth/login', {'email': user_email, 'password': user_password})
    check('用户登录成功', res[0] == 200 and data_of(res)['user']['email'] == user_email, str(res))
    user_token = data_of(res)['session']['accessToken']
    refresh_token = data_of(res)['session']['refreshToken']

    res = request('POST', '/auth/login', {'email': user_email, 'password': 'WrongPass123'})
    check('错误密码登录返回 401', res[0] == 401, str(res))

    res = request('GET', '/auth/profile', token=user_token)
    check('登录后可获取个人资料', res[0] == 200 and data_of(res)['email'] == user_email)

    res = request('PATCH', '/auth/profile', {'nickname': '爱吃面的同学'}, token=user_token)
    check('可修改昵称', res[0] == 200 and data_of(res)['nickname'] == '爱吃面的同学')

    # 4. 退出登录（云端会话撤销：refresh token 失效）
    res = request('POST', '/auth/refresh', {'refreshToken': refresh_token})
    check('refreshToken 可刷新会话', res[0] == 200 and data_of(res)['session']['accessToken'])
    refreshed = data_of(res)
    user_token = refreshed['session']['accessToken']
    refresh_token = refreshed['session']['refreshToken']

    res = request('POST', '/auth/logout', token=user_token)
    check('退出登录成功', res[0] == 200 and data_of(res)['loggedOut'] is True, str(res))
    res = request('POST', '/auth/refresh', {'refreshToken': refresh_token})
    check('退出后 refreshToken 失效（401）', res[0] == 401, str(res))

    # 重新登录用于后续测试
    res = request('POST', '/auth/login', {'email': user_email, 'password': user_password})
    check('退出后可重新登录', res[0] == 200)
    user_token = data_of(res)['session']['accessToken']

    # 14. 未登录不能提交店铺
    res = request(
        'POST',
        '/shops',
        {'name': f'E2E未登录店铺{suffix}', 'categoryId': 1, 'location': '一食堂'},
    )
    check('未登录提交店铺返回 401', res[0] == 401, str(res))

    # 5/6. 登录后提交店铺，新店铺为 pending
    shop1_name = f'E2E待审核店铺{suffix}'
    res = request(
        'POST',
        '/shops',
        {
            'name': shop1_name,
            'categoryId': 1,
            'location': '一食堂一楼',
            'price': 12.5,
            'businessHours': '10:00-20:00',
            'description': '端到端测试店铺',
        },
        token=user_token,
    )
    check('登录后提交店铺成功', res[0] in (200, 201) and data_of(res)['status'] == 'pending', str(res))
    check('提交后提示等待审核', '等待审核' in (data_of(res).get('message') or ''))
    shop1_id = data_of(res)['id']

    # 7. pending 不显示在公开列表 / 详情 404
    res = request('GET', f'/shops?keyword={urllib.parse.quote(shop1_name)}&page=1&pageSize=10')
    check('pending 店铺不出现在公开列表', res[0] == 200 and len(data_of(res)['list']) == 0)
    res = request('GET', f'/shops/{shop1_id}')
    check('pending 店铺公开详情返回 404', res[0] == 404, str(res))

    # 12. 用户只能查看自己的提交
    res = request('GET', '/shops/my-submissions?page=1&pageSize=20', token=user_token)
    check(
        '用户可查看自己的提交（含 pending 状态）',
        res[0] == 200
        and any(item['id'] == shop1_id and item['status'] == 'pending' for item in data_of(res)['list']),
        str(res),
    )
    res = request('POST', '/auth/register', {'email': user2_email, 'password': user2_password, 'nickname': '同学二号'})
    check('第二个用户注册成功', res[0] == 200)
    user2_token = data_of(res)['session']['accessToken']
    res = request('GET', '/shops/my-submissions?page=1&pageSize=20', token=user2_token)
    check(
        '用户看不到他人的提交记录',
        res[0] == 200 and all(item['id'] != shop1_id for item in data_of(res)['list']),
        str(res),
    )
    res = request('GET', '/shops/my-submissions?page=1&pageSize=20')
    check('未登录查看我的提交返回 401', res[0] == 401)

    # 15. 普通用户不能访问管理接口
    res = request('GET', '/admin/shops?page=1&pageSize=10', token=user_token)
    check('普通用户访问管理接口返回 403', res[0] == 403, str(res))
    res = request('PATCH', f'/admin/shops/{shop1_id}/approve', token=user_token)
    check('普通用户审核店铺返回 403', res[0] == 403, str(res))
    res = request('GET', '/admin/rankings?page=1&pageSize=10', token=user_token)
    check('普通用户访问榜单管理返回 403', res[0] == 403)
    res = request('GET', '/admin/shops?page=1&pageSize=10')
    check('未登录访问管理接口返回 401', res[0] == 401)

    # 管理员登录
    res = request('POST', '/auth/login', {'email': ADMIN_EMAIL, 'password': ADMIN_PASSWORD})
    check('管理员通过 Supabase Auth 登录成功', res[0] == 200, str(res))
    admin_data = data_of(res)
    check('管理员角色来自 profiles（admin / super_admin）', admin_data['user']['role'] in ('admin', 'super_admin'))
    admin_token = admin_data['session']['accessToken']
    admin_id = admin_data['user']['id']

    # 16. 管理员可访问 + 查看提交用户
    res = request('GET', f'/admin/shops?status=pending&keyword={urllib.parse.quote(shop1_name)}&page=1&pageSize=10', token=admin_token)
    check('管理员可访问管理接口并看到待审核店铺', res[0] == 200 and data_of(res)['total'] >= 1, str(res))
    admin_shop = data_of(res)['list'][0]
    check('管理端返回提交用户信息', admin_shop.get('submittedBy') == user_id and admin_shop.get('source') == 'user', str(admin_shop))

    # 8/9. 管理员通过 → 通过后显示
    res = request('PATCH', f'/admin/shops/{shop1_id}/approve', token=admin_token)
    check('管理员审核通过成功', res[0] == 200 and data_of(res)['status'] == 'published', str(res))
    approved = data_of(res)
    check('审核记录 reviewed_by / reviewedByName 正确', approved.get('reviewedBy') == admin_id and approved.get('reviewedByName'))
    check(
        'shop_reviews 写入通过记录',
        any(item['status'] == 'approved' for item in approved.get('reviewHistory', [])),
        str(approved.get('reviewHistory')),
    )
    res = request('GET', f'/shops/{shop1_id}')
    check('审核通过后公开详情可见', res[0] == 200 and data_of(res)['name'] == shop1_name)

    # 10/11. 驳回填写原因 → 驳回后不显示
    shop2_name = f'E2E驳回店铺{suffix}'
    res = request(
        'POST',
        '/shops',
        {'name': shop2_name, 'categoryId': 1, 'location': '二食堂', 'description': '将被驳回'},
        token=user_token,
    )
    check('提交第二个店铺成功', res[0] in (200, 201) and data_of(res)['status'] == 'pending')
    shop2_id = data_of(res)['id']

    res = request('PATCH', f'/admin/shops/{shop2_id}/reject', {'reviewNote': ''}, token=admin_token)
    check('驳回未填写原因返回 400', res[0] == 400, str(res))
    res = request('PATCH', f'/admin/shops/{shop2_id}/reject', {'reviewNote': '图片不清晰，请补充后重新提交'}, token=admin_token)
    check(
        '驳回填写原因成功',
        res[0] == 200
        and data_of(res)['status'] == 'rejected'
        and data_of(res)['reviewNote'] == '图片不清晰，请补充后重新提交',
        str(res),
    )
    check(
        'shop_reviews 写入驳回原因',
        any(
            item['status'] == 'rejected' and item['reason'] == '图片不清晰，请补充后重新提交'
            for item in data_of(res).get('reviewHistory', [])
        ),
    )
    res = request('GET', f'/shops/{shop2_id}')
    check('驳回店铺公开详情返回 404', res[0] == 404)
    res = request('GET', f'/shops?keyword={urllib.parse.quote(shop2_name)}&page=1&pageSize=10')
    check('驳回店铺不出现在公开列表', res[0] == 200 and len(data_of(res)['list']) == 0)
    res = request('GET', '/shops/my-submissions?page=1&pageSize=20', token=user_token)
    mine2 = next((item for item in data_of(res)['list'] if item['id'] == shop2_id), None)
    check(
        '用户我的提交显示驳回原因与审核记录',
        mine2 is not None
        and mine2['status'] == 'rejected'
        and mine2['reviewNote'] == '图片不清晰，请补充后重新提交'
        and any(r['status'] == 'rejected' for r in mine2.get('reviews', [])),
        str(mine2),
    )

    # 13. 收藏同步
    res = request('GET', '/favorites')
    check('未登录访问收藏返回 401', res[0] == 401)
    res = request('GET', '/favorites', token=user_token)
    check('登录用户初始收藏为空', res[0] == 200 and data_of(res)['shopIds'] == [])
    res = request('POST', '/favorites', {'shopId': shop1_id}, token=user_token)
    check('收藏店铺成功', res[0] == 200 and data_of(res)['favorited'] is True)
    # 再取一个公开店铺用于同步
    res = request('GET', '/shops?page=1&pageSize=2')
    public_ids = [s['id'] for s in data_of(res)['list'] if s['id'] != shop1_id]
    sync_ids = [shop1_id] + public_ids[:1]
    res = request('PUT', '/favorites/sync', {'shopIds': sync_ids}, token=user_token)
    check(
        '本地收藏同步到云端（合并）',
        res[0] == 200 and all(shop_id in data_of(res)['shopIds'] for shop_id in sync_ids),
        str(res),
    )
    res = request('GET', '/favorites', token=user_token)
    check(
        '云端收藏列表包含已收藏店铺详情',
        res[0] == 200
        and any(item['id'] == shop1_id for item in data_of(res)['list'])
        and all(item['status'] == 'published' for item in data_of(res)['list']),
    )
    res = request('GET', '/favorites', token=user2_token)
    check('其他用户看不到该用户的收藏', res[0] == 200 and data_of(res)['shopIds'] == [])
    res = request('DELETE', f'/favorites/{shop1_id}', token=user_token)
    check('取消收藏成功', res[0] == 200 and data_of(res)['favorited'] is False)
    res = request('GET', '/favorites', token=user_token)
    check('取消后收藏 ID 中不再包含该店铺', res[0] == 200 and shop1_id not in data_of(res)['shopIds'])

    # 管理榜单权限
    res = request('GET', '/admin/rankings?page=1&pageSize=10', token=admin_token)
    check('管理员可访问榜单管理接口', res[0] == 200)

    # 管理员退出
    res = request('POST', '/auth/logout', token=admin_token)
    check('管理员退出登录成功', res[0] == 200)

    print(f'\n全部通过：{passed} 项')
    print(f'测试用户：{user_email} / {user_email.replace("user_", "user2_")}')
    print(f'测试店铺：{shop1_id}（已通过），{shop2_id}（已驳回）')


if __name__ == '__main__':
    main()
