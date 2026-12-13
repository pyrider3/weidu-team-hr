import fs from 'node:fs';
import { openDatabase, resolveDataPaths } from '../server/db.js';
import { ensureInitialData } from '../server/seed.js';

const { dataDir, dbPath, uploadDir } = resolveDataPaths();

if (fs.existsSync(dataDir)) {
  fs.rmSync(dataDir, { recursive: true, force: true });
}

const db = openDatabase(dbPath);
ensureInitialData(db, uploadDir, { seedDemo: false });
db.close();

console.log(`[维度 HR] 已清空示例数据并重置数据库: ${dbPath}`);
console.log('[维度 HR] 仅保留默认管理员账号与默认入职邀请链接（/onboard/weidu-welcome）。');
