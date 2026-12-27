#!/usr/bin/env python3
"""校园美食地图 v0.2 后端接口冒烟测试（无第三方依赖）。"""
import io
import json
import math
import os
import struct
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zlib

BASE = os.environ.get('API_BASE', 'http://127.0.0.1:3000')
API = BASE + '/api'
ADMIN_USER = os.environ.get('ADMIN_USERNAME', 'admin')
ADMIN_PASS = os.environ.get('ADMIN_PASSWORD', '')
if not ADMIN_PASS:
    print('缺少 ADMIN_PASSWORD：请先在后端环境变量与测试命令中设置管理员密码（不要在源码中写死）')
    sys.exit(2)

passed = 0


def check(name, cond, detail=''):
    global passed
    if not cond:
        print(f'FAIL  {name}  {detail}')
        sys.exit(1)
    passed += 1
    print(f'PASS  {name}')


def request(method, path, body=None, token=None, raw=None, content_type=None, headers=None):
    url = path if path.startswith('http') else API + path
    data = None
    hdrs = dict(headers or {})
    if body is not None:
        data = json.dumps(body).encode('utf-8')
        hdrs['Content-Type'] = 'application/json'
    elif raw is not None:
        data = raw
        if content_type:
            hdrs['Content-Type'] = content_type
    if token:
        hdrs['Authorization'] = f'Bearer {token}'
    req = urllib.request.Request(url, data=data, method=method, headers=hdrs)
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = resp.read()
            ctype = resp.headers.get('Content-Type', '')
            parsed = json.loads(payload.decode('utf-8')) if 'json' in ctype else payload
            return resp.status, parsed
    except urllib.error.HTTPError as err:
        payload = err.read()
        try:
            parsed = json.loads(payload.decode('utf-8'))
        except Exception:
            parsed = payload
        return err.code, parsed


def make_png(width=8, height=8, color=(181, 70, 44)):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b''.join(b'\x00' + bytes(color) * width for _ in range(height))
    return (
        b'\x89PNG\r\n\x1a\n'
        + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0))
        + chunk(b'IDAT', zlib.compress(raw))
        + chunk(b'IEND', b'')
    )


def multipart_file(filename, content, mime, field='file'):
    boundary = '----campus' + uuid.uuid4().hex
    body = (
        f'--{boundary}\r\n'
        f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
        f'Content-Type: {mime}\r\n\r\n'
    ).encode('utf-8') + content + f'\r\n--{boundary}--\r\n'.encode('utf-8')
    return body, f'multipart/form-data; boundary={boundary}'


def main():
    # 1. 健康检查
    status, res = request('GET', '/health')
    check('健康检查 /api/health 统一响应且 code=0',
          status == 200 and res['code'] == 0 and res['message'] == 'ok' and res['data']['status'] == 'ok')
    status, res = request('GET', BASE + '/health')
    check('根路径 /health 返回 status=ok',
          status == 200 and res.get('status') == 'ok' and res.get('service') == 'campus-food-map-server'
          and 'code' not in res, str(res))
    status, res = request('GET', '/not-exist-route')
    check('未知接口返回 404 统一响应',
          status == 404 and res['code'] == 404 and res['data'] is None and res['message'] == '接口不存在', str(res))

    # 2. 公开分类
    status, res = request('GET', '/categories')
    cats = res['data']
    check('公开分类为 8 个启用分类且按 sort 升序',
          status == 200 and len(cats) == 8 and [c['sort'] for c in cats] == sorted(c['sort'] for c in cats))
    cat_map = {c['name']: c['id'] for c in cats}
    check('分类包含「快餐」与「奶茶饮品」', '快餐' in cat_map and '奶茶饮品' in cat_map)

    # 3. 公开店铺列表：仅 published
    status, res = request('GET', '/shops?pageSize=100')
    data = res['data']
    pubs = data['list']
    check('公开列表只返回 8 家已上架店铺', status == 200 and data['total'] == 8 and len(pubs) == 8)
    check('公开列表不包含 pending 店铺「三食堂麻辣香锅」', all(s['name'] != '三食堂麻辣香锅' for s in pubs))
    check('公开列表不包含 offline 店铺「西门手作煎饼」', all(s['name'] != '西门手作煎饼' for s in pubs))
    check('公开店铺字段含 category/dishes/price(number)/rating(number)',
          all(isinstance(s['price'], (int, float)) and isinstance(s['rating'], (int, float))
              and s['category'] and isinstance(s['dishes'], list) for s in pubs))

    # 4. 搜索 / 分类筛选 / 排序
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('黄焖鸡'))
    check('关键词搜索「黄焖鸡」命中 1 家', status == 200 and res['data']['total'] == 1 and res['data']['list'][0]['name'] == '一食堂黄焖鸡')
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('烤冷面'))
    check('关键词搜索匹配菜品/店名「烤冷面」', status == 200 and res['data']['total'] >= 1)

    status, res = request('GET', f"/shops?categoryId={cat_map['快餐']}&pageSize=100")
    check('分类筛选「快餐」结果均属于该分类且只含已上架',
          status == 200 and res['data']['total'] >= 1
          and all(s['category']['name'] == '快餐' and s['status'] == 'published' for s in res['data']['list']))

    status, res = request('GET', '/shops?sort=price&order=asc&pageSize=100')
    prices = [s['price'] for s in res['data']['list']]
    check('价格升序排序正确', status == 200 and prices == sorted(prices))
    status, res = request('GET', '/shops?sort=rating&order=desc&pageSize=100')
    ratings = [s['rating'] for s in res['data']['list']]
    check('评分降序排序正确', status == 200 and ratings == sorted(ratings, reverse=True))

    status, res = request('GET', '/shops?page=1&pageSize=3')
    check('分页 totalPages 正确（8 条 / 每页 3）', status == 200 and len(res['data']['list']) == 3 and res['data']['totalPages'] == 3)
    status, res = request('GET', '/shops?sort=unknown')
    check('非法排序参数返回 400', status == 400 and res['code'] == 400)

    # 5. 公开详情
    first = pubs[0]
    status, res = request('GET', f"/shops/{first['id']}")
    check('已上架店铺详情可访问且含菜品', status == 200 and res['data']['id'] == first['id'] and len(res['data']['dishes']) >= 1)
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('三食堂麻辣香锅'))
    check('公开列表搜索 pending 店铺无结果', status == 200 and res['data']['total'] == 0)

    # 6. 未授权访问
    for method, path in [('GET', '/admin/shops'), ('GET', '/admin/categories'), ('GET', '/admin/dashboard'),
                         ('POST', '/admin/shops'), ('POST', '/upload'), ('GET', '/auth/profile')]:
        status, res = request(method, path, body={} if method == 'POST' else None)
        check(f'无 Token 访问 {method} {path} 返回 401', status == 401 and res['code'] == 401, f'{status} {res}')
    status, res = request('GET', '/admin/shops', token='invalid.token.value')
    check('无效 Token 返回 401', status == 401)

    # 7. 登录
    status, res = request('POST', '/auth/login', body={'username': ADMIN_USER, 'password': 'wrong-password'})
    check('错误密码登录返回 401', status == 401 and res['code'] == 401)
    status, res = request('POST', '/auth/login', body={'username': ADMIN_USER, 'password': ADMIN_PASS})
    check('正确密码登录返回 token 与 admin',
          status == 200 and res['code'] == 0 and res['data']['token'] and res['data']['admin']['username'] == ADMIN_USER)
    check('登录响应不包含 password_hash', 'password' not in json.dumps(res['data']['admin']).lower())
    token = res['data']['token']

    status, res = request('GET', '/auth/profile', token=token)
    check('JWT profile 返回当前管理员', status == 200 and res['data']['username'] == ADMIN_USER and res['data']['role'] == 'super_admin')
    status, res = request('POST', '/auth/login', body={'username': 'admin'})
    check('登录缺少密码返回 400', status == 400)

    # 8. Dashboard
    status, res = request('GET', '/admin/dashboard', token=token)
    d = res['data']
    check('数据概览统计正确（10 总数 / 8 上架 / 1 待审 / 1 下架 / 8 分类）',
          status == 200 and d['shopTotal'] == 10 and d['published'] == 8 and d['pending'] == 1
          and d['offline'] == 1 and d['categoryTotal'] == 8 and len(d['recentShops']) == 5, str(d))
    check('数据概览最近新增店铺按创建时间返回且含 createdAt',
          all('createdAt' in s and s.get('categoryName') is not None for s in d['recentShops']), str(d['recentShops']))

    # 9. 分类管理
    status, res = request('GET', '/admin/categories', token=token)
    check('管理端分类含 shopCount', status == 200 and len(res['data']) == 8 and all('shopCount' in c for c in res['data']))

    status, res = request('POST', '/admin/categories', token=token, body={'name': '冒烟测试分类', 'icon': 'test', 'sort': 50})
    check('新增分类成功', status == 200 and res['data']['name'] == '冒烟测试分类', str(res))
    test_cat_id = res['data']['id']
    status, res = request('POST', '/admin/categories', token=token, body={'name': '冒烟测试分类'})
    check('重复分类名返回 409', status == 409)
    status, res = request('PUT', f'/admin/categories/{test_cat_id}', token=token, body={'name': '冒烟测试分类2', 'status': 'inactive'})
    check('编辑分类名称与状态成功', status == 200 and res['data']['name'] == '冒烟测试分类2' and res['data']['status'] == 'inactive')
    status, res = request('GET', '/categories')
    check('停用分类不出现在公开分类', all(c['id'] != test_cat_id for c in res['data']))
    status, res = request('DELETE', f'/admin/categories/{cat_map["快餐"]}', token=token)
    check('删除仍有店铺的分类返回 409', status == 409, str(res))
    status, res = request('DELETE', f'/admin/categories/{test_cat_id}', token=token)
    check('删除空分类成功', status == 200 and res['data']['deleted'] is True)

    # 10. 店铺 CRUD 与上下架
    new_shop = {
        'name': '冒烟测试店铺',
        'categoryId': cat_map['快餐'],
        'location': '测试楼一层',
        'price': 18.5,
        'rating': 4.2,
        'businessHours': '09:00-21:00',
        'tags': ['测试', '新店'],
        'description': '仅用于接口冒烟测试',
        'dishes': [{'name': '测试招牌菜', 'price': 18.5, 'description': '招牌'}, {'name': '测试小食', 'price': 5}],
    }
    status, res = request('POST', '/admin/shops', token=token, body=new_shop)
    check('新增店铺成功且默认 pending', status == 200 and res['data']['status'] == 'pending' and len(res['data']['dishes']) == 2, str(res))
    sid = res['data']['id']

    status, res = request('GET', f'/shops/{sid}')
    check('pending 店铺公开详情不可见（404）', status == 404)
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('冒烟测试店铺'))
    check('pending 店铺不出现在公开列表', status == 200 and res['data']['total'] == 0)
    status, res = request('GET', f'/admin/shops/{sid}', token=token)
    check('管理端可查看 pending 店铺详情', status == 200 and res['data']['name'] == '冒烟测试店铺')

    status, res = request('POST', '/admin/shops', token=token, body={'name': '', 'categoryId': cat_map['快餐'], 'rating': 6})
    check('新增店铺表单校验失败返回 400', status == 400)
    status, res = request('POST', '/admin/shops', token=token, body={'name': '分类不存在测试', 'categoryId': 999999})
    check('新增店铺分类不存在返回 400', status == 400)

    status, res = request('PATCH', f'/admin/shops/{sid}/status', token=token, body={'status': 'published'})
    check('上架店铺成功', status == 200 and res['data']['status'] == 'published')
    status, res = request('GET', f'/shops/{sid}')
    check('上架后公开详情可见且含菜品', status == 200 and res['data']['name'] == '冒烟测试店铺' and len(res['data']['dishes']) == 2)
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('冒烟测试店铺'))
    check('上架后公开列表可搜索到', status == 200 and res['data']['total'] == 1)
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('测试招牌菜'))
    check('公开接口可按菜品名搜索', status == 200 and res['data']['total'] == 1)

    upd = {'name': '冒烟测试店铺（已编辑）', 'price': 20, 'rating': 4.8, 'tags': ['测试', '已编辑'],
           'dishes': [{'name': '仅一道菜', 'price': 20, 'description': '更新后', 'sort': 0}]}
    status, res = request('PUT', f'/admin/shops/{sid}', token=token, body=upd)
    check('编辑店铺成功且菜品整体替换', status == 200 and res['data']['name'] == '冒烟测试店铺（已编辑）'
          and res['data']['price'] == 20 and res['data']['rating'] == 4.8 and len(res['data']['dishes']) == 1, str(res))

    status, res = request('PATCH', f'/admin/shops/{sid}/status', token=token, body={'status': 'offline'})
    check('下架店铺成功', status == 200 and res['data']['status'] == 'offline')
    status, res = request('GET', f'/shops/{sid}')
    check('下架后公开详情 404', status == 404)
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('冒烟测试店铺'))
    check('下架后公开列表不可见', status == 200 and res['data']['total'] == 0)
    status, res = request('GET', '/admin/shops?status=offline&pageSize=100', token=token)
    check('管理端按 offline 状态筛选包含该店铺', status == 200 and any(s['id'] == sid for s in res['data']['list']))
    status, res = request('PATCH', f'/admin/shops/{sid}/status', token=token, body={'status': 'archived'})
    check('非法状态值返回 400', status == 400)

    # 11. 图片上传
    png = make_png()
    body, ctype = multipart_file('test.png', png, 'image/png')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('上传合法 PNG 成功并返回 url', status == 200 and res['data']['url'].startswith('http') and res['data']['mime'] == 'image/png', str(res))
    upload_data = res['data']
    filename_parts = upload_data.get('filename', '').split('/')
    check('上传文件使用安全唯一文件名（不含原始文件名 test）',
          len(filename_parts) == 2 and filename_parts[0].isdigit() and len(filename_parts[0]) == 6
          and filename_parts[1].endswith('.png') and 'test' not in filename_parts[1]
          and len(filename_parts[1]) == len('xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx.png'), str(upload_data))
    check('上传响应包含 5MB 上限信息', upload_data.get('maxSize') == 5 * 1024 * 1024, str(upload_data))
    upload_url = upload_data['url']
    status, content = request('GET', upload_url)
    check('上传图片可通过 URL 访问', status == 200 and content[:4] == b'\x89PNG')

    jpg = b'\xff\xd8\xff\xe0' + b'\x00' * 64
    body, ctype = multipart_file('test.jpg', jpg, 'image/jpeg')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('上传合法 JPG 成功', status == 200 and res['data']['mime'] == 'image/jpeg'
          and res['data']['url'].endswith('.jpg'), str(res))

    webp = b'RIFF' + b'\x00\x00\x00\x00' + b'WEBP' + b'VP8 ' + b'\x00' * 16
    body, ctype = multipart_file('test.webp', webp, 'image/webp')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('上传合法 WEBP 成功', status == 200 and res['data']['mime'] == 'image/webp'
          and res['data']['url'].endswith('.webp'), str(res))

    body, ctype = multipart_file('test.png', png, 'image/png', field='image')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('上传字段名不是 file 返回 400 且提示字段名',
          status == 400 and 'file' in str(res.get('message', '')), f'{status} {res}')

    body, ctype = multipart_file('note.txt', b'hello world', 'text/plain')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('上传 txt 被拒绝（400）', status == 400)
    body, ctype = multipart_file('fake.png', b'not a real png file', 'image/png')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('伪造 MIME 的假 PNG 被拒绝（400）', status == 400)
    big = b'\x89PNG\r\n\x1a\n' + b'0' * (5 * 1024 * 1024 + 1024)
    body, ctype = multipart_file('big.png', big, 'image/png')
    status, res = request('POST', '/upload', token=token, raw=body, content_type=ctype)
    check('超过 5MB 的图片被拒绝（413）且提示 5MB',
          status == 413 and '5MB' in str(res.get('message', '')), f'{status} {res}')
    body, ctype = multipart_file('nosecurity.png', png, 'image/png')
    status, res = request('POST', '/upload', raw=body, content_type=ctype)
    check('无 Token 上传返回 401', status == 401)

    # 12. 导出 / 导入 / 清理
    status, res = request('GET', '/admin/data/export', token=token)
    exported = res['data']
    check('导出 JSON 为数组且含 11 家店铺（10 示例 + 1 测试）',
          status == 200 and isinstance(exported, list) and len(exported) == 11
          and any(s['name'] == '一食堂黄焖鸡' for s in exported) and 'recommendedDishes' in exported[0])

    status, res = request('POST', '/admin/data/import', token=token,
                          body={'shops': [{'name': '导入测试店铺', 'category': '小吃', 'price': 9.9, 'rating': 3.9, 'status': 'published'}]})
    check('导入新店铺 created=1', status == 200 and res['data']['created'] == 1, str(res))
    status, res = request('POST', '/admin/data/import', token=token,
                          body={'shops': [{'name': '导入测试店铺', 'category': '小吃', 'price': 11, 'rating': 4.1, 'status': 'published'}]})
    check('同名导入覆盖 updated=1', status == 200 and res['data']['updated'] == 1, str(res))
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('导入测试店铺'))
    check('导入的店铺公开可见', status == 200 and res['data']['total'] == 1 and res['data']['list'][0]['price'] == 11)

    # 清理
    status, res = request('GET', '/shops?keyword=' + urllib.parse.quote('导入测试店铺'))
    for shop in res['data']['list']:
        request('DELETE', f"/admin/shops/{shop['id']}", token=token)
    status, res = request('DELETE', f'/admin/shops/{sid}', token=token)
    check('删除店铺成功', status == 200 and res['data']['deleted'] is True)
    status, res = request('GET', f'/admin/shops/{sid}', token=token)
    check('删除后管理端详情 404', status == 404)

    # 13. 修改密码（改后改回）
    status, res = request('POST', '/auth/change-password', token=token, body={'oldPassword': 'wrong', 'newPassword': 'NewPass@123456'})
    check('修改密码原密码错误返回 400', status == 400)
    status, res = request('POST', '/auth/change-password', token=token, body={'oldPassword': ADMIN_PASS, 'newPassword': 'short'})
    check('修改密码新密码不合规返回 400', status == 400)
    status, res = request('POST', '/auth/change-password', token=token, body={'oldPassword': ADMIN_PASS, 'newPassword': 'NewPass@123456'})
    check('修改密码成功', status == 200 and res['data']['changed'] is True)
    status, res = request('POST', '/auth/login', body={'username': ADMIN_USER, 'password': 'NewPass@123456'})
    check('新密码可登录', status == 200 and res['data']['token'])
    token2 = res['data']['token']
    status, res = request('POST', '/auth/change-password', token=token2, body={'oldPassword': 'NewPass@123456', 'newPassword': ADMIN_PASS})
    check('恢复原密码成功', status == 200)
    status, res = request('POST', '/auth/login', body={'username': ADMIN_USER, 'password': ADMIN_PASS})
    check('原密码重新登录成功', status == 200)

    # 14. Swagger
    status, page = request('GET', BASE + '/api/docs')
    check('Swagger UI（/api/docs）可访问', status == 200 and b'Swagger UI' in page)
    status, page = request('GET', BASE + '/docs')
    check('旧 /docs 地址重定向到 /api/docs', status == 200 and b'Swagger UI' in page)
    status, doc = request('GET', BASE + '/api/docs-json')
    check('OpenAPI JSON 含管理员接口且配置 Bearer', status == 200 and '/api/admin/shops' in doc['paths']
          and any(s.get('scheme') == 'bearer' for s in doc['components']['securitySchemes'].values()))
    check('Swagger 含登录、分类、店铺、上传、数据概览说明',
          all('/api/' + path in doc['paths'] for path in ['auth/login', 'categories', 'shops', 'upload', 'admin/dashboard']))

    print(f'\nALL {passed} CHECKS PASSED')


if __name__ == '__main__':
    main()
