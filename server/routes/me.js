import express from 'express';
import { requireAuth } from '../auth.js';
import { getCurrentYearMonth, parseYearMonth } from '../dates.js';
import { computeEmployeeMonthSummary, computeEmployeeTotals } from '../finance.js';
import { serializeEmployee, serializePerformance } from '../serializers.js';
import { photoUploadMiddleware, removeStoredPhoto, saveValidatedPhoto } from '../upload.js';

export function createMeRouter(db, uploadDir) {
  const router = express.Router();
  router.use(requireAuth(db));

  router.get('/profile', (req, res) => {
    if (!req.user.employeeId) {
      res.status(404).json({ error: '当前账号为纯管理员账号，未绑定员工档案' });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(req.user.employeeId);
    if (!emp) {
      res.status(404).json({ error: '员工档案不存在' });
      return;
    }
    const currentMonth = getCurrentYearMonth();
    const currentMonthSummary = computeEmployeeMonthSummary(db, emp, currentMonth);
    const totals = computeEmployeeTotals(db, emp, currentMonth);

    res.json({
      employee: serializeEmployee(emp),
      currentMonthSummary,
      totals
    });
  });

  router.post('/photo', (req, res, next) => {
    photoUploadMiddleware(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? '照片大小不能超过 5MB' : '照片上传失败' });
        return;
      }
      next();
    });
  }, (req, res) => {
    if (!req.user.employeeId) {
      res.status(403).json({ error: '当前账号未绑定员工档案' });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(req.user.employeeId);
    if (!emp) {
      res.status(404).json({ error: '员工档案不存在' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: '请选择要上传的照片' });
      return;
    }

    let newFile = null;
    try {
      newFile = saveValidatedPhoto(req.file, uploadDir);
    } catch (err) {
      res.status(err.statusCode || 400).json({ error: err.message });
      return;
    }

    const oldFile = emp.photo_path;
    db.prepare(`UPDATE employees SET photo_path = ?, updated_at = ? WHERE id = ?`)
      .run(newFile, new Date().toISOString(), emp.id);
    if (oldFile && oldFile !== newFile) {
      removeStoredPhoto(oldFile, uploadDir);
    }

    const updated = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(emp.id);
    res.json({ employee: serializeEmployee(updated) });
  });

  router.get('/performance', (req, res) => {
    if (!req.user.employeeId) {
      res.status(404).json({ error: '未绑定员工档案' });
      return;
    }
    const monthParam = typeof req.query.month === 'string' && req.query.month ? req.query.month : '';
    const month = monthParam ? parseYearMonth(monthParam)?.toString() : null;
    if (monthParam && !month) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }

    const rows = month
      ? db.prepare(`
          SELECT * FROM performance_records
          WHERE employee_id = ? AND settlement_month = ?
          ORDER BY deal_date DESC, id DESC
        `).all(req.user.employeeId, month)
      : db.prepare(`
          SELECT * FROM performance_records
          WHERE employee_id = ?
          ORDER BY deal_date DESC, id DESC
        `).all(req.user.employeeId);

    res.json({ records: rows.map(serializePerformance) });
  });

  router.get('/payroll', (req, res) => {
    if (!req.user.employeeId) {
      res.status(404).json({ error: '未绑定员工档案' });
      return;
    }
    const emp = db.prepare(`SELECT * FROM employees WHERE id = ?`).get(req.user.employeeId);
    if (!emp) {
      res.status(404).json({ error: '员工档案不存在' });
      return;
    }
    const monthParam = typeof req.query.month === 'string' && req.query.month
      ? req.query.month
      : getCurrentYearMonth();
    const targetMonth = parseYearMonth(monthParam)?.toString();
    if (!targetMonth) {
      res.status(400).json({ error: '月份格式应为 YYYY-MM' });
      return;
    }

    const summary = computeEmployeeMonthSummary(db, emp, targetMonth);
    const totals = computeEmployeeTotals(db, emp, getCurrentYearMonth());
    const perfRows = db.prepare(`
      SELECT * FROM performance_records
      WHERE employee_id = ? AND settlement_month = ? AND status = 'confirmed'
      ORDER BY deal_date DESC, id DESC
    `).all(emp.id, targetMonth);

    res.json({
      month: targetMonth,
      summary,
      performanceItems: perfRows.map(serializePerformance),
      availableMonths: totals.availableMonths
    });
  });

  return router;
}
