import express from 'express';
import { z } from 'zod';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  clearSessionCookie,
  createSession,
  hashPassword,
  recordLoginFailure,
  requireAuth,
  resolveAuthUser,
  setSessionCookie,
  verifyPassword
} from '../auth.js';
import { serializeEmployee } from '../serializers.js';

const loginSchema = z.object({
  username: z.string().trim().min(1, '请输入手机号或管理员账号').max(64),
  password: z.string().min(1, '请输入密码').max(128)
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码'),
  newPassword: z.string().min(6, '新密码至少需要 6 个字符').max(128)
});

export function createAuthRouter(db) {
  const router = express.Router();

  router.post('/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '登录参数有误' });
      return;
    }

    const { username, password } = parsed.data;
    const rateKey = `${req.ip || 'local'}:${username}`;
    if (!checkLoginRateLimit(rateKey)) {
      res.status(429).json({ error: '登录失败次数过多，请 15 分钟后再试' });
      return;
    }

    const userRow = db.prepare(`
      SELECT id, username, password_hash, role, employee_id, is_active
      FROM users
      WHERE username = ?
    `).get(username);

    if (!userRow || !verifyPassword(password, userRow.password_hash)) {
      recordLoginFailure(rateKey);
      res.status(401).json({ error: '账号或密码不正确' });
      return;
    }

    if (!userRow.is_active) {
      res.status(403).json({ error: '该账号已被停用，请联系管理员' });
      return;
    }

    clearLoginFailures(rateKey);
    const { token } = createSession(db, userRow.id);
    setSessionCookie(res, token);

    const empRow = userRow.employee_id
      ? db.prepare(`SELECT * FROM employees WHERE id = ?`).get(userRow.employee_id)
      : null;

    res.json({
      user: {
        id: userRow.id,
        username: userRow.username,
        role: userRow.role,
        employeeId: userRow.employee_id
      },
      employee: serializeEmployee(empRow)
    });
  });

  router.post('/logout', (req, res) => {
    const user = resolveAuthUser(db, req);
    if (user?.sessionToken) {
      db.prepare(`DELETE FROM sessions WHERE token = ?`).run(user.sessionToken);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', (req, res) => {
    const user = resolveAuthUser(db, req);
    if (!user) {
      res.status(401).json({ error: '未登录' });
      return;
    }
    const empRow = user.employeeId
      ? db.prepare(`SELECT * FROM employees WHERE id = ?`).get(user.employeeId)
      : null;
    res.json({
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        employeeId: user.employeeId
      },
      employee: serializeEmployee(empRow)
    });
  });

  router.post('/change-password', requireAuth(db), (req, res) => {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '参数有误' });
      return;
    }
    const row = db.prepare(`SELECT id, password_hash FROM users WHERE id = ?`).get(req.user.id);
    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      res.status(400).json({ error: '当前密码不正确' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(hashPassword(parsed.data.newPassword), nowIso, req.user.id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token != ?`)
      .run(req.user.id, req.user.sessionToken);
    res.json({ ok: true });
  });

  return router;
}
