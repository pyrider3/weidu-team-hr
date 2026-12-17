import express from 'express';
import { z } from 'zod';
import { createSession, hashPassword, setSessionCookie } from '../auth.js';
import { getTodayISO, parsePlainDate } from '../dates.js';
import { runInTransaction } from '../db.js';
import { serializeEmployee, serializeInvite } from '../serializers.js';
import { photoUploadMiddleware, removeStoredPhoto, saveValidatedPhoto } from '../upload.js';

const onboardSchema = z.object({
  name: z.string().trim().min(1, '请填写姓名').max(40),
  gender: z.enum(['男', '女', '其他'], { message: '请选择性别' }),
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/, '请输入 11 位有效手机号'),
  birthDate: z.string().trim().optional().default(''),
  ageManual: z.string().trim().optional().default(''),
  educationLevel: z.enum(['博士', '硕士', '本科', '大专', '高中及以下', '其他'], {
    message: '请选择最高学历'
  }),
  school: z.string().trim().min(1, '请填写毕业学校').max(80),
  major: z.string().trim().min(1, '请填写所学专业').max(80),
  jobTitle: z.string().trim().max(60).optional().default(''),
  password: z.string().min(6, '请设置至少 6 位的登录密码').max(128)
});

function validateInviteRow(invite) {
  if (!invite || !invite.is_active) {
    return '该入职邀请链接不存在或已停用';
  }
  if (invite.expires_at && Date.parse(invite.expires_at) <= Date.now()) {
    return '该入职邀请链接已过期';
  }
  if (invite.max_uses !== null && invite.used_count >= invite.max_uses) {
    return '该入职邀请链接已达到使用人数上限';
  }
  return null;
}

export function createPublicRouter(db, uploadDir) {
  const router = express.Router();

  router.get('/invites/:token', (req, res) => {
    const invite = db.prepare(`SELECT * FROM invite_links WHERE token = ?`).get(req.params.token);
    const errMsg = validateInviteRow(invite);
    if (errMsg) {
      res.status(404).json({ error: errMsg });
      return;
    }
    const countRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM employees WHERE status NOT IN ('resigned', 'rejected')`)
      .get();
    res.json({
      invite: serializeInvite(invite),
      teamCount: Number(countRow?.cnt || 0)
    });
  });

  router.post('/onboard/:token', (req, res, next) => {
    photoUploadMiddleware(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? '照片大小不能超过 5MB' : '照片上传失败' });
        return;
      }
      next();
    });
  }, (req, res) => {
    const invite = db.prepare(`SELECT * FROM invite_links WHERE token = ?`).get(req.params.token);
    const inviteErr = validateInviteRow(invite);
    if (inviteErr) {
      res.status(404).json({ error: inviteErr });
      return;
    }

    const parsed = onboardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '请检查入职信息填写' });
      return;
    }

    const data = parsed.data;
    const birthDateParsed = data.birthDate ? parsePlainDate(data.birthDate) : null;
    if (data.birthDate && !birthDateParsed) {
      res.status(400).json({ error: '出生日期格式无效' });
      return;
    }

    let ageManual = null;
    if (!birthDateParsed) {
      const n = Number.parseInt(data.ageManual, 10);
      if (!Number.isInteger(n) || n < 16 || n > 80) {
        res.status(400).json({ error: '请填写出生日期或 16–80 之间的年龄' });
        return;
      }
      ageManual = n;
    }

    const existingPhone = db.prepare(`SELECT id FROM employees WHERE phone = ?`).get(data.phone);
    const existingUser = db.prepare(`SELECT id FROM users WHERE username = ?`).get(data.phone);
    if (existingPhone || existingUser) {
      res.status(409).json({ error: '该手机号已注册，请直接登录或联系管理员处理' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: '请上传个人照片' });
      return;
    }

    let savedPhoto = null;
    try {
      savedPhoto = saveValidatedPhoto(req.file, uploadDir);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
      return;
    }

    const nowIso = new Date().toISOString();
    const todayIso = getTodayISO();

    try {
      const result = runInTransaction(db, () => {
        const freshInvite = db.prepare(`SELECT * FROM invite_links WHERE id = ?`).get(invite.id);
        const freshErr = validateInviteRow(freshInvite);
        if (freshErr) {
          const e = new Error(freshErr);
          e.statusCode = 409;
          throw e;
        }

        const empRes = db.prepare(`
          INSERT INTO employees (
            employee_no, name, gender, photo_path, phone, birth_date, age_manual,
            education_level, school, major, department, job_title, hire_date,
            status, base_salary, default_commission_rate, invite_id, review_note,
            created_at, updated_at
          ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0.15, ?, '', ?, ?)
        `).run(
          data.name, data.gender, savedPhoto, data.phone,
          birthDateParsed ? birthDateParsed.toString() : null, ageManual,
          data.educationLevel, data.school, data.major,
          invite.default_department, data.jobTitle || invite.default_job_title,
          todayIso, invite.id, nowIso, nowIso
        );
        const employeeId = Number(empRes.lastInsertRowid);

        const userRes = db.prepare(`
          INSERT INTO users (username, password_hash, role, employee_id, is_active, created_at, updated_at)
          VALUES (?, ?, 'employee', ?, 1, ?, ?)
        `).run(data.phone, hashPassword(data.password), employeeId, nowIso, nowIso);
        const userId = Number(userRes.lastInsertRowid);

        db.prepare(`UPDATE invite_links SET used_count = used_count + 1 WHERE id = ?`).run(invite.id);
        const empRow = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(employeeId);
        const orderRow = db.prepare(`SELECT COUNT(*) AS cnt FROM employees`).get();
        return { userId, employee: empRow, memberOrder: Number(orderRow?.cnt || 1) };
      });

      const { token } = createSession(db, result.userId);
      setSessionCookie(res, token);

      res.status(201).json({
        user: {
          id: result.userId,
          username: data.phone,
          role: 'employee',
          employeeId: result.employee.id
        },
        employee: serializeEmployee(result.employee),
        memberOrder: result.memberOrder
      });
    } catch (err) {
      removeStoredPhoto(savedPhoto, uploadDir);
      res.status(err.statusCode || 500).json({ error: err.message || '入职提交失败' });
    }
  });

  return router;
}
