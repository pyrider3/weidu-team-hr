import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { openDatabase, resolveDataPaths } from './db.js';
import { createAdminRouter } from './routes/admin.js';
import { createAuthRouter } from './routes/auth.js';
import { createMeRouter } from './routes/me.js';
import { createPublicRouter } from './routes/public.js';
import { ensureInitialData } from './seed.js';
import { createUploadReadHandler } from './upload.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export function createApp(options = {}) {
  const { dbPath, uploadDir } = resolveDataPaths(options.dataDir);
  const db = openDatabase(dbPath);
  ensureInitialData(db, uploadDir, { seedDemo: options.seedDemo });

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'weidu-team-hr' });
  });

  app.get('/api/uploads/:filename', createUploadReadHandler(db, uploadDir));
  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/public', createPublicRouter(db, uploadDir));
  app.use('/api/me', createMeRouter(db, uploadDir));
  app.use('/api/admin', createAdminRouter(db, uploadDir));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: '接口不存在' });
  });

  const distDir = path.join(rootDir, 'dist');
  if (fs.existsSync(distDir)) {
    app.use('/assets', express.static(path.join(distDir, 'assets'), {
      dotfiles: 'allow',
      maxAge: '365d',
      immutable: true
    }));
    app.use(express.static(distDir, {
      dotfiles: 'allow',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      }
    }));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile('index.html', { root: distDir, dotfiles: 'allow' });
    });
  }

  return { app, db, dbPath, uploadDir };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number.parseInt(process.env.PORT || '3100', 10);
  const host = process.env.HOST || '0.0.0.0';
  const { app, db } = createApp();
  const server = app.listen(port, host, () => {
    console.log(`[维度 HR] 服务已启动: http://${host}:${port}`);
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore close errors
      }
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
