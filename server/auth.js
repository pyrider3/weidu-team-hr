import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'weidu_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getCookiePath() {
  const base = (process.env.BASE_PATH || '').replace(/\/+$/, '');
  return base || '/';
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${key}`;
}

export function verifyPassword(password, storedHash) {
  if (typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
    .run(token, userId, expires.toISOString(), now.toISOString());
  return { token, expiresAt: expires.toISOString() };
}

export function setSessionCookie(res, token) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    `Path=${getCookiePath()}`,
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (process.env.COOKIE_SECURE === 'true') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    `Path=${getCookiePath()}`,
    'SameSite=Lax',
    'Max-Age=0'
  ];
  if (process.env.COOKIE_SECURE === 'true') {
    parts.push('Secure');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

const failedLoginBuckets = new Map();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 20;

export function checkLoginRateLimit(key) {
  const now = Date.now();
  const history = (failedLoginBuckets.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  failedLoginBuckets.set(key, history);
  return history.length < MAX_FAILURES;
}

export function recordLoginFailure(key) {
  const now = Date.now();
  const history = (failedLoginBuckets.get(key) || []).filter((ts) => now - ts < WINDOW_MS);
  history.push(now);
  failedLoginBuckets.set(key, history);
}

export function clearLoginFailures(key) {
  failedLoginBuckets.delete(key);
}

export function resolveAuthUser(db, req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const row = db.prepare(`
    SELECT
      s.token AS session_token,
      s.expires_at AS session_expires_at,
      u.id AS id,
      u.username AS username,
      u.role AS role,
      u.employee_id AS employee_id,
      u.is_active AS is_active
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);

  if (!row) return null;
  if (!row.is_active || Date.parse(row.session_expires_at) <= Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    employeeId: row.employee_id,
    sessionToken: row.session_token
  };
}

export function requireAuth(db) {
  return (req, res, next) => {
    const user = resolveAuthUser(db, req);
    if (!user) {
      res.status(401).json({ error: '请先登录维度团队系统' });
      return;
    }
    req.user = user;
    next();
  };
}

export function requireAdmin(db) {
  return (req, res, next) => {
    const user = resolveAuthUser(db, req);
    if (!user) {
      res.status(401).json({ error: '请先登录维度团队系统' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: '仅管理员可执行此操作' });
      return;
    }
    req.user = user;
    next();
  };
}
