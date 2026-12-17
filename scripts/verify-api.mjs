import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/index.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'weidu-hr-verify-'));
const { app, db } = createApp({ dataDir: tmpDir, seedDemo: true });

const VALID_PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex'
);

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

async function run() {
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const unauthMe = await fetch(`${baseUrl}/api/me/profile`);
    assert.equal(unauthMe.status, 401);

    const unauthAdmin = await fetch(`${baseUrl}/api/admin/dashboard`);
    assert.equal(unauthAdmin.status, 401);

    const adminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: process.env.ADMIN_PASSWORD || 'Weidu@2026' })
    });
    assert.equal(adminLogin.status, 200);
    const adminCookie = extractCookie(adminLogin);
    assert.ok(adminCookie.includes('weidu_sid='));

    const invRes = await fetch(`${baseUrl}/api/admin/invites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        label: '自动化测试入职通道',
        defaultDepartment: '技术研发',
        defaultJobTitle: '测试工程师',
        maxUses: 5
      })
    });
    assert.equal(invRes.status, 201);
    const { invite } = await invRes.json();

    const noPhotoFd = new FormData();
    noPhotoFd.append('name', '无照片测试');
    noPhotoFd.append('gender', '男');
    noPhotoFd.append('phone', '13700137007');
    noPhotoFd.append('birthDate', '2000-01-01');
    noPhotoFd.append('educationLevel', '本科');
    noPhotoFd.append('school', '测试大学');
    noPhotoFd.append('major', '计算机');
    noPhotoFd.append('password', 'Test1234!');

    const noPhotoRes = await fetch(`${baseUrl}/api/public/onboard/${invite.token}`, {
      method: 'POST',
      body: noPhotoFd
    });
    assert.equal(noPhotoRes.status, 400);
    const noPhotoErr = await noPhotoRes.json();
    assert.ok(String(noPhotoErr.error || '').includes('照片'));

    const badFd = new FormData();
    badFd.append('name', '非法图片测试');
    badFd.append('gender', '男');
    badFd.append('phone', '13700137009');
    badFd.append('birthDate', '2000-01-01');
    badFd.append('educationLevel', '本科');
    badFd.append('school', '测试大学');
    badFd.append('major', '计算机');
    badFd.append('password', 'Test1234!');
    badFd.append('photo', new Blob(['<svg><script>alert(1)</script></svg>'], { type: 'image/svg+xml' }), 'evil.svg');

    const badUploadRes = await fetch(`${baseUrl}/api/public/onboard/${invite.token}`, {
      method: 'POST',
      body: badFd
    });
    assert.equal(badUploadRes.status, 400);

    const goodFd = new FormData();
    goodFd.append('name', '张测试');
    goodFd.append('gender', '女');
    goodFd.append('phone', '13700137008');
    goodFd.append('birthDate', '1998-05-10');
    goodFd.append('educationLevel', '硕士');
    goodFd.append('school', '中山大学');
    goodFd.append('major', '软件工程');
    goodFd.append('password', 'Test1234!');
    goodFd.append('photo', new Blob([VALID_PNG], { type: 'image/png' }), 'avatar.png');

    const onboardRes = await fetch(`${baseUrl}/api/public/onboard/${invite.token}`, {
      method: 'POST',
      body: goodFd
    });
    assert.equal(onboardRes.status, 201);
    const onboardData = await onboardRes.json();
    assert.equal(onboardData.employee.status, 'pending');
    assert.ok(onboardData.employee.age >= 27);
    const newEmpId = onboardData.employee.id;
    const newEmpPhotoUrl = onboardData.employee.photoUrl;

    const dupRes = await fetch(`${baseUrl}/api/public/onboard/${invite.token}`, {
      method: 'POST',
      body: goodFd
    });
    assert.equal(dupRes.status, 409);

    const approveRes = await fetch(`${baseUrl}/api/admin/onboarding/${newEmpId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        employeeNo: '',
        department: '技术研发',
        jobTitle: '全栈开发',
        hireDate: '2026-12-01',
        status: 'active',
        baseSalaryYuan: 10000,
        defaultCommissionRate: 0.15,
        reviewNote: '欢迎加入'
      })
    });
    assert.equal(approveRes.status, 200);
    const approved = await approveRes.json();
    assert.equal(approved.employee.employeeNo, 'WD-004');

    const month = '2026-12';
    const p1 = await fetch(`${baseUrl}/api/admin/performance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        employeeId: newEmpId,
        projectName: '测试项目A',
        clientName: '客户甲',
        category: '系统定制',
        dealDate: '2026-12-05',
        settlementMonth: month,
        performanceAmountYuan: 20000,
        commissionRate: 0.15,
        status: 'confirmed'
      })
    });
    assert.equal(p1.status, 201);

    const p2 = await fetch(`${baseUrl}/api/admin/performance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        employeeId: newEmpId,
        projectName: '作废项目B',
        clientName: '客户乙',
        category: '官网焕新',
        dealDate: '2026-12-06',
        settlementMonth: month,
        performanceAmountYuan: 10000,
        commissionRate: 0.15,
        status: 'void'
      })
    });
    assert.equal(p2.status, 201);

    await fetch(`${baseUrl}/api/admin/payroll/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        employeeId: newEmpId,
        month,
        itemType: 'bonus',
        title: '上线激励',
        amountYuan: 1500,
        notes: ''
      })
    });

    await fetch(`${baseUrl}/api/admin/payroll/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        employeeId: newEmpId,
        month,
        itemType: 'deduction',
        title: '社保个人部分',
        amountYuan: 500,
        notes: ''
      })
    });

    const empLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: '13700137008', password: 'Test1234!' })
    });
    assert.equal(empLogin.status, 200);
    const empCookie = extractCookie(empLogin);

    const meProf = await fetch(`${baseUrl}/api/me/profile`, { headers: { Cookie: empCookie } });
    assert.equal(meProf.status, 200);
    const meProfData = await meProf.json();
    assert.equal(meProfData.employee.employeeNo, 'WD-004');

    const mePayroll = await fetch(`${baseUrl}/api/me/payroll?month=${month}`, {
      headers: { Cookie: empCookie }
    });
    assert.equal(mePayroll.status, 200);
    const payrollJson = await mePayroll.json();
    assert.equal(payrollJson.summary.confirmedPerformance, 2000000);
    assert.equal(payrollJson.summary.totalIncome, 1400000);

    const forbiddenAdmin = await fetch(`${baseUrl}/api/admin/employees`, { headers: { Cookie: empCookie } });
    assert.equal(forbiddenAdmin.status, 403);

    const ownPhoto = await fetch(`${baseUrl}${newEmpPhotoUrl}`, { headers: { Cookie: empCookie } });
    assert.equal(ownPhoto.status, 200);

    const otherPhoto = await fetch(`${baseUrl}/api/uploads/seed-wd001.svg`, { headers: { Cookie: empCookie } });
    assert.equal(otherPhoto.status, 403);

    const settleRes = await fetch(`${baseUrl}/api/admin/payroll/settle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ month, employeeIds: [newEmpId] })
    });
    assert.equal(settleRes.status, 200);

    const csvRes = await fetch(`${baseUrl}/api/admin/payroll/export?month=${month}`, {
      headers: { Cookie: adminCookie }
    });
    assert.equal(csvRes.status, 200);
    assert.ok((csvRes.headers.get('content-type') || '').includes('text/csv'));
    const csvBuf = Buffer.from(await csvRes.arrayBuffer());
    assert.equal(csvBuf[0], 0xef);
    assert.equal(csvBuf[1], 0xbb);
    assert.equal(csvBuf[2], 0xbf);
    const csvText = csvBuf.toString('utf8');
    assert.ok(csvText.includes('WD-004') && csvText.includes('14000.00'));

    console.log('✅ 所有 10 组 API 自动化验证通过！');
  } finally {
    server.close();
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('❌ API 验证失败:', err);
  process.exit(1);
});
