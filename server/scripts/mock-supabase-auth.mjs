#!/usr/bin/env node
/**
 * 本地开发 / 自动化测试用的 Supabase Auth（GoTrue）最小模拟服务。
 * 仅实现后端 v0.6 用到的接口：signup / token(password, refresh_token) / logout / user / jwks。
 * 生产环境不会使用本脚本：正式环境由 SUPABASE_URL 指向真实 Supabase 项目。
 */
import { createHmac, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_SUPABASE_PORT || process.env.PORT || 54321);
const HOST = process.env.MOCK_SUPABASE_HOST || '127.0.0.1';
const JWT_SECRET = process.env.SUPABASE_JWT_SECRET || '';

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('缺少 SUPABASE_JWT_SECRET（至少 32 位），请通过环境变量注入测试密钥');
  process.exit(2);
}

const users = new Map(); // email -> { id, email, password, user_metadata }
const refreshTokens = new Map(); // refresh_token -> userId
const revokedAccess = new Set();

function b64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signJwt(user) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(
    JSON.stringify({
      aud: 'authenticated',
      exp: now + 3600,
      iat: now,
      sub: user.id,
      email: user.email,
      role: 'authenticated',
      user_metadata: user.user_metadata || {},
      app_metadata: { provider: 'email' },
    }),
  );
  const signature = createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${payload}.${signature}`;
}

function issueSession(user) {
  const accessToken = signJwt(user);
  const refreshToken = `rt_${randomUUID().replace(/-/g, '')}`;
  refreshTokens.set(refreshToken, user.id);
  const expiresIn = 3600;
  return {
    access_token: accessToken,
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    refresh_token: refreshToken,
    user: publicUser(user),
  };
}

function publicUser(user) {
  return {
    id: user.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: user.email,
    email_confirmed_at: new Date().toISOString(),
    user_metadata: user.user_metadata || {},
    created_at: new Date().toISOString(),
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
  });
}

function send(res, status, body) {
  if (status === 204) {
    res.writeHead(204);
    res.end();
    return;
  }
  const payload = JSON.stringify(body ?? {});
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(payload);
}

function getUserFromAuth(req) {
  const header = String(req.headers.authorization || '');
  const matched = /^Bearer\s+(.+)$/i.exec(header.trim());
  const token = matched ? matched[1].trim() : '';
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (!payload?.sub || revokedAccess.has(token)) return null;
    for (const user of users.values()) {
      if (user.id === payload.sub) return { user, token };
    }
  } catch {
    return null;
  }
  return null;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const path = url.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (method === 'GET' && path === '/auth/v1/.well-known/jwks.json') {
      send(res, 200, { keys: [] });
      return;
    }

    if (method === 'POST' && path === '/auth/v1/signup') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !email.includes('@') || password.length < 6) {
        send(res, 400, { error_code: 'validation_failed', msg: 'Invalid email or password' });
        return;
      }
      if (users.has(email)) {
        send(res, 400, { error_code: 'user_already_exists', msg: 'User already registered' });
        return;
      }
      const user = {
        id: randomUUID(),
        email,
        password,
        user_metadata: {
          nickname: String(body?.data?.nickname || ''),
          avatar_url: String(body?.data?.avatar_url || ''),
        },
      };
      users.set(email, user);
      send(res, 200, issueSession(user));
      return;
    }

    if (method === 'POST' && path === '/auth/v1/token') {
      const grant = url.searchParams.get('grant_type');
      const body = await readBody(req);
      if (grant === 'password') {
        const email = String(body.email || '').trim().toLowerCase();
        const user = users.get(email);
        if (!user || user.password !== body.password) {
          send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
          return;
        }
        send(res, 200, issueSession(user));
        return;
      }
      if (grant === 'refresh_token') {
        const refreshToken = String(body.refresh_token || '');
        const userId = refreshTokens.get(refreshToken);
        if (!userId) {
          send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
          return;
        }
        refreshTokens.delete(refreshToken);
        const user = Array.from(users.values()).find((item) => item.id === userId);
        if (!user) {
          send(res, 400, { error: 'invalid_grant', error_description: 'Invalid Refresh Token' });
          return;
        }
        send(res, 200, issueSession(user));
        return;
      }
      send(res, 400, { error: 'unsupported_grant_type', msg: 'Unsupported grant type' });
      return;
    }

    if (method === 'POST' && path === '/auth/v1/logout') {
      const auth = getUserFromAuth(req);
      if (!auth) {
        send(res, 401, { msg: 'Invalid token' });
        return;
      }
      revokedAccess.add(auth.token);
      for (const [token, userId] of refreshTokens) {
        if (userId === auth.user.id) refreshTokens.delete(token);
      }
      send(res, 204);
      return;
    }

    if (method === 'GET' && path === '/auth/v1/user') {
      const auth = getUserFromAuth(req);
      if (!auth) {
        send(res, 401, { msg: 'Invalid token' });
        return;
      }
      send(res, 200, publicUser(auth.user));
      return;
    }

    if (method === 'PUT' && path === '/auth/v1/user') {
      const auth = getUserFromAuth(req);
      if (!auth) {
        send(res, 401, { msg: 'Invalid token' });
        return;
      }
      const body = await readBody(req);
      if (body.password) auth.user.password = String(body.password);
      if (body.data && typeof body.data === 'object') {
        auth.user.user_metadata = { ...auth.user.user_metadata, ...body.data };
      }
      send(res, 200, publicUser(auth.user));
      return;
    }

    send(res, 404, { msg: 'Not found' });
  } catch (error) {
    send(res, 500, { msg: String(error?.message || error) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[mock-supabase-auth] listening on http://${HOST}:${PORT}`);
});
