import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { hashPassword, requireAdmin } from '../auth.js';
import { getCurrentYearMonth, getRecentMonths, getTodayISO, parsePlainDate, parseYearMonth } from '../dates.js';
import { allocateEmployeeNo, peekNextEmployeeNo, runInTransaction } from '../db.js';
import { computeEmployeeMonthSummary, computeEmployeeTotals } from '../finance.js';
import { serializeEmployee, serializeInvite, serializePerformance } from '../serializers.js';
import { photoUploadMiddleware, removeStoredPhoto, saveValidatedPhoto } from '../upload.js';

const createInviteSchema = z.object({
  label: z.string().trim().min(1, '请填写链接备注').max(80),
  defaultDepartment: z.string().trim().min(1).max(60).default('交付与研发'),
  defaultJobTitle: z.string().trim().min(1).max(60).default('AI 交付工程师'),
  maxUses: z.number().int().min(1).max(10000).nullable().optional().default(null),
  expiresAt: z.string().trim().nullable().optional().default(null),
  customToken: z.string().trim().regex(/^[a-zA-Z0-9_-]{3,40}$/).optional()
});

const patchInviteSchema = z.object({
  isActive: z.boolean().optional(),
  label: z.string().trim().min(1).max(80).optional()
});

const approveSchema = z.object({
  employeeNo: z.string().trim().max(32).optional().default(''),
  department: z.string().trim().min(1, '请填写部门').max(60),
  jobTitle: z.string().trim().min(1, '请填写岗位').max(60),
  hireDate: z.string().trim().min(1, '请填写入职日期'),
  status: z.enum(['probation', 'active']).default('probation'),
  baseSalaryYuan: z.number().min(0).max(1000000),
  defaultCommissionRate: z.number().min(0).max(1),
  reviewNote: z.string().trim().max(300).optional().default('')
});

const rejectSchema = z.object({
  reviewNote: z.string().trim().min(1, '请填写退回原因').max(300)
});

const createEmployeeSchema = z.object({
  employeeNo: z.string().trim().max(32).optional().default(''),
  name: z.string().trim().min(1, '请填写姓名').max(40),
  gender: z.enum(['男', '女', '其他']),
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/, '请输入 11 位有效手机号'),
  birthDate: z.string().trim().optional().default(''),
  ageManual: z.number().int().min(16).max(80).nullable().optional().default(null),
  educationLevel: z.enum(['博士', '硕士', '本科', '大专', '高中及以下', '其他']),
  school: z.string().trim().min(1, '请填写毕业学校').max(80),
  major: z.string().trim().min(1, '请填写专业').max(80),
  department: z.string().trim().min(1).max(60),
  jobTitle: z.string().trim().min(1).max(60),
  hireDate: z.string().trim().optional().default(''),
  status: z.enum(['probation', 'active', 'resigned']).default('active'),
  baseSalaryYuan: z.number().min(0).max(1000000).default(0),
  defaultCommissionRate: z.number().min(0).max(1).default(0.15),
  password: z.string().min(6, '初始密码至少 6 位').max(128).optional().default('Weidu123!')
});

const patchEmployeeSchema = z.object({
  employeeNo: z.string().trim().min(1).max(32).optional(),
  name: z.string().trim().min(1).max(40).optional(),
  gender: z.enum(['男', '女', '其他']).optional(),
  phone: z.string().trim().regex(/^1[3-9]\d{9}$/, '手机号格式无效').optional(),
  birthDate: z.string().trim().nullable().optional(),
  ageManual: z.number().int().min(16).max(80).nullable().optional(),
  educationLevel: z.enum(['博士', '硕士', '本科', '大专', '高中及以下', '其他']).optional(),
  school: z.string().trim().min(1).max(80).optional(),
  major: z.string().trim().min(1).max(80).optional(),
  department: z.string().trim().min(1).max(60).optional(),
  jobTitle: z.string().trim().min(1).max(60).optional(),
  hireDate: z.string().trim().nullable().optional(),
  status: z.enum(['pending', 'probation', 'active', 'resigned', 'rejected']).optional(),
  baseSalaryYuan: z.number().min(0).max(1000000).optional(),
  defaultCommissionRate: z.number().min(0).max(1).optional(),
  reviewNote: z.string().trim().max(300).optional()
});

const createPerformanceSchema = z.object({
  employeeId: z.number().int().positive(),
  projectName: z.string().trim().min(1, '请填写项目名称').max(120),
  clientName: z.string().trim().max(100).optional().default(''),
  category: z.string().trim().min(1).max(40).default('系统定制'),
  dealDate: z.string().trim(),
  settlementMonth: z.string().trim().optional(),
  performanceAmountYuan: z.number().min(0).max(100000000),
  commissionRate: z.number().min(0).max(1),
  commissionAmountYuan: z.number().min(0).max(100000000).optional(),
  status: z.enum(['pending', 'confirmed', 'void']).default('confirmed'),
  notes: z.string().trim().max(400).optional().default('')
});

const patchPerformanceSchema = z.object({
  projectName: z.string().trim().min(1).max(120).optional(),
  clientName: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1).max(40).optional(),
  dealDate: z.string().trim().optional(),
  settlementMonth: z.string().trim().optional(),
  performanceAmountYuan: z.number().min(0).max(100000000).optional(),
  commissionRate: z.number().min(0).max(1).optional(),
  commissionAmountYuan: z.number().min(0).max(100000000).optional(),
  status: z.enum(['pending', 'confirmed', 'void']).optional(),
  notes: z.string().trim().max(400).optional()
});

const createIncomeItemSchema = z.object({
  employeeId: z.number().int().positive(),
  month: z.string().trim(),
  itemType: z.enum(['base_salary', 'bonus', 'allowance', 'reimbursement', 'deduction', 'other']),
  title: z.string().trim().min(1, '请填写项目说明').max(80),
  amountYuan: z.number().min(0).max(10000000),
  notes: z.string().trim().max(300).optional().default('')
});

const settlePayrollSchema = z.object({
  month: z.string().trim(),
  employeeIds: z.array(z.number().int().positive()).min(1)
});

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function createAdminRouter(db, uploadDir) {
  const router = express.Router();
  router.use(requireAdmin(db));

  router.get('/dashboard', (req, res) => {
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString() || getCurrentYearMonth();

    const employees = db.prepare(`SELECT * FROM employees ORDER BY id ASC`).all();
    let activeCount = 0;
    let probationCount = 0;
    let pendingCount = 0;
    let monthPerformanceTotal = 0;
    let monthPayrollTotal = 0;
    let unsettledCount = 0;

    const rankings = [];
    for (const emp of employees) {
      if (emp.status === 'active') activeCount += 1;
      else if (emp.status === 'probation') probationCount += 1;
      else if (emp.status === 'pending') pendingCount += 1;

      if (emp.status === 'active' || emp.status === 'probation') {
        const s = computeEmployeeMonthSummary(db, emp, targetMonth);
        monthPerformanceTotal += s.confirmedPerformance;
        monthPayrollTotal += s.totalIncome;
        if (s.paidStatus !== 'paid') {
          unsettledCount += 1;
        }
        rankings.push({
          employee: serializeEmployee(emp),
          confirmedPerformance: s.confirmedPerformance,
          dealCount: s.dealCount,
          commissionTotal: s.commissionTotal,
          totalIncome: s.totalIncome,
          paidStatus: s.paidStatus
        });
      }
    }

    rankings.sort((a, b) => b.confirmedPerformance - a.confirmedPerformance);

    const recentMonths = getRecentMonths(targetMonth, 6);
    const activeRoster = employees.filter((e) => e.status === 'active' || e.status === 'probation' || e.status === 'resigned');
    const monthlyTrend = recentMonths.map((m) => {
      let perf = 0;
      let income = 0;
      for (const emp of activeRoster) {
        const s = computeEmployeeMonthSummary(db, emp, m);
        perf += s.confirmedPerformance;
        income += s.totalIncome;
      }
      return { month: m, confirmedPerformance: perf, totalIncome: income };
    });

    const recentDeals = db.prepare(`
      SELECT p.*, e.name AS employee_name, e.employee_no AS employee_no
      FROM performance_records p
      JOIN employees e ON e.id = p.employee_id
      ORDER BY p.deal_date DESC, p.id DESC
      LIMIT 6
    `).all();

    const pendingApplicants = employees
      .filter((e) => e.status === 'pending')
      .map(serializeEmployee);

    res.json({
      month: targetMonth,
      stats: {
        onboardCount: activeCount + probationCount,
        activeCount,
        probationCount,
        pendingCount,
        monthPerformanceTotal,
        monthPayrollTotal,
        unsettledCount
      },
      rankings,
      pendingApplicants,
      monthlyTrend,
      recentDeals: recentDeals.map(serializePerformance)
    });
  });

  router.get('/invites', (_req, res) => {
    const rows = db.prepare(`SELECT * FROM invite_links ORDER BY id DESC`).all();
    res.json({ invites: rows.map(serializeInvite) });
  });

  router.post('/invites', (req, res) => {
    const parsed = createInviteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '参数无效' });
      return;
    }
    const data = parsed.data;
    const token = data.customToken || `wd-${crypto.randomBytes(4).toString('hex')}`;
    const exists = db.prepare(`SELECT id FROM invite_links WHERE token = ?`).get(token);
    if (exists) {
      res.status(409).json({ error: '邀请码已存在，请换一个' });
      return;
    }

    let expiresAtIso = null;
    if (data.expiresAt) {
      const parsedDate = parsePlainDate(data.expiresAt);
      if (!parsedDate) {
        res.status(400).json({ error: '过期日期格式应为 YYYY-MM-DD' });
        return;
      }
      expiresAtIso = `${parsedDate.toString()}T23:59:59.999Z`;
    }

    const nowIso = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO invite_links (token, label, default_department, default_job_title, max_uses, used_count, expires_at, is_active, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, 1, ?, ?)
    `).run(token, data.label, data.defaultDepartment, data.defaultJobTitle, data.maxUses, expiresAtIso, req.user.id, nowIso);

    const created = db.prepare(`SELECT * FROM invite_links WHERE id = ?`).get(Number(result.lastInsertRowid));
    res.status(201).json({ invite: serializeInvite(created) });
  });

  router.patch('/invites/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const parsed = patchInviteSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: '参数无效' });
      return;
    }
    const existing = db.prepare(`SELECT * FROM invite_links WHERE id = ?`).get(id);
    if (!existing) {
      res.status(404).json({ error: '邀请链接不存在' });
      return;
    }
    const isActive = parsed.data.isActive !== undefined ? (parsed.data.isActive ? 1 : 0) : existing.is_active;
    const label = parsed.data.label ?? existing.label;
    db.prepare(`UPDATE invite_links SET is_active = ?, label = ? WHERE id = ?`).run(isActive, label, id);
    const updated = db.prepare(`SELECT * FROM invite_links WHERE id = ?`).get(id);
    res.json({ invite: serializeInvite(updated) });
  });

  router.delete('/invites/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: '无效 ID' });
      return;
    }
    const row = db.prepare(`SELECT token FROM invite_links WHERE id = ?`).get(id);
    if (!row) {
      res.status(404).json({ error: '邀请链接不存在' });
      return;
    }
    if (row.token === 'weidu-welcome') {
      res.status(400).json({ error: '默认通用入职链接不可删除，可停用' });
      return;
    }
    db.prepare(`DELETE FROM invite_links WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  router.get('/onboarding', (_req, res) => {
    const pendingRows = db.prepare(`
      SELECT * FROM employees WHERE status = 'pending' ORDER BY created_at DESC, id DESC
    `).all();
    const recentRows = db.prepare(`
      SELECT * FROM employees WHERE status IN ('probation', 'active', 'rejected') ORDER BY updated_at DESC, id DESC LIMIT 15
    `).all();
    res.json({
      pending: pendingRows.map(serializeEmployee),
      recentReviewed: recentRows.map(serializeEmployee),
      nextEmployeeNo: peekNextEmployeeNo(db)
    });
  });

  router.post('/onboarding/:id/approve', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const parsed = approveSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: parsed.success ? '参数无效' : parsed.error.issues[0]?.message });
      return;
    }

    const hireParsed = parsePlainDate(parsed.data.hireDate);
    if (!hireParsed) {
      res.status(400).json({ error: '入职日期格式无效（应为 YYYY-MM-DD）' });
      return;
    }

    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    if (!emp) {
      res.status(404).json({ error: '入职申请不存在' });
      return;
    }
    if (emp.status !== 'pending' && emp.status !== 'rejected') {
      res.status(400).json({ error: '该员工已审核通过，请勿重复审批' });
      return;
    }

    try {
      const updated = runInTransaction(db, () => {
        const assignedNo = emp.employee_no || allocateEmployeeNo(db, parsed.data.employeeNo);
        const baseCents = Math.round(parsed.data.baseSalaryYuan * 100);
        const nowIso = new Date().toISOString();
        db.prepare(`
          UPDATE employees
          SET employee_no = ?, department = ?, job_title = ?, hire_date = ?, status = ?,
              base_salary = ?, default_commission_rate = ?, review_note = ?, updated_at = ?
          WHERE id = ?
        `).run(
          assignedNo, parsed.data.department, parsed.data.jobTitle, hireParsed.toString(),
          parsed.data.status, baseCents, parsed.data.defaultCommissionRate,
          parsed.data.reviewNote, nowIso, id
        );
        db.prepare(`UPDATE users SET is_active = 1, updated_at = ? WHERE employee_id = ?`).run(nowIso, id);
        return db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
      });
      res.json({ employee: serializeEmployee(updated) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || '审批失败' });
    }
  });

  router.post('/onboarding/:id/reject', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const parsed = rejectSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: parsed.success ? '无效 ID' : parsed.error.issues[0]?.message });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    if (!emp) {
      res.status(404).json({ error: '入职申请不存在' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE employees SET status = 'rejected', review_note = ?, updated_at = ? WHERE id = ?`)
      .run(parsed.data.reviewNote, nowIso, id);
    const updated = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    res.json({ employee: serializeEmployee(updated) });
  });

  router.get('/employees', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString() || getCurrentYearMonth();

    let sql = `SELECT * FROM employees WHERE 1=1`;
    const params = [];
    if (statusFilter && statusFilter !== 'all') {
      sql += ` AND status = ?`;
      params.push(statusFilter);
    }
    if (q) {
      sql += ` AND (name LIKE ? OR employee_no LIKE ? OR phone LIKE ? OR job_title LIKE ? OR department LIKE ?)`;
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }
    sql += ` ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'probation' THEN 1 WHEN 'active' THEN 2 WHEN 'resigned' THEN 3 ELSE 4 END, employee_no ASC, id DESC`;

    const rows = db.prepare(sql).all(...params);
    const items = rows.map((emp) => {
      const monthSummary = computeEmployeeMonthSummary(db, emp, targetMonth);
      return {
        ...serializeEmployee(emp),
        monthSummary
      };
    });

    res.json({
      month: targetMonth,
      nextEmployeeNo: peekNextEmployeeNo(db),
      employees: items
    });
  });

  router.post('/employees', (req, res) => {
    const parsed = createEmployeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '参数有误' });
      return;
    }
    const data = parsed.data;
    const birthParsed = data.birthDate ? parsePlainDate(data.birthDate) : null;
    if (data.birthDate && !birthParsed) {
      res.status(400).json({ error: '出生日期格式无效' });
      return;
    }
    if (!birthParsed && !data.ageManual) {
      res.status(400).json({ error: '请填写出生日期或年龄' });
      return;
    }
    const hireDate = data.hireDate ? parsePlainDate(data.hireDate)?.toString() : getTodayISO();
    if (!hireDate) {
      res.status(400).json({ error: '入职日期格式无效' });
      return;
    }

    const exists = db.prepare(`SELECT id FROM employees WHERE phone = ?`).get(data.phone) ||
      db.prepare(`SELECT id FROM users WHERE username = ?`).get(data.phone);
    if (exists) {
      res.status(409).json({ error: '该手机号已存在' });
      return;
    }

    try {
      const created = runInTransaction(db, () => {
        const empNo = allocateEmployeeNo(db, data.employeeNo);
        const nowIso = new Date().toISOString();
        const empRes = db.prepare(`
          INSERT INTO employees (
            employee_no, name, gender, photo_path, phone, birth_date, age_manual,
            education_level, school, major, department, job_title, hire_date,
            status, base_salary, default_commission_rate, invite_id, review_note,
            created_at, updated_at
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, '', ?, ?)
        `).run(
          empNo, data.name, data.gender, data.phone,
          birthParsed ? birthParsed.toString() : null, birthParsed ? null : data.ageManual,
          data.educationLevel, data.school, data.major, data.department, data.jobTitle,
          hireDate, data.status, Math.round(data.baseSalaryYuan * 100),
          data.defaultCommissionRate, nowIso, nowIso
        );
        const employeeId = Number(empRes.lastInsertRowid);

        db.prepare(`
          INSERT INTO users (username, password_hash, role, employee_id, is_active, created_at, updated_at)
          VALUES (?, ?, 'employee', ?, ?, ?, ?)
        `).run(data.phone, hashPassword(data.password), employeeId, data.status === 'resigned' ? 0 : 1, nowIso, nowIso);

        return db.prepare(`SELECT * FROM employees WHERE id = ?`).get(employeeId);
      });
      res.status(201).json({ employee: serializeEmployee(created) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || '创建员工失败' });
    }
  });

  router.get('/employees/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: '无效员工 ID' });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    if (!emp) {
      res.status(404).json({ error: '员工不存在' });
      return;
    }
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString() || getCurrentYearMonth();

    const monthSummary = computeEmployeeMonthSummary(db, emp, targetMonth);
    const totals = computeEmployeeTotals(db, emp, getCurrentYearMonth());
    const performances = db.prepare(`
      SELECT * FROM performance_records WHERE employee_id = ? ORDER BY deal_date DESC, id DESC
    `).all(id);

    res.json({
      employee: serializeEmployee(emp),
      month: targetMonth,
      monthSummary,
      totals,
      performances: performances.map(serializePerformance)
    });
  });

  router.patch('/employees/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const parsed = patchEmployeeSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: parsed.success ? '参数无效' : parsed.error.issues[0]?.message });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
    if (!emp) {
      res.status(404).json({ error: '员工不存在' });
      return;
    }
    const data = parsed.data;

    if (data.birthDate !== undefined && data.birthDate !== null && data.birthDate !== '' && !parsePlainDate(data.birthDate)) {
      res.status(400).json({ error: '出生日期格式无效' });
      return;
    }
    if (data.hireDate !== undefined && data.hireDate !== null && data.hireDate !== '' && !parsePlainDate(data.hireDate)) {
      res.status(400).json({ error: '入职日期格式无效' });
      return;
    }

    try {
      const updated = runInTransaction(db, () => {
        if (data.employeeNo && data.employeeNo.toUpperCase() !== emp.employee_no) {
          const dup = db.prepare(`SELECT id FROM employees WHERE employee_no = ? AND id != ?`).get(data.employeeNo.toUpperCase(), id);
          if (dup) {
            const err = new Error(`工号 ${data.employeeNo.toUpperCase()} 已被占用`);
            err.statusCode = 409;
            throw err;
          }
        }
        if (data.phone && data.phone !== emp.phone) {
          const dupPhone = db.prepare(`SELECT id FROM employees WHERE phone = ? AND id != ?`).get(data.phone, id);
          const dupUser = db.prepare(`SELECT id FROM users WHERE username = ? AND employee_id != ?`).get(data.phone, id);
          if (dupPhone || dupUser) {
            const err = new Error('该手机号已被其他账号使用');
            err.statusCode = 409;
            throw err;
          }
        }

        const nextNo = data.employeeNo ? data.employeeNo.toUpperCase() : emp.employee_no;
        const nextPhone = data.phone ?? emp.phone;
        const nextBirth = data.birthDate === undefined ? emp.birth_date : (data.birthDate || null);
        const nextAgeManual = data.ageManual === undefined ? emp.age_manual : data.ageManual;
        const nextStatus = data.status ?? emp.status;
        const nextBase = data.baseSalaryYuan !== undefined ? Math.round(data.baseSalaryYuan * 100) : emp.base_salary;
        const nowIso = new Date().toISOString();

        db.prepare(`
          UPDATE employees
          SET employee_no = ?, name = ?, gender = ?, phone = ?, birth_date = ?, age_manual = ?,
              education_level = ?, school = ?, major = ?, department = ?, job_title = ?,
              hire_date = ?, status = ?, base_salary = ?, default_commission_rate = ?,
              review_note = ?, updated_at = ?
          WHERE id = ?
        `).run(
          nextNo, data.name ?? emp.name, data.gender ?? emp.gender, nextPhone,
          nextBirth, nextAgeManual, data.educationLevel ?? emp.education_level,
          data.school ?? emp.school, data.major ?? emp.major,
          data.department ?? emp.department, data.jobTitle ?? emp.job_title,
          data.hireDate === undefined ? emp.hire_date : (data.hireDate || null),
          nextStatus, nextBase, data.defaultCommissionRate ?? emp.default_commission_rate,
          data.reviewNote ?? emp.review_note, nowIso, id
        );

        const activeFlag = nextStatus === 'resigned' || nextStatus === 'rejected' ? 0 : 1;
        db.prepare(`UPDATE users SET username = ?, is_active = ?, updated_at = ? WHERE employee_id = ?`)
          .run(nextPhone, activeFlag, nowIso, id);

        if (!activeFlag) {
          db.prepare(`DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE employee_id = ?)`).run(id);
        }
        return db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id);
      });
      res.json({ employee: serializeEmployee(updated) });
    } catch (err) {
      res.status(err.statusCode || 500).json({ error: err.message || '更新失败' });
    }
  });

  router.post('/employees/:id/photo', (req, res, next) => {
    photoUploadMiddleware(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? '照片大小不能超过 5MB' : '上传失败' });
        return;
      }
      next();
    });
  }, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const emp = Number.isInteger(id) ? db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id) : null;
    if (!emp) {
      res.status(404).json({ error: '员工不存在' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: '请选择照片文件' });
      return;
    }
    let saved = null;
    try {
      saved = saveValidatedPhoto(req.file, uploadDir);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
      return;
    }
    const oldFile = emp.photo_path;
    db.prepare(`UPDATE employees SET photo_path = ?, updated_at = ? WHERE id = ?`).run(saved, new Date().toISOString(), id);
    if (oldFile && oldFile !== saved) removeStoredPhoto(oldFile, uploadDir);
    res.json({ employee: serializeEmployee(db.prepare(`SELECT * FROM employees WHERE id = ?`).get(id)) });
  });

  router.post('/employees/:id/reset-password', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const newPassword = typeof req.body?.newPassword === 'string' && req.body.newPassword.length >= 6
      ? req.body.newPassword
      : 'Weidu123!';
    const user = Number.isInteger(id)
      ? db.prepare(`SELECT id FROM users WHERE employee_id = ?`).get(id)
      : null;
    if (!user) {
      res.status(404).json({ error: '员工登录账号不存在' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`)
      .run(hashPassword(newPassword), new Date().toISOString(), user.id);
    db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);
    res.json({ ok: true });
  });

  router.get('/performance', (req, res) => {
    const month = typeof req.query.month === 'string' && req.query.month ? req.query.month : '';
    const employeeId = req.query.employeeId ? Number.parseInt(String(req.query.employeeId), 10) : null;
    const status = typeof req.query.status === 'string' && req.query.status ? req.query.status : '';

    let sql = `
      SELECT p.*, e.name AS employee_name, e.employee_no AS employee_no
      FROM performance_records p
      JOIN employees e ON e.id = p.employee_id
      WHERE 1=1
    `;
    const params = [];
    if (month && month !== 'all') {
      sql += ` AND p.settlement_month = ?`;
      params.push(month);
    }
    if (Number.isInteger(employeeId)) {
      sql += ` AND p.employee_id = ?`;
      params.push(employeeId);
    }
    if (status && status !== 'all') {
      sql += ` AND p.status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY p.deal_date DESC, p.id DESC`;

    const rows = db.prepare(sql).all(...params);
    res.json({ records: rows.map(serializePerformance) });
  });

  router.post('/performance', (req, res) => {
    const parsed = createPerformanceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '业绩参数有误' });
      return;
    }
    const data = parsed.data;
    const emp = db.prepare(`SELECT id FROM employees WHERE id = ?`).get(data.employeeId);
    if (!emp) {
      res.status(404).json({ error: '员工不存在' });
      return;
    }
    const dealParsed = parsePlainDate(data.dealDate);
    if (!dealParsed) {
      res.status(400).json({ error: '成交日期格式应为 YYYY-MM-DD' });
      return;
    }
    const settlementMonth = data.settlementMonth
      ? parseYearMonth(data.settlementMonth)?.toString()
      : dealParsed.toPlainYearMonth().toString();
    if (!settlementMonth) {
      res.status(400).json({ error: '结算月份格式应为 YYYY-MM' });
      return;
    }

    const perfCents = Math.round(data.performanceAmountYuan * 100);
    const commCents = data.commissionAmountYuan !== undefined
      ? Math.round(data.commissionAmountYuan * 100)
      : Math.round(perfCents * data.commissionRate);
    const nowIso = new Date().toISOString();

    const result = db.prepare(`
      INSERT INTO performance_records (
        employee_id, project_name, client_name, category, deal_date, settlement_month,
        performance_amount, commission_rate, commission_amount, status, notes,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.employeeId, data.projectName, data.clientName, data.category,
      dealParsed.toString(), settlementMonth, perfCents, data.commissionRate,
      commCents, data.status, data.notes, req.user.id, nowIso, nowIso
    );

    const row = db.prepare(`
      SELECT p.*, e.name AS employee_name, e.employee_no AS employee_no
      FROM performance_records p JOIN employees e ON e.id = p.employee_id
      WHERE p.id = ?
    `).get(Number(result.lastInsertRowid));
    res.status(201).json({ record: serializePerformance(row) });
  });

  router.patch('/performance/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const parsed = patchPerformanceSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: '参数无效' });
      return;
    }
    const existing = db.prepare(`SELECT * FROM performance_records WHERE id = ?`).get(id);
    if (!existing) {
      res.status(404).json({ error: '业绩记录不存在' });
      return;
    }
    const data = parsed.data;
    const dealDate = data.dealDate ? parsePlainDate(data.dealDate)?.toString() : existing.deal_date;
    if (!dealDate) {
      res.status(400).json({ error: '成交日期格式无效' });
      return;
    }
    const settlementMonth = data.settlementMonth
      ? parseYearMonth(data.settlementMonth)?.toString()
      : existing.settlement_month;
    if (!settlementMonth) {
      res.status(400).json({ error: '结算月份格式无效' });
      return;
    }

    const perfCents = data.performanceAmountYuan !== undefined
      ? Math.round(data.performanceAmountYuan * 100)
      : existing.performance_amount;
    const rate = data.commissionRate ?? existing.commission_rate;
    const commCents = data.commissionAmountYuan !== undefined
      ? Math.round(data.commissionAmountYuan * 100)
      : (data.performanceAmountYuan !== undefined || data.commissionRate !== undefined
          ? Math.round(perfCents * rate)
          : existing.commission_amount);

    db.prepare(`
      UPDATE performance_records
      SET project_name = ?, client_name = ?, category = ?, deal_date = ?, settlement_month = ?,
          performance_amount = ?, commission_rate = ?, commission_amount = ?, status = ?, notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      data.projectName ?? existing.project_name,
      data.clientName ?? existing.client_name,
      data.category ?? existing.category,
      dealDate, settlementMonth, perfCents, rate, commCents,
      data.status ?? existing.status, data.notes ?? existing.notes,
      new Date().toISOString(), id
    );

    const updated = db.prepare(`
      SELECT p.*, e.name AS employee_name, e.employee_no AS employee_no
      FROM performance_records p JOIN employees e ON e.id = p.employee_id
      WHERE p.id = ?
    `).get(id);
    res.json({ record: serializePerformance(updated) });
  });

  router.delete('/performance/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: '无效 ID' });
      return;
    }
    db.prepare(`DELETE FROM performance_records WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  router.get('/payroll', (req, res) => {
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString();
    if (!targetMonth) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }

    const employees = db.prepare(`
      SELECT * FROM employees
      WHERE status IN ('active', 'probation', 'resigned')
      ORDER BY employee_no ASC, id ASC
    `).all();

    const rows = [];
    for (const emp of employees) {
      const summary = computeEmployeeMonthSummary(db, emp, targetMonth);
      if (emp.status === 'resigned' && summary.totalIncome === 0 && summary.confirmedPerformance === 0 && summary.incomeItems.length === 0) {
        continue;
      }
      rows.push({
        employee: serializeEmployee(emp),
        summary
      });
    }

    const totals = rows.reduce(
      (acc, r) => {
        acc.confirmedPerformance += r.summary.confirmedPerformance;
        acc.baseSalary += r.summary.baseSalary;
        acc.commissionTotal += r.summary.commissionTotal;
        acc.bonusTotal += r.summary.bonusTotal;
        acc.deductionTotal += r.summary.deductionTotal;
        acc.totalIncome += r.summary.totalIncome;
        if (r.summary.paidStatus === 'paid') acc.paidCount += 1;
        else acc.unpaidCount += 1;
        return acc;
      },
      {
        confirmedPerformance: 0,
        baseSalary: 0,
        commissionTotal: 0,
        bonusTotal: 0,
        deductionTotal: 0,
        totalIncome: 0,
        paidCount: 0,
        unpaidCount: 0
      }
    );

    res.json({ month: targetMonth, rows, totals });
  });

  router.post('/payroll/items', (req, res) => {
    const parsed = createIncomeItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || '参数无效' });
      return;
    }
    const data = parsed.data;
    const month = parseYearMonth(data.month)?.toString();
    if (!month) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }
    const emp = db.prepare(`SELECT id FROM employees WHERE id = ?`).get(data.employeeId);
    if (!emp) {
      res.status(404).json({ error: '员工不存在' });
      return;
    }
    const amountCents = Math.round(data.amountYuan * 100);
    const nowIso = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO income_items (employee_id, month, item_type, title, amount, paid_status, paid_at, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, 'unpaid', NULL, ?, ?, ?)
    `).run(data.employeeId, month, data.itemType, data.title, amountCents, data.notes, req.user.id, nowIso);

    const item = db.prepare(`SELECT * FROM income_items WHERE id = ?`).get(Number(result.lastInsertRowid));
    res.status(201).json({ item });
  });

  router.delete('/payroll/items/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: '无效 ID' });
      return;
    }
    db.prepare(`DELETE FROM income_items WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  router.post('/payroll/settle', (req, res) => {
    const parsed = settlePayrollSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: '参数无效' });
      return;
    }
    const month = parseYearMonth(parsed.data.month)?.toString();
    if (!month) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }

    const nowIso = new Date().toISOString();
    runInTransaction(db, () => {
      for (const empId of parsed.data.employeeIds) {
        const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(empId);
        if (!emp) continue;
        const hasBase = db.prepare(`
          SELECT id FROM income_items WHERE employee_id = ? AND month = ? AND item_type = 'base_salary'
        `).get(empId, month);
        if (!hasBase) {
          db.prepare(`
            INSERT INTO income_items (employee_id, month, item_type, title, amount, paid_status, paid_at, notes, created_by, created_at)
            VALUES (?, ?, 'base_salary', '月度底薪', ?, 'paid', ?, '月度结算生成', ?, ?)
          `).run(empId, month, emp.base_salary, nowIso, req.user.id, nowIso);
        }
        db.prepare(`
          UPDATE income_items
          SET paid_status = 'paid', paid_at = COALESCE(paid_at, ?)
          WHERE employee_id = ? AND month = ?
        `).run(nowIso, empId, month);
      }
    });

    res.json({ ok: true });
  });

  router.get('/payroll/export', (req, res) => {
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString();
    if (!targetMonth) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }

    const employees = db.prepare(`
      SELECT * FROM employees WHERE status IN ('active', 'probation', 'resigned') ORDER BY employee_no ASC, id ASC
    `).all();

    const lines = [
      ['工号', '姓名', '部门', '岗位', '账期', '成交单数', '本月业绩(元)', '底薪(元)', '项目提成(元)', '奖金补贴(元)', '扣款(元)', '实发/应发总收入(元)', '发放状态']
        .map(csvEscape)
        .join(',')
    ];

    for (const emp of employees) {
      const s = computeEmployeeMonthSummary(db, emp, targetMonth);
      if (emp.status === 'resigned' && s.totalIncome === 0 && s.confirmedPerformance === 0) continue;
      lines.push([
        emp.employee_no || '-',
        emp.name,
        emp.department,
        emp.job_title,
        targetMonth,
        s.dealCount,
        (s.confirmedPerformance / 100).toFixed(2),
        (s.baseSalary / 100).toFixed(2),
        (s.commissionTotal / 100).toFixed(2),
        (s.bonusTotal / 100).toFixed(2),
        (s.deductionTotal / 100).toFixed(2),
        (s.totalIncome / 100).toFixed(2),
        s.paidStatus === 'paid' ? '已发放' : '待结算'
      ].map(csvEscape).join(','));
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="weidu-payroll-${targetMonth}.csv"`);
    res.send(csvContent);
  });

  return router;
}
