import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './auth.js';
import { getCurrentYearMonth, getRecentMonths, getTodayISO, TemporalAPI } from './dates.js';
import { allocateEmployeeNo, runInTransaction } from './db.js';

function buildAvatarSvg(initials, bgHex, accentHex) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgHex}"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="240" height="240" rx="48" fill="url(#g)"/>
  <circle cx="192" cy="48" r="36" fill="${accentHex}" fill-opacity="0.18"/>
  <circle cx="48" cy="196" r="44" fill="#ffffff" fill-opacity="0.06"/>
  <text x="120" y="136" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="68" font-weight="700" fill="#f8fafc">${initials}</text>
</svg>`;
}

export function ensureInitialData(db, uploadDir, options = {}) {
  const forceDemo = options.seedDemo ?? (process.env.SEED_DEMO !== 'false');
  const existingUser = db.prepare(`SELECT id FROM users LIMIT 1`).get();
  if (existingUser) return;

  const adminPassword = process.env.ADMIN_PASSWORD || 'Weidu@2026';
  const nowIso = new Date().toISOString();

  runInTransaction(db, () => {
    const adminRes = db.prepare(`
      INSERT INTO users (username, password_hash, role, employee_id, is_active, created_at, updated_at)
      VALUES ('admin', ?, 'admin', NULL, 1, ?, ?)
    `).run(hashPassword(adminPassword), nowIso, nowIso);
    const adminId = Number(adminRes.lastInsertRowid);

    const inviteRes = db.prepare(`
      INSERT INTO invite_links (token, label, default_department, default_job_title, max_uses, used_count, expires_at, is_active, created_by, created_at)
      VALUES ('weidu-welcome', '维度团队通用入职链接', '交付与研发', 'AI 交付工程师', NULL, 0, NULL, 1, ?, ?)
    `).run(adminId, nowIso);
    const inviteId = Number(inviteRes.lastInsertRowid);

    if (!forceDemo) return;

    fs.mkdirSync(uploadDir, { recursive: true });
    const recentMonths = getRecentMonths(getCurrentYearMonth(), 4);
    const today = TemporalAPI.Now.plainDateISO();
    const hireDate1 = today.subtract({ months: 8 }).toString();
    const hireDate2 = today.subtract({ months: 5 }).toString();
    const hireDate3 = today.subtract({ months: 1 }).toString();

    const demoEmployees = [
      {
        name: '林知远',
        gender: '男',
        initials: '知远',
        bgHex: '#1e3a5f',
        accentHex: '#60a5fa',
        photoFile: 'seed-wd001.svg',
        phone: '13800138001',
        birthDate: '1997-04-18',
        educationLevel: '硕士',
        school: '华南理工大学',
        major: '人工智能与计算机应用',
        department: '技术研发',
        jobTitle: '全栈与 AI 交付负责人',
        hireDate: hireDate1,
        status: 'active',
        baseSalary: 1200000,
        rate: 0.15
      },
      {
        name: '苏念',
        gender: '女',
        initials: '苏念',
        bgHex: '#1e293b',
        accentHex: '#c59a3a',
        photoFile: 'seed-wd002.svg',
        phone: '13800138002',
        birthDate: '1999-09-03',
        educationLevel: '本科',
        school: '浙江工商大学',
        major: '数字媒体与电子商务',
        department: '客户成功与运营',
        jobTitle: '售前顾问与内容运营',
        hireDate: hireDate2,
        status: 'active',
        baseSalary: 950000,
        rate: 0.18
      },
      {
        name: '周叙白',
        gender: '男',
        initials: '叙白',
        bgHex: '#172554',
        accentHex: '#38bdf8',
        photoFile: 'seed-wd003.svg',
        phone: '13800138003',
        birthDate: '2001-01-22',
        educationLevel: '本科',
        school: '武汉理工大学',
        major: '数字媒体艺术',
        department: '产品设计',
        jobTitle: 'UI / 前端交互工程师',
        hireDate: hireDate3,
        status: 'probation',
        baseSalary: 850000,
        rate: 0.12
      }
    ];

    const empIds = [];
    for (const item of demoEmployees) {
      fs.writeFileSync(
        path.join(uploadDir, item.photoFile),
        buildAvatarSvg(item.initials, item.bgHex, item.accentHex),
        'utf8'
      );
      const empNo = allocateEmployeeNo(db);
      const empRes = db.prepare(`
        INSERT INTO employees (
          employee_no, name, gender, photo_path, phone, birth_date, age_manual,
          education_level, school, major, department, job_title, hire_date,
          status, base_salary, default_commission_rate, invite_id, review_note,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
      `).run(
        empNo, item.name, item.gender, item.photoFile, item.phone, item.birthDate,
        item.educationLevel, item.school, item.major, item.department, item.jobTitle,
        item.hireDate, item.status, item.baseSalary, item.rate, inviteId, nowIso, nowIso
      );
      const empId = Number(empRes.lastInsertRowid);
      empIds.push(empId);

      db.prepare(`
        INSERT INTO users (username, password_hash, role, employee_id, is_active, created_at, updated_at)
        VALUES (?, ?, 'employee', ?, 1, ?, ?)
      `).run(item.phone, hashPassword('Weidu123!'), empId, nowIso, nowIso);
    }

    fs.writeFileSync(
      path.join(uploadDir, 'seed-pending.svg'),
      buildAvatarSvg('小满', '#334155', '#93c5fd'),
      'utf8'
    );
    const pendingRes = db.prepare(`
      INSERT INTO employees (
        employee_no, name, gender, photo_path, phone, birth_date, age_manual,
        education_level, school, major, department, job_title, hire_date,
        status, base_salary, default_commission_rate, invite_id, review_note,
        created_at, updated_at
      ) VALUES (NULL, '陈小满', '女', 'seed-pending.svg', '13900139004', '2000-06-15', NULL,
        '本科', '成都信息工程大学', '软件工程', '交付与研发', 'AI 交付工程师', ?,
        'pending', 800000, 0.15, ?, '', ?, ?)
    `).run(getTodayISO(), inviteId, nowIso, nowIso);
    db.prepare(`
      INSERT INTO users (username, password_hash, role, employee_id, is_active, created_at, updated_at)
      VALUES ('13900139004', ?, 'employee', ?, 1, ?, ?)
    `).run(hashPassword('Weidu123!'), Number(pendingRes.lastInsertRowid), nowIso, nowIso);
    db.prepare(`UPDATE invite_links SET used_count = 4 WHERE id = ?`).run(inviteId);

    const perfSeeds = [
      [empIds[0], '蜀味川菜馆官网焕新 + 点餐导流', '蜀味人家餐饮', '官网焕新', `${recentMonths[0]}-14`, recentMonths[0], 1800000, 0.15, 'confirmed', '含移动端重构与 SEO 优化'],
      [empIds[0], '精密机械报价与工单系统定制', '精工智造有限公司', '系统定制', `${recentMonths[1]}-21`, recentMonths[1], 4200000, 0.15, 'confirmed', '一期核心工单流转上线'],
      [empIds[0], '康美口腔企业知识库 + AI 客服', '康美口腔连锁', 'AI 客服', `${recentMonths[2]}-12`, recentMonths[2], 2600000, 0.15, 'confirmed', '接入企业微信自动应答'],
      [empIds[0], '制造业 ERP 数据看板集成', '华东汽配厂', '经营数据看板', `${recentMonths[3]}-06`, recentMonths[3], 3200000, 0.15, 'confirmed', '早 8 点自动日报推送'],

      [empIds[1], '新锐茶饮小红书 AI 内容代运营', '青禾茶社', 'AI 内容代运营', `${recentMonths[0]}-19`, recentMonths[0], 1200000, 0.18, 'confirmed', '首月自然流转化提升'],
      [empIds[1], '财税机构 AI 客服年度订阅', '诚安财税', 'AI 客服', `${recentMonths[1]}-09`, recentMonths[1], 1600000, 0.18, 'confirmed', '按年续费客户'],
      [empIds[1], '培训机构课程知识库搭建', '启航教育', '企业知识库', `${recentMonths[2]}-25`, recentMonths[2], 2100000, 0.18, 'confirmed', '沉淀 120 份课程文档'],
      [empIds[1], '本地生活商户内容代运营续约', '青禾茶社', 'AI 内容代运营', `${recentMonths[3]}-05`, recentMonths[3], 1500000, 0.18, 'confirmed', '二季度续约'],

      [empIds[2], '工业设备官网视觉焕新', '恒通机电', '官网焕新', `${recentMonths[2]}-28`, recentMonths[2], 1400000, 0.12, 'confirmed', '交互动效与品牌升级'],
      [empIds[2], '连锁品牌全案运维托管首期', '蜀味人家餐饮', '运维托管', `${recentMonths[3]}-08`, recentMonths[3], 900000, 0.12, 'confirmed', '含监控告警与自动备份']
    ];

    const insertPerf = db.prepare(`
      INSERT INTO performance_records (
        employee_id, project_name, client_name, category, deal_date, settlement_month,
        performance_amount, commission_rate, commission_amount, status, notes,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const p of perfSeeds) {
      const commission = Math.round(p[6] * p[7]);
      insertPerf.run(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], commission, p[8], p[9], adminId, nowIso, nowIso);
    }

    const insertIncome = db.prepare(`
      INSERT INTO income_items (employee_id, month, item_type, title, amount, paid_status, paid_at, notes, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const m of recentMonths.slice(0, 3)) {
      insertIncome.run(empIds[0], m, 'base_salary', '月度底薪', 1200000, 'paid', `${m}-28T10:00:00.000Z`, '自动结算发放', adminId, nowIso);
      insertIncome.run(empIds[1], m, 'base_salary', '月度底薪', 950000, 'paid', `${m}-28T10:00:00.000Z`, '自动结算发放', adminId, nowIso);
    }
    insertIncome.run(empIds[0], recentMonths[2], 'bonus', '月度交付标兵奖金', 150000, 'paid', `${recentMonths[2]}-28T10:00:00.000Z`, '连续 3 月零返工', adminId, nowIso);
    insertIncome.run(empIds[1], recentMonths[3], 'allowance', '客户拜访交通补贴', 40000, 'unpaid', null, '随本月工资发放', adminId, nowIso);
    insertIncome.run(empIds[2], recentMonths[2], 'base_salary', '月度底薪', 850000, 'paid', `${recentMonths[2]}-28T10:00:00.000Z`, '试用期底薪已发', adminId, nowIso);
  });

  console.log(`[维度 HR] 已初始化默认管理员账号: admin / ${adminPassword}`);
  if (forceDemo) {
    console.log('[维度 HR] 已写入演示数据（示例员工账号 13800138001 ~ 13800138003，密码均为 Weidu123!）。正式使用前可运行 npm run db:clean 清空示例数据。');
  }
}
