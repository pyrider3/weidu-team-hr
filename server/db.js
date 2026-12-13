import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function resolveDataPaths(dataDirOverride) {
  const dataDir = path.resolve(dataDirOverride || process.env.DATA_DIR || './data');
  const dbPath = path.join(dataDir, 'weidu-hr.db');
  const uploadDir = path.join(dataDir, 'uploads');
  return { dataDir, dbPath, uploadDir };
}

export function openDatabase(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  initSchema(db);
  return db;
}

export function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invite_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      default_department TEXT NOT NULL DEFAULT '技术研发',
      default_job_title TEXT NOT NULL DEFAULT 'AI 交付工程师',
      max_uses INTEGER,
      used_count INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_by INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_no TEXT UNIQUE,
      name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('男', '女', '其他')),
      photo_path TEXT,
      phone TEXT NOT NULL UNIQUE,
      birth_date TEXT,
      age_manual INTEGER,
      education_level TEXT NOT NULL,
      school TEXT NOT NULL,
      major TEXT NOT NULL,
      department TEXT NOT NULL DEFAULT '交付团队',
      job_title TEXT NOT NULL DEFAULT '正式成员',
      hire_date TEXT,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'probation', 'active', 'resigned', 'rejected')),
      base_salary INTEGER NOT NULL DEFAULT 0,
      default_commission_rate REAL NOT NULL DEFAULT 0.15,
      invite_id INTEGER REFERENCES invite_links(id) ON DELETE SET NULL,
      review_note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'employee')),
      employee_id INTEGER UNIQUE REFERENCES employees(id) ON DELETE CASCADE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS performance_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      project_name TEXT NOT NULL,
      client_name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '系统定制',
      deal_date TEXT NOT NULL,
      settlement_month TEXT NOT NULL,
      performance_amount INTEGER NOT NULL CHECK(performance_amount >= 0),
      commission_rate REAL NOT NULL CHECK(commission_rate >= 0 AND commission_rate <= 1),
      commission_amount INTEGER NOT NULL CHECK(commission_amount >= 0),
      status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('pending', 'confirmed', 'void')),
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS income_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      month TEXT NOT NULL,
      item_type TEXT NOT NULL CHECK(item_type IN ('base_salary', 'bonus', 'allowance', 'reimbursement', 'deduction', 'other')),
      title TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK(amount >= 0),
      paid_status TEXT NOT NULL DEFAULT 'unpaid' CHECK(paid_status IN ('unpaid', 'paid')),
      paid_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_employees_status ON employees(status);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_perf_emp_month ON performance_records(employee_id, settlement_month);
    CREATE INDEX IF NOT EXISTS idx_income_emp_month ON income_items(employee_id, month);
  `);

  db.prepare(`INSERT OR IGNORE INTO meta (key, value) VALUES ('next_employee_seq', '1')`).run();
}

export function runInTransaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

export function peekNextEmployeeNo(db) {
  const row = db.prepare(`SELECT value FROM meta WHERE key = 'next_employee_seq'`).get();
  let seq = Math.max(1, Number.parseInt(row?.value ?? '1', 10) || 1);
  const checkStmt = db.prepare(`SELECT 1 FROM employees WHERE employee_no = ?`);
  while (checkStmt.get(`WD-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  return `WD-${String(seq).padStart(3, '0')}`;
}

export function allocateEmployeeNo(db, requestedNo) {
  const trimmed = typeof requestedNo === 'string' ? requestedNo.trim().toUpperCase() : '';
  const checkStmt = db.prepare(`SELECT id FROM employees WHERE employee_no = ?`);

  if (trimmed) {
    const existing = checkStmt.get(trimmed);
    if (existing) {
      const err = new Error(`工号 ${trimmed} 已被占用`);
      err.statusCode = 409;
      throw err;
    }
    const match = /^WD-(\d+)$/.exec(trimmed);
    if (match) {
      const num = Number.parseInt(match[1], 10);
      const currentRow = db.prepare(`SELECT value FROM meta WHERE key = 'next_employee_seq'`).get();
      const currentSeq = Number.parseInt(currentRow?.value ?? '1', 10) || 1;
      if (num >= currentSeq) {
        db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('next_employee_seq', ?)`).run(String(num + 1));
      }
    }
    return trimmed;
  }

  const row = db.prepare(`SELECT value FROM meta WHERE key = 'next_employee_seq'`).get();
  let seq = Math.max(1, Number.parseInt(row?.value ?? '1', 10) || 1);
  while (checkStmt.get(`WD-${String(seq).padStart(3, '0')}`)) {
    seq += 1;
  }
  const assigned = `WD-${String(seq).padStart(3, '0')}`;
  db.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('next_employee_seq', ?)`).run(String(seq + 1));
  return assigned;
}
