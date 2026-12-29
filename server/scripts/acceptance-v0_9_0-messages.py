#!/usr/bin/env python3
"""校园食集（Campus Eats） v0.9.0 功能聚合与消息提醒验收脚本（37 项）。

用法：
  cd server
  PATH=/usr/lib/postgresql/16/bin:$PATH DB_HOST=127.0.0.1 DB_PORT=5432 DB_USER=postgres \
  DB_PASSWORD=postgres DB_NAME=campus_food_v090_msg API_BASE=http://127.0.0.1:3200 \
  python3 scripts/acceptance-v0_9_0-messages.py
"""
import http.client
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

ROOT = pathlib.Path(__file__).resolve().parents[2]
SERVER_ROOT = ROOT / 'server'
BASE_URL = os.environ.get('API_BASE', '').rstrip('/')
API = BASE_URL + '/api'
if not BASE_URL:
    print('缺少 API_BASE 环境变量（例如 http://127.0.0.1:3200）')
    sys.exit(2)

DB_HOST = os.environ.get('DB_HOST', '127.0.0.1')
DB_PORT = os.environ.get('DB_PORT', '5432')
DB_USER = os.environ.get('DB_USER', 'postgres')
DB_PASSWORD = os.environ.get('DB_PASSWORD', 'postgres')
DB_NAME = os.environ.get('DB_NAME', 'campus_food_v090_msg')
PASSWORD = 'CampusV090MsgTest!'
PREFIX = f'{int(time.time() * 1000) % 1000000}{uuid.uuid4().hex[:4]}'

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


def psql(sql, db=None):
    env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    path = os.environ.get('PATH', '')
    if '/usr/lib/postgresql/16/bin' not in path:
        env['PATH'] = '/usr/lib/postgresql/16/bin:' + path
    result = subprocess.run(
        ['psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', db or DB_NAME,
         '-v', 'ON_ERROR_STOP=1', '-At', '-q', '-c', sql],
        capture_output=True, text=True, env=env,
    )
    if result.returncode != 0:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def register(name, nickname=None):
    email = f'{name.lower()}{PREFIX}@campus.test'
    st, body = call('POST', '/auth/register', {
        'email': email,
        'password': PASSWORD,
        'nickname': nickname or f'测试{name}{PREFIX[-4:]}',
    })
    if not ok(st, body):
        raise RuntimeError(f'注册失败 {email}: {st} {body}')
    data = data_of(body)
    return {
        'email': email,
        'id': data['user']['id'],
        'nickname': data['user'].get('nickname') or nickname,
        'token': data['session']['accessToken'],
    }


def list_notifications(token, query=''):
    st, body = call('GET', '/notifications' + query, token=token)
    return st, body, (data_of(body).get('list') or [])


def unread_count(token):
    st, body = call('GET', '/notifications/unread-count', token=token)
    return st, body, data_of(body)


def run_cmd(cmd, cwd, extra_env=None):
    env = dict(os.environ)
    if extra_env:
        env.update(extra_env)
    result = subprocess.run(cmd, cwd=cwd, shell=True, capture_output=True, text=True, env=env)
    return result.returncode == 0, (result.stdout + '\n' + result.stderr)[-800:]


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
                    if key == 'localhost' and rel.startswith('admin/dist/assets/index-') and rel.endswith('.js'):
                        continue
                    hits[key].append(rel)
    return hits


def read_sse_until(host, port, path, event_name, trigger=None, timeout=10):
    conn = http.client.HTTPConnection(host, port, timeout=timeout + 3)
    conn.request('GET', path)
    resp = conn.getresponse()
    if resp.status != 200:
        conn.close()
        return resp.status, None
    ev = None
    data = None
    fired = False
    start = time.time()
    try:
        while time.time() - start < timeout:
            raw = resp.readline()
            if not raw:
                break
            line = raw.decode('utf-8', 'ignore').strip()
            if line.startswith('event:'):
                ev = line.split(':', 1)[1].strip()
            elif line.startswith('data:'):
                data = line.split(':', 1)[1].strip()
            elif line == '' and ev:
                payload = {}
                try:
                    payload = json.loads(data or '{}')
                except Exception:
                    payload = {}
                if ev == 'connected' and trigger and not fired:
                    fired = True
                    trigger()
                if ev == event_name:
                    conn.close()
                    return 200, payload
                ev = None
                data = None
    finally:
        try:
            conn.close()
        except Exception:
            pass
    return 200, None


def main():
    ts = PREFIX
    admin = register('admin', f'验收管理员{ts[-4:]}')
    psql(f"UPDATE profiles SET role = 'admin' WHERE id = '{admin['id']}';")
    a = register('usera', f'验收甲{ts[-4:]}')
    b = register('userb', f'验收乙{ts[-4:]}')
    c = register('userc', f'验收丙{ts[-4:]}')
    ta, tb, tc, tadmin = a['token'], b['token'], c['token'], admin['token']

    # 准备一个会话（用于游客 / 越权 / sender_id 测试）
    st, conv_body = call('POST', '/conversations', {'userId': b['id']}, ta)
    conv_id = data_of(conv_body).get('id') if ok(st, conv_body) else None
    if not conv_id:
        st, conv_body = call('POST', '/conversations', {'recipientId': b['id']}, ta)
        conv_id = data_of(conv_body).get('id')

    # ── 1. 游客不能发送私信 ──
    st, body = call('POST', f'/conversations/{conv_id}/messages', {'content': '游客消息'}) if conv_id else (400, {})
    st2, body2 = call('POST', '/conversations', {'userId': b['id']})
    check(1, '游客不能发送私信（401）', st == 401 and st2 == 401, f'{st} {st2} {msg_of(body)}')

    # ── 2. 游客不能查看个人通知 ──
    st, body = call('GET', '/notifications')
    st2, body2 = call('GET', '/notifications/unread-count')
    st3, body3 = call('GET', '/notification-settings')
    check(2, '游客不能查看个人通知 / 未读数 / 通知设置（401）',
          st == 401 and st2 == 401 and st3 == 401, f'{st}/{st2}/{st3}')

    # ── 准备互动：A 发帖 ──
    st, post_body = call('POST', '/posts', {
        'title': f'验收帖子{ts[-6:]}',
        'content': '用于验收评论、点赞、回复、重复事件通知的帖子内容。',
    }, ta)
    post_id = data_of(post_body).get('id')
    if not post_id:
        raise RuntimeError(f'创建帖子失败：{st} {post_body}')

    # ── 4. 评论后生成通知 ──
    st, comment_body = call('POST', f'/posts/{post_id}/comments', {'content': '第一条验收评论'}, tb)
    comment_id = data_of(comment_body).get('id')
    st_n, body_n, items_a = list_notifications(ta)
    comment_notifs = [x for x in items_a if x.get('type') == 'comment' and x.get('relatedId') == post_id]
    check(4, '评论后生成通知（type=comment，关联帖子）',
          st == 200 and ok(st, comment_body) and bool(comment_notifs),
          f'{st} {msg_of(comment_body)} {len(comment_notifs)}')

    # ── 5. 点赞后生成通知 ──
    st, like_body = call('POST', f'/posts/{post_id}/like', None, tb)
    st_n, body_n, items_a = list_notifications(ta)
    like_notifs = [x for x in items_a if x.get('type') == 'like' and x.get('relatedId') == post_id]
    check(5, '点赞后生成通知（type=like，关联帖子）', ok(st, like_body) and bool(like_notifs),
          f'{st} {msg_of(like_body)} {len(like_notifs)}')

    # ── 3. 登录后显示自己的通知 ──
    st_n, body_n, items_a = list_notifications(ta)
    st_b, body_b, items_b = list_notifications(tb)
    own_only = all(x.get('userId') == a['id'] for x in items_a)
    b_has_none = all(x.get('userId') == b['id'] for x in items_b)
    check(3, '登录后显示自己的通知（仅本人通知，含评论 / 点赞）',
          st_n == 200 and ok(st_n, body_n) and len(items_a) >= 2 and own_only and b_has_none,
          f'{st_n} total={len(items_a)} own={own_only}')

    # ── 6. 回复后生成通知 ──
    st, reply_body = call('POST', f'/posts/{post_id}/comments', {
        'content': '回复乙的评论',
        'parentId': comment_id,
    }, ta)
    st_b, body_b, items_b = list_notifications(tb)
    reply_notifs = [x for x in items_b if x.get('type') == 'reply' and x.get('relatedId') == post_id]
    check(6, '回复后生成通知（type=reply，通知被回复者）',
          ok(st, reply_body) and bool(reply_notifs), f'{st} {msg_of(reply_body)} {len(reply_notifs)}')

    # ── 7. 关注后生成通知 ──
    st, follow_body = call('POST', f"/users/{a['id']}/follow", None, tb)
    st_a, body_a, items_a = list_notifications(ta)
    follow_notifs = [x for x in items_a if x.get('type') == 'follow' and x.get('relatedUuid') == b['id']]
    check(7, '关注后生成通知（type=follow，关联关注者）',
          ok(st, follow_body) and bool(follow_notifs), f'{st} {msg_of(follow_body)} {len(follow_notifs)}')

    # ── 8. 商家认领结果生成通知 ──
    shop_id = int(psql(
        "SELECT id FROM shops WHERE status = 'published' AND id NOT IN "
        "(SELECT shop_id FROM shop_claims WHERE status = 'approved') ORDER BY id LIMIT 1;"
    ))
    st, claim_body = call('POST', '/shop-claims', {
        'shopId': shop_id,
        'contact': 'wechat_acceptance_test',
        'reason': '验收脚本提交的商家认领申请',
    }, ta)
    claim_id = data_of(claim_body).get('id')
    st_ap, ap_body = call('PATCH', f'/admin/shop-claims/{claim_id}/approve', None, tadmin) if claim_id else (500, {})
    st_c, body_c, items_a = list_notifications(ta, '?type=merchant_claim&pageSize=50')
    claim_notifs = [x for x in items_a if x.get('type') == 'merchant_claim' and x.get('relatedId') == claim_id]
    check(8, '商家认领结果生成通知（type=merchant_claim，关联认领记录）',
          ok(st, claim_body) and ok(st_ap, ap_body) and bool(claim_notifs),
          f'claim={st} approve={st_ap} {msg_of(ap_body)}')

    # 生成评价审核通知，供点击跳转测试
    st_rt, rt_body = call('POST', f'/shops/{shop_id}/ratings', {'score': 4, 'review': '验收评价'}, tb)
    rating_id = None
    if ok(st_rt, rt_body):
        rating_id = data_of(rt_body).get('id') or data_of(rt_body).get('rating', {}).get('id')
    if rating_id:
        call('PATCH', f'/admin/ratings/{rating_id}/hide', {'reason': '验收测试隐藏评价'}, tadmin)

    # ── 9. 点击通知跳转到对应内容 ──
    st_a, body_a, items_a = list_notifications(ta, '?pageSize=50')
    comment_item = next((x for x in items_a if x.get('type') == 'comment' and x.get('relatedId') == post_id), None)
    claim_item = next((x for x in items_a if x.get('type') == 'merchant_claim'), None)
    st_b, body_b, items_b = list_notifications(tb, '?pageSize=50')
    rating_item = next((x for x in items_b if x.get('type') == 'rating_review' and x.get('relatedId') == rating_id), None)
    msg_src = (ROOT / 'app' / 'src' / 'pages' / 'messages' / 'index.vue').read_text(encoding='utf-8')
    routes_ok = all(part in msg_src for part in [
        '/pages/community/detail?id=',
        '/pages/detail/detail?id=',
        '/pages/my-ratings/index?id=',
        '/pages/shop-claims/index?claimId=',
    ])
    check(9, '点击通知可跳转对应帖子 / 店铺 / 评价 / 认领记录',
          bool(comment_item and comment_item.get('relatedType') == 'post')
          and bool(claim_item and claim_item.get('relatedType') == 'shop_claim' and claim_item.get('extra', {}).get('shopId'))
          and bool(rating_item and rating_item.get('relatedType') == 'shop_rating')
          and routes_ok,
          f'comment={bool(comment_item)} claim={bool(claim_item)} rating={bool(rating_item)} routes={routes_ok}')

    # ── 12. 未读数量正确（先记录） ──
    st_u, u_body, u_data = unread_count(ta)
    _, _, items_a = list_notifications(ta, '?pageSize=50')
    unread_from_list = sum(1 for x in items_a if not x.get('isRead'))
    check(12, '未读数量正确（与未读通知条数一致）',
          ok(st_u, u_body) and u_data.get('unreadCount') == unread_from_list and unread_from_list > 0,
          f"api={u_data.get('unreadCount')} list={unread_from_list}")

    # ── 10. 单条通知可标记已读 ──
    target = next((x for x in items_a if not x.get('isRead')), None)
    st_m, m_body = call('PATCH', f"/notifications/{target['id']}/read", None, ta) if target else (500, {})
    st_u2, _, u_data2 = unread_count(ta)
    check(10, '单条通知可标记已读（未读数减 1）',
          target is not None and ok(st_m, m_body) and u_data2.get('unreadCount') == u_data.get('unreadCount') - 1,
          f"{st_m} {msg_of(m_body)} before={u_data.get('unreadCount')} after={u_data2.get('unreadCount')}")

    # ── 11. 全部通知可标记已读 ──
    st_all, all_body = call('PATCH', '/notifications/read-all', None, ta)
    st_u3, _, u_data3 = unread_count(ta)
    check(11, '全部通知可标记为已读（未读数归零）',
          ok(st_all, all_body) and u_data3.get('unreadCount') == 0,
          f"{st_all} {msg_of(all_body)} unread={u_data3.get('unreadCount')}")

    # ── 14. 用户只能查看自己的通知 ──
    own_id = next((x['id'] for x in list_notifications(ta, '?pageSize=50')[2]), None)
    st_other, other_body = call('PATCH', f'/notifications/{own_id}/read', None, tb) if own_id else (500, {})
    st_tb, _, tb_items = list_notifications(tb, '?pageSize=50')
    no_cross = all(x.get('userId') == b['id'] for x in tb_items) and not any(
        x.get('id') == own_id for x in tb_items
    )
    check(14, '用户只能查看 / 操作自己的通知',
          st_tb == 200 and no_cross and st_other == 404, f'{st_other} {msg_of(other_body)} cross_visible={not no_cross}')

    # ── 15. 用户只能查看自己参与的私信 ──
    st_c_list, _ = call('GET', '/conversations', token=tc)
    st_c_msgs, c_msgs_body = call('GET', f'/conversations/{conv_id}/messages', token=tc) if conv_id else (500, {})
    st_c_send, c_send_body = call('POST', f'/conversations/{conv_id}/messages', {'content': '越权消息'}, tc) if conv_id else (500, {})
    check(15, '用户只能查看自己参与的私信（非参与者不可读、不可发）',
          st_c_list == 200 and st_c_msgs in (403, 404) and st_c_send in (403, 404),
          f'list={st_c_list} msgs={st_c_msgs} send={st_c_send}')

    # ── 16. 前端传入 sender_id 被忽略 ──
    st_send, send_body = call('POST', f'/conversations/{conv_id}/messages', {
        'content': 'sender_id 应被忽略',
        'sender_id': b['id'],
        'senderId': b['id'],
    }, ta)
    sent = data_of(send_body)
    msg_id = sent.get('id')
    if not msg_id:
        _, list_msgs_body = call('GET', f'/conversations/{conv_id}/messages', token=ta)
        msgs = data_of(list_msgs_body).get('list') or []
        msg_id = msgs[-1]['id'] if msgs else None
        sent = msgs[-1] if msgs else {}
    check(16, '前端传入 sender_id 被忽略（由后端生成发送者）',
          ok(st_send, send_body) and sent.get('senderId') == a['id'],
          f"{st_send} senderId={sent.get('senderId')} expected={a['id']}")

    # ── 17. 禁言用户不能发送私信 ──
    st_mute, mute_body = call('PATCH', f"/admin/users/{b['id']}/mute", {'reason': '验收禁言测试'}, tadmin)
    st_muted_send, muted_body = call('POST', f'/conversations/{conv_id}/messages', {'content': '禁言后尝试发送'}, tb)
    check(17, '禁言用户不能发送私信（403）',
          ok(st_mute, mute_body) and st_muted_send == 403,
          f"mute={st_mute} send={st_muted_send} {msg_of(muted_body)}")
    call('PATCH', f"/admin/users/{b['id']}/unmute", {'reason': '验收解除禁言'}, tadmin)

    # ── 18. 封禁用户不能登录 ──
    banned = register('userban', f'验收封禁{ts[-4:]}')
    st_ban, ban_body = call('PATCH', f"/admin/users/{banned['id']}/ban", {'reason': '验收封禁测试'}, tadmin)
    st_login, login_body = call('POST', '/auth/login', {'email': banned['email'], 'password': PASSWORD})
    check(18, '封禁用户不能登录（403）',
          ok(st_ban, ban_body) and st_login == 403, f'{st_login} {msg_of(login_body)}')

    # ── 19. 关闭评论通知后不再接收（以及公告通知可关闭） ──
    st_off, off_body = call('PATCH', '/notification-settings', {'commentEnabled': False, 'announcementEnabled': False}, ta)
    st_p2, p2_body = call('POST', '/posts', {'title': f'关闭通知帖子{ts[-4:]}', 'content': '关闭评论通知后的测试帖子'}, ta)
    p2_id = data_of(p2_body).get('id')
    call('POST', f'/posts/{p2_id}/comments', {'content': '此评论不应生成通知'}, tc)
    _, _, a_notifs = list_notifications(ta, '?type=comment&pageSize=50')
    no_comment_for_p2 = not any(x.get('type') == 'comment' and x.get('relatedId') == p2_id for x in a_notifs)
    st_ann1, ann1_body = call('POST', '/admin/notifications/announcements', {
        'title': f'验收公告一{ts[-4:]}',
        'content': '关闭公告通知的用户不应收到这条公告。',
    }, tadmin)
    st_ann2, ann2_body = call('POST', '/admin/notifications/announcements', {
        'title': f'验收公告二{ts[-4:]}',
        'content': '这条公告用于验证关闭后不再接收。',
    }, tadmin)
    _, _, a_notifs2 = list_notifications(ta, '?type=announcement&pageSize=50')
    no_ann_for_a = not any(x.get('type') == 'announcement' for x in a_notifs2)
    _, _, c_notifs = list_notifications(tc, '?type=announcement&pageSize=50')
    c_has_ann = any(x.get('type') == 'announcement' for x in c_notifs)
    check(19, '关闭评论通知后不再接收（公告通知也可单独关闭）',
          ok(st_off, off_body) and ok(st_p2, p2_body) and ok(st_ann1, ann1_body) and ok(st_ann2, ann2_body)
          and no_comment_for_p2 and no_ann_for_a and c_has_ann,
          f'comment_off={no_comment_for_p2} ann_off={no_ann_for_a} c_has_ann={c_has_ann}')
    call('PATCH', '/notification-settings', {'commentEnabled': True}, ta)

    # ── 20. 系统通知不可关闭 ──
    st_sys, sys_body = call('PATCH', '/notification-settings', {'ratingReviewEnabled': False}, ta)
    st_sys2, sys_body2 = call('PATCH', '/notification-settings', {'accountPenaltyEnabled': False}, ta)
    st_all_off, _ = call('PATCH', '/notification-settings', {
        'commentEnabled': False,
        'likeEnabled': False,
        'replyEnabled': False,
        'followEnabled': False,
        'merchantClaimEnabled': False,
        'announcementEnabled': False,
    }, tc)
    st_pen, pen_body = call('PATCH', f"/admin/users/{c['id']}/mute", {'reason': '系统通知不可关闭测试'}, tadmin)
    _, _, c_notifs2 = list_notifications(tc, '?type=account_penalty&pageSize=50')
    penalty_created = any(x.get('type') == 'account_penalty' for x in c_notifs2)
    check(20, '系统通知不可关闭（评价审核 / 账号处罚始终开启）',
          st_sys == 400 and st_sys2 == 400 and st_all_off == 200 and ok(st_pen, pen_body) and penalty_created,
          f'{st_sys}/{st_sys2} all_off={st_all_off} penalty={penalty_created}')

    # ── 21. 实时接收新通知（SSE） ──
    e = register('ssee', f'实时甲{ts[-4:]}')
    f = register('ssef', f'实时乙{ts[-4:]}')
    st_ep, ep_body = call('POST', '/posts', {'title': f'实时帖子{ts[-4:]}', 'content': 'SSE 实时通知测试'}, e['token'])
    ep_id = data_of(ep_body).get('id')
    sse_payload = {}

    def trigger_comment():
        st_t, body_t = call('POST', f'/posts/{ep_id}/comments', {'content': 'SSE 触发评论'}, f['token'])
        sse_payload['status'] = st_t

    host_port = urllib.parse.urlparse(BASE_URL)
    status_sse, event_data = read_sse_until(
        host_port.hostname,
        host_port.port or (443 if host_port.scheme == 'https' else 80),
        f'/api/notifications/stream?token={urllib.parse.quote(e["token"])}',
        'notification',
        trigger=trigger_comment,
        timeout=10,
    )
    check(21, '实时接收新通知（SSE notification 事件）',
          status_sse == 200 and event_data and event_data.get('type') == 'comment'
          and event_data.get('relatedId') == ep_id,
          f'status={status_sse} event={event_data}')

    # ── 22. 重复事件不重复通知（已读后再次点赞不重复提醒） ──
    call('POST', f'/posts/{ep_id}/like', None, f['token'])
    e_items = list_notifications(e['token'], '?type=like&pageSize=50')[2]
    like_item = next((x for x in e_items if x.get('type') == 'like' and x.get('relatedId') == ep_id), None)
    if like_item:
        call('PATCH', f"/notifications/{like_item['id']}/read", None, e['token'])
    call('DELETE', f'/posts/{ep_id}/like', None, f['token'])
    call('POST', f'/posts/{ep_id}/like', None, f['token'])
    call('PATCH', '/notifications/read-all', None, e['token'])
    _, _, e_unread = unread_count(e['token'])
    e_items2 = list_notifications(e['token'], '?type=like&pageSize=50')[2]
    like_items2 = [x for x in e_items2 if x.get('type') == 'like' and x.get('relatedId') == ep_id]
    # 关注重复事件同样幂等
    call('POST', f"/users/{e['id']}/follow", None, f['token'])
    call('POST', f"/users/{e['id']}/follow", None, f['token'])
    e_items3 = list_notifications(e['token'], '?type=follow&pageSize=50')[2]
    follow_items3 = [x for x in e_items3 if x.get('type') == 'follow' and x.get('relatedUuid') == f['id']]
    check(22, '重复事件不重复通知（点赞 / 关注幂等，已读不重复提醒）',
          len(like_items2) == 1 and len(follow_items3) == 1 and e_unread.get('unreadCount') == 0,
          f'like={len(like_items2)} follow={len(follow_items3)} unread={e_unread.get("unreadCount")}')

    # ── 13. 超过 99 显示 99+ ──
    big = register('bigcount', f'大角标{ts[-4:]}')
    values = []
    for i in range(105):
        values.append(f"('{big['id']}', 'comment', '数量测试{i}', '未读角标测试', FALSE, 'bulk:{ts}:{i}')")
    psql(
        "INSERT INTO notifications (user_id, type, title, content, is_read, event_key) VALUES "
        + ','.join(values)
        + " ON CONFLICT DO NOTHING;"
    )
    st_big, big_body, big_data = unread_count(big['token'])
    tabbar_src = (ROOT / 'app' / 'src' / 'components' / 'cf-tabbar' / 'cf-tabbar.vue').read_text(encoding='utf-8')
    check(13, '未读数超过 99 显示 99+（服务端返回 >99，底部导航按 99+ 渲染）',
          ok(st_big, big_body) and big_data.get('unreadCount', 0) > 99
          and "99+" in tabbar_src and "> 99" in tabbar_src,
          f"count={big_data.get('unreadCount')}")

    # ── 23. 网络断开后自动重连 ──
    rt_src = (ROOT / 'app' / 'src' / 'utils' / 'realtime.js').read_text(encoding='utf-8')
    reconnect_ok = all(part in rt_src for part in [
        'EventSource',
        'onerror',
        'scheduleReconnect',
        'reconnectAttempts',
        'visibilitychange',
        'startPolling',
    ])
    check(23, '网络断开后自动重连（SSE 断线指数退避重连 + 轮询降级）', reconnect_ok)

    # ── 24. 管理员不能查看私信 ──
    secret = f'绝密私信内容-{ts}'
    st_secret, secret_body = call('POST', f'/conversations/{conv_id}/messages', {'content': secret}, ta)
    secret_msg_id = data_of(secret_body).get('id')
    st_rep, rep_body = call('POST', '/reports', {
        'targetType': 'message',
        'targetId': secret_msg_id,
        'reason': '验收私信举报测试',
    }, tb) if secret_msg_id else (500, {})
    st_admin_reports, reports_body = call('GET', '/admin/reports?targetType=message&pageSize=50', token=tadmin)
    st_admin_conv, admin_conv_body = call('GET', '/admin/conversations', token=tadmin)
    reports_raw = json.dumps(reports_body, ensure_ascii=False)
    check(24, '管理员不能查看普通用户私信（举报记录不含私信正文，管理端无私信会话接口）',
          ok(st_secret, secret_body) and ok(st_rep, rep_body) and ok(st_admin_reports, reports_body)
          and secret not in reports_raw and st_admin_conv in (403, 404),
          f'secret_leaked={secret in reports_raw} admin_conv={st_admin_conv}')

    # ── 25. 普通用户不能访问管理接口（管理员可访问管理功能） ──
    normal_statuses = [
        call('GET', '/admin/notifications', token=ta)[0],
        call('POST', '/admin/notifications/announcements', {'title': '越权', 'content': '越权'}, ta)[0],
        call('GET', '/admin/users', token=ta)[0],
        call('GET', '/admin/reports', token=ta)[0],
        call('GET', '/admin/ratings', token=ta)[0],
        call('GET', '/admin/posts', token=ta)[0],
        call('GET', '/admin/shop-claims', token=ta)[0],
        call('GET', '/admin/rankings', token=ta)[0],
    ]
    admin_statuses = [
        call('GET', '/admin/notifications', token=tadmin)[0],
        call('GET', '/admin/notifications/announcements', token=tadmin)[0],
        call('GET', '/admin/users', token=tadmin)[0],
        call('GET', '/admin/reports', token=tadmin)[0],
        call('GET', '/admin/ratings', token=tadmin)[0],
        call('GET', '/admin/posts', token=tadmin)[0],
        call('GET', '/admin/shop-claims', token=tadmin)[0],
        call('GET', '/admin/rankings', token=tadmin)[0],
    ]
    check(25, '普通用户不能访问管理接口（403），管理员可访问公告 / 通知记录 / 举报 / 评价 / 帖子 / 认领 / 榜单 / 用户',
          all(code == 403 for code in normal_statuses) and all(code == 200 for code in admin_statuses),
          f'normal={normal_statuses} admin={admin_statuses}')

    # ── 26. 检查 RLS ──
    rls_result = subprocess.run(
        ['python3', str(SERVER_ROOT / 'scripts' / 'rls-v0_9_0-messages-test.py')],
        cwd=str(SERVER_ROOT),
        capture_output=True,
        text=True,
        env=dict(os.environ, DB_HOST=DB_HOST, DB_PORT=str(DB_PORT), DB_USER=DB_USER, DB_PASSWORD=DB_PASSWORD),
    )
    check(26, '检查 RLS（通知 / 通知设置 / 公告 / 私信策略验证脚本通过）',
          rls_result.returncode == 0, (rls_result.stdout + rls_result.stderr)[-300:])

    # ── 27. 检查现有数据（迁移前备份 + 迁移不改变现有数据行数） ──
    tables = ['shops', 'categories', 'rankings', 'ranking_items', 'posts', 'post_comments', 'shop_ratings', 'profiles', 'conversations', 'messages', 'notifications']
    before = {t: int(psql(f'SELECT COUNT(*) FROM {t};')) for t in tables}
    backup_path = pathlib.Path('/tmp') / f'campus_food_v090_msg_backup_{ts}.dump'
    dump_env = dict(os.environ, PGPASSWORD=DB_PASSWORD)
    dump_env['PATH'] = '/usr/lib/postgresql/16/bin:' + dump_env.get('PATH', '')
    dump = subprocess.run(
        ['pg_dump', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-Fc', '-f', str(backup_path), DB_NAME],
        capture_output=True, text=True, env=dump_env,
    )
    migration = subprocess.run(
        ['psql', '-h', DB_HOST, '-p', str(DB_PORT), '-U', DB_USER, '-d', DB_NAME,
         '-v', 'ON_ERROR_STOP=1', '-q', '-f', str(SERVER_ROOT / 'sql' / 'migrations' / '20261229_v0_9_0_notifications_realtime.sql')],
        capture_output=True, text=True, env=dump_env,
    )
    after = {t: int(psql(f'SELECT COUNT(*) FROM {t};')) for t in tables}
    try:
        backup_path.unlink()
    except Exception:
        pass
    check(27, '检查现有数据（迁移前备份成功，迁移前后现有数据行数一致）',
          dump.returncode == 0 and migration.returncode == 0 and before == after,
          f'dump={dump.returncode} migration={migration.returncode} diff={ {k: (before[k], after[k]) for k in tables if before[k] != after[k]} }')

    # ── 28-31. 红线扫描 ──
    hits = scan_forbidden()
    check(28, '检查 web-view（源码与构建产物无 <web-view>）', not hits['web-view'], str(hits['web-view'][:5]))
    check(29, '检查 127.0.0.1（无硬编码本地地址）', not hits['127.0.0.1'], str(hits['127.0.0.1'][:5]))
    check(30, '检查 localhost（无硬编码本地地址；第三方库字符串除外）', not hits['localhost'], str(hits['localhost'][:5]))
    check(31, '检查 41485（未使用调试端口）', not hits['41485'], str(hits['41485'][:5]))

    # ── 32-34. 三端构建 ──
    b32, o32 = run_cmd('npm run build', str(SERVER_ROOT))
    check(32, '执行后端构建', b32, o32[-300:])
    prod_env = {
        'VITE_API_BASE_URL': 'https://campus-food-map-api-production.up.railway.app/api',
        'VITE_USER_APP_URL': 'https://campus-food-map-h5.pages.dev',
    }
    b33, o33 = run_cmd('npm run build', str(ROOT / 'admin'), prod_env)
    check(33, '执行管理后台构建', b33, o33[-300:])
    b34, o34 = run_cmd('npm run build:h5', str(ROOT / 'app'), prod_env)
    check(34, '执行前端构建（H5）', b34, o34[-300:])

    # ── 35-37. 健康检查与接口冒烟 ──
    st_h, h_body = call('GET', '/health', root=True)
    st_h2, h_body2 = call('GET', '/health')
    check(35, '检查 /health 与 /api/health',
          st_h == 200 and h_body.get('status') == 'ok' and st_h2 == 200 and ok(st_h2, h_body2),
          f'{st_h}/{st_h2}')

    st_n_guest, _ = call('GET', '/notifications')
    st_n_auth, body_auth, _ = list_notifications(ta, '?pageSize=5')
    check(36, '检查 /api/notifications（未登录 401，登录 200 且返回 {code,message,data}）',
          st_n_guest == 401 and st_n_auth == 200 and ok(st_n_auth, body_auth)
          and all(k in body_auth for k in ('code', 'message', 'data')),
          f'guest={st_n_guest} auth={st_n_auth}')

    st_c_guest, _ = call('GET', '/conversations')
    st_c_a, c_a_body = call('GET', '/conversations', token=ta)
    st_c_ab, c_ab_body = call('GET', f'/conversations/{conv_id}/messages', token=ta)
    check(37, '检查 /api/conversations（未登录 401，登录会话列表与会话消息 200）',
          st_c_guest == 401 and st_c_a == 200 and ok(st_c_a, c_a_body) and st_c_ab == 200 and ok(st_c_ab, c_ab_body),
          f'guest={st_c_guest} list={st_c_a} msgs={st_c_ab}')

    print(f'\n验收结果：通过 {passed} 项，失败 {failed} 项')
    if failures:
        print('\n失败明细：')
        for item in failures:
            print(' -', item)
        sys.exit(1)


if __name__ == '__main__':
    main()
