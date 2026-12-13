import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { resolveAuthUser } from './auth.js';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }

  return null;
}

export const photoUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_BYTES,
    files: 1
  }
}).single('photo');

export function saveValidatedPhoto(file, uploadDir) {
  if (!file) return null;
  const detected = detectImageType(file.buffer);
  if (!detected) {
    const err = new Error('照片格式不支持，仅支持 JPG、PNG 或 WebP 图片（≤ 5MB）');
    err.statusCode = 400;
    throw err;
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${detected.ext}`;
  fs.writeFileSync(path.join(uploadDir, filename), file.buffer);
  return filename;
}

export function removeStoredPhoto(filename, uploadDir) {
  if (!filename) return;
  const safeName = path.basename(filename);
  const fullPath = path.join(uploadDir, safeName);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function createUploadReadHandler(db, uploadDir) {
  const mimeByExt = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml'
  };

  return (req, res) => {
    const user = resolveAuthUser(db, req);
    if (!user) {
      res.status(401).json({ error: '请先登录' });
      return;
    }

    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName !== req.params.filename) {
      res.status(400).json({ error: '无效的文件名' });
      return;
    }

    if (user.role !== 'admin') {
      const emp = user.employeeId
        ? db.prepare(`SELECT photo_path FROM employees WHERE id = ?`).get(user.employeeId)
        : null;
      if (!emp || emp.photo_path !== safeName) {
        res.status(403).json({ error: '无权访问他人照片' });
        return;
      }
    }

    const fullPath = path.join(uploadDir, safeName);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: '照片不存在' });
      return;
    }

    const ext = path.extname(safeName).toLowerCase();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    if (ext === '.svg') {
      res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
    }
    res.type(mimeByExt[ext] || 'application/octet-stream');
    res.sendFile(safeName, { root: uploadDir, dotfiles: 'allow' });
  };
}
