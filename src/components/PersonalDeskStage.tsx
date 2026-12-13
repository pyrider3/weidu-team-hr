import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Award, Download, Moon, RotateCw, Sun } from 'lucide-react';
import {
  computeTenureDays,
  loadPhotoElement,
  paintBackCanvas,
  paintFrontCanvas,
  resolveDefaultTier
} from '../lib/badgeCanvas';
import { formatYuan } from '../lib/format';
import { getNowHourFloat, getSkyState } from '../lib/skyTheme';
import { playClick, playFlip } from '../lib/sound';
import type { EmployeeProfile } from '../types';

export interface DeskSeriesPoint {
  month: string;
  confirmedPerformance: number;
  totalIncome: number;
}

interface PersonalDeskStageProps {
  employee: EmployeeProfile;
  currentMonthPerformance: number;
  currentMonthIncome: number;
  totalPerformance: number;
  totalDeals: number;
  monthlySeries: DeskSeriesPoint[];
  privacyMasked: boolean;
  onDownloadBadge?: () => void;
  onDownloadPoster?: () => void;
  posterSaving?: boolean;
}

type DeskCamId = 'overview' | 'monitor' | 'badge' | 'trophy';

const DESK_CAMERA_PRESETS: Array<{
  id: DeskCamId;
  label: string;
  pos: readonly [number, number, number];
  target: readonly [number, number, number];
}> = [
  { id: 'overview', label: '全景工位', pos: [0.35, 2.35, 4.35], target: [0, 0.72, -0.05] },
  { id: 'monitor', label: '桌面大屏', pos: [0.0, 1.32, 2.35], target: [0, 0.92, -0.42] },
  { id: 'badge', label: '通行证', pos: [1.55, 1.05, 2.25], target: [1.45, 0.76, 0.25] },
  { id: 'trophy', label: '荣誉摆件', pos: [-1.45, 1.02, 2.15], target: [-1.48, 0.62, 0.16] }
];

export function resolveMilestoneLevel(totalPerformanceCents: number, totalDeals: number): {
  level: 0 | 1 | 2 | 3;
  title: string;
  nextLabel: string;
  progressPct: number;
} {
  if (totalPerformanceCents >= 10000000) {
    return {
      level: 3,
      title: '传奇金方碑 · 突破 10 万',
      nextLabel: '最高荣誉摆件已解锁',
      progressPct: 100
    };
  }
  if (totalPerformanceCents >= 5000000) {
    return {
      level: 2,
      title: '双环星轨仪 · 突破 5 万',
      nextLabel: `距解锁金色超立方体还差 ${formatYuan(10000000 - totalPerformanceCents)}`,
      progressPct: Math.round((totalPerformanceCents / 10000000) * 100)
    };
  }
  if (totalPerformanceCents > 0 || totalDeals > 0) {
    return {
      level: 1,
      title: '苍穹棱镜 · 首单点亮',
      nextLabel: `距解锁双环星轨仪还差 ${formatYuan(5000000 - totalPerformanceCents)}`,
      progressPct: Math.max(12, Math.round((totalPerformanceCents / 5000000) * 100))
    };
  }
  return {
    level: 0,
    title: '晶胚坐标 · 待首单激活',
    nextLabel: '达成首笔确认业绩即可点亮',
    progressPct: 8
  };
}

function paintMonitorCanvas(
  canvas: HTMLCanvasElement,
  employee: EmployeeProfile,
  currentPerf: number,
  currentIncome: number,
  totalPerf: number,
  series: DeskSeriesPoint[],
  privacyMasked: boolean
): void {
  const W = 1024;
  const H = 448;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#050814');
  bg.addColorStop(0.55, '#0b1428');
  bg.addColorStop(1, '#09111f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Grid overlay
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let x = 64; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 64; y < H; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Header strip
  const tenure = computeTenureDays(employee.hireDate);
  ctx.fillStyle = '#60a5fa';
  ctx.font = '700 18px ui-monospace, monospace';
  ctx.fillText(`DIMENSION WORKSTATION  //  ${employee.employeeNo || 'PENDING'}`, 44, 54);

  ctx.fillStyle = '#fde68a';
  ctx.textAlign = 'right';
  ctx.font = '600 18px "PingFang SC", sans-serif';
  ctx.fillText(tenure !== null ? `已并肩同行第 ${tenure} 天` : '入职待激活', W - 44, 54);
  ctx.textAlign = 'left';

  // Greeting
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 42px "PingFang SC", sans-serif';
  ctx.fillText(`你好，${employee.name}`, 44, 114);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px "PingFang SC", sans-serif';
  ctx.fillText(`${employee.department} · ${employee.jobTitle}`, 44, 150);

  // Left stats cards
  const valStr = (cents: number) => (privacyMasked ? '¥ ••••••' : formatYuan(cents));
  const metrics = [
    ['本月确认业绩', valStr(currentPerf), '#60a5fa'],
    ['本月预计/实发', valStr(currentIncome), '#e4b85b'],
    ['累计总业绩', valStr(totalPerf), '#4ade80']
  ] as const;

  metrics.forEach(([label, val, color], idx) => {
    const x = 44 + idx * 316;
    const y = 182;
    const cw = 294;
    const ch = 104;
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 16px "PingFang SC", sans-serif';
    ctx.fillText(label, x + 20, y + 34);

    ctx.fillStyle = color;
    ctx.font = '700 28px ui-monospace, "PingFang SC", sans-serif';
    ctx.fillText(val, x + 20, y + 78);
  });

  // Glowing 6-month waveform at bottom
  const gx = 44;
  const gy = 312;
  const gw = W - 88;
  const gh = 96;
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  ctx.beginPath();
  ctx.roundRect(gx, gy, gw, gh, 12);
  ctx.fill();

  const pts = series.length > 0 ? series : [{ month: 'NOW', confirmedPerformance: 0, totalIncome: 0 }];
  const maxPerf = Math.max(100, ...pts.map((p) => p.confirmedPerformance));
  const step = gw / Math.max(1, pts.length - 1);

  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  pts.forEach((pt, i) => {
    const px = pts.length === 1 ? gx + gw / 2 : gx + 24 + i * ((gw - 48) / Math.max(1, pts.length - 1));
    const py = gy + gh - 22 - (pt.confirmedPerformance / maxPerf) * (gh - 42);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  pts.forEach((pt, i) => {
    const px = pts.length === 1 ? gx + gw / 2 : gx + 24 + i * ((gw - 48) / Math.max(1, pts.length - 1));
    const py = gy + gh - 22 - (pt.confirmedPerformance / maxPerf) * (gh - 42);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    ctx.font = '600 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(pt.month.slice(2), px, gy + gh - 6);
  });
  void step;
  ctx.textAlign = 'left';
}

export function PersonalDeskStage({
  employee,
  currentMonthPerformance,
  currentMonthIncome,
  totalPerformance,
  totalDeals,
  monthlySeries,
  privacyMasked,
  onDownloadBadge,
  onDownloadPoster,
  posterSaving = false
}: PersonalDeskStageProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [activeCam, setActiveCam] = useState<DeskCamId>('overview');
  const [nightMode, setNightMode] = useState<boolean>(() => {
    const sky = getSkyState(getNowHourFloat());
    return sky.isDarkSky;
  });

  const milestone = useMemo(
    () => resolveMilestoneLevel(totalPerformance, totalDeals),
    [totalPerformance, totalDeals]
  );

  const tier = useMemo(
    () => resolveDefaultTier(employee, totalPerformance >= 10000000, totalPerformance),
    [employee, totalPerformance]
  );

  const nightRef = useRef(nightMode);
  nightRef.current = nightMode;
  const flipTargetRef = useRef(0);
  const camFlightRef = useRef<{ active: boolean; pos: THREE.Vector3; target: THREE.Vector3 }>({
    active: false,
    pos: new THREE.Vector3(0.35, 2.35, 4.35),
    target: new THREE.Vector3(0, 0.72, -0.05)
  });

  const monitorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const monitorTexRef = useRef<THREE.CanvasTexture | null>(null);
  const badgeFrontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const badgeBackCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const badgeFrontTexRef = useRef<THREE.CanvasTexture | null>(null);
  const badgeBackTexRef = useRef<THREE.CanvasTexture | null>(null);

  const flyToPreset = (camId: DeskCamId) => {
    const preset = DESK_CAMERA_PRESETS.find((c) => c.id === camId) || DESK_CAMERA_PRESETS[0];
    setActiveCam(preset.id);
    const w = viewportRef.current?.clientWidth || 1000;
    const distScale = w < 540 ? 1.32 : 1;
    camFlightRef.current.pos.set(preset.pos[0] * distScale, preset.pos[1] * (w < 540 ? 1.1 : 1), preset.pos[2] * distScale);
    camFlightRef.current.target.set(preset.target[0], preset.target[1], preset.target[2]);
    camFlightRef.current.active = true;
  };

  // Sync live monitor & docked badge textures on prop changes
  useEffect(() => {
    let alive = true;
    if (!monitorCanvasRef.current) {
      monitorCanvasRef.current = document.createElement('canvas');
      monitorCanvasRef.current.width = 1024;
      monitorCanvasRef.current.height = 448;
    }
    paintMonitorCanvas(
      monitorCanvasRef.current,
      employee,
      currentMonthPerformance,
      currentMonthIncome,
      totalPerformance,
      monthlySeries,
      privacyMasked
    );
    if (monitorTexRef.current) monitorTexRef.current.needsUpdate = true;

    if (!badgeFrontCanvasRef.current) {
      badgeFrontCanvasRef.current = document.createElement('canvas');
      badgeFrontCanvasRef.current.width = 1024;
      badgeFrontCanvasRef.current.height = 1520;
    }
    if (!badgeBackCanvasRef.current) {
      badgeBackCanvasRef.current = document.createElement('canvas');
      badgeBackCanvasRef.current.width = 1024;
      badgeBackCanvasRef.current.height = 1520;
    }

    paintBackCanvas(badgeBackCanvasRef.current, employee, tier, totalPerformance);
    if (badgeBackTexRef.current) badgeBackTexRef.current.needsUpdate = true;

    (async () => {
      await paintFrontCanvas(badgeFrontCanvasRef.current!, employee, tier, null);
      if (badgeFrontTexRef.current) badgeFrontTexRef.current.needsUpdate = true;
      if (employee.photoUrl) {
        const img = await loadPhotoElement(employee.photoUrl);
        if (!alive || !img) return;
        await paintFrontCanvas(badgeFrontCanvasRef.current!, employee, tier, img);
        if (badgeFrontTexRef.current) badgeFrontTexRef.current.needsUpdate = true;
      }
    })();

    return () => { alive = false; };
  }, [
    employee,
    currentMonthPerformance,
    currentMonthIncome,
    totalPerformance,
    monthlySeries,
    privacyMasked,
    tier
  ]);

  // Build Three.js First-Person Workstation Scene
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, container.clientWidth);
    const h = Math.max(260, container.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060913');
    scene.fog = new THREE.FogExp2('#060913', 0.045);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 50);
    if (w < 540) {
      camera.position.set(0.45, 2.55, 5.75);
    } else {
      camera.position.set(0.35, 2.35, 4.35);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.4;
    controls.maxDistance = 8.5;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minPolarAngle = 0.25;
    controls.target.set(0, 0.72, -0.05);
    controls.addEventListener('start', () => {
      camFlightRef.current.active = false;
    });

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffbeb', 1.6);
    keyLight.position.set(4, 7, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0006;
    scene.add(keyLight);

    const deskLampLight = new THREE.PointLight('#fbbf24', 2.6, 6.5);
    deskLampLight.position.set(-1.65, 1.55, -0.35);
    scene.add(deskLampLight);

    const monitorGlow = new THREE.PointLight('#60a5fa', 1.5, 4.5);
    monitorGlow.position.set(0, 1.0, 0.2);
    scene.add(monitorGlow);

    // Architectural Window Frame & Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: '#090d18', roughness: 0.7, metalness: 0.2 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.75;
    floor.receiveShadow = true;
    scene.add(floor);

    const windowMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.75,
      roughness: 0.3
    });
    [-2.55, 0, 2.55].forEach((mx) => {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.4, 0.12), windowMat);
      mullion.position.set(mx, 1.4, -1.65);
      scene.add(mullion);
    });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 0.28), windowMat);
    sill.position.set(0, -0.1, -1.6);
    scene.add(sill);

    // Executive Workstation Desk
    const deskGroup = new THREE.Group();
    const deskTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.14, 2.15),
      new THREE.MeshPhysicalMaterial({
        color: '#181c28',
        roughness: 0.34,
        metalness: 0.42,
        clearcoat: 0.45
      })
    );
    deskTop.position.set(0, 0.07, 0);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    // Subtle Titanium Desk Legs
    const legMat = new THREE.MeshStandardMaterial({ color: '#0d111a', metalness: 0.85, roughness: 0.22 });
    [[-2.05, -0.82], [2.05, -0.82], [-2.05, 0.82], [2.05, 0.82]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.82, 12), legMat);
      leg.position.set(lx, -0.36, lz);
      deskGroup.add(leg);
    });

    // Recessed Rear LED Accent Strip
    const ledColor = milestone.level >= 3 ? '#fbbf24' : milestone.level >= 1 ? '#3b82f6' : '#38bdf8';
    const deskStrip = new THREE.Mesh(
      new THREE.BoxGeometry(4.42, 0.035, 0.04),
      new THREE.MeshBasicMaterial({ color: ledColor })
    );
    deskStrip.position.set(0, 0.14, -1.04);
    deskGroup.add(deskStrip);

    // Desk Mat + Mechanical Keyboard + Mouse
    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.015, 0.72),
      new THREE.MeshStandardMaterial({ color: '#0f131c', roughness: 0.92 })
    );
    matMesh.position.set(-0.08, 0.148, 0.38);
    matMesh.receiveShadow = true;
    deskGroup.add(matMesh);

    const kbMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.86, 0.04, 0.32),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.25 })
    );
    kbMesh.position.set(-0.18, 0.175, 0.38);
    kbMesh.castShadow = true;
    deskGroup.add(kbMesh);

    const kbGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.26),
      new THREE.MeshBasicMaterial({ color: '#60a5fa', transparent: true, opacity: 0.26 })
    );
    kbGlow.rotation.x = -Math.PI / 2;
    kbGlow.position.set(-0.18, 0.197, 0.38);
    deskGroup.add(kbGlow);

    const mouseMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.045, 0.22),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.5, roughness: 0.25 })
    );
    mouseMesh.position.set(0.46, 0.175, 0.4);
    deskGroup.add(mouseMesh);

    // Designer Arc Desk Lamp (Left-back)
    const lampMat = new THREE.MeshStandardMaterial({ color: '#272c38', metalness: 0.88, roughness: 0.22 });
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.05, 20), lampMat);
    lampBase.position.set(-1.82, 0.165, -0.58);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.35, 12), lampMat);
    lampStem.position.set(-1.82, 0.84, -0.58);
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.035, 0.05), lampMat);
    lampArm.position.set(-1.58, 1.48, -0.46);
    lampArm.rotation.y = -0.35;
    const lampShade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.15, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#e4b85b', metalness: 0.85, roughness: 0.22 })
    );
    lampShade.position.set(-1.36, 1.42, -0.36);
    deskGroup.add(lampBase, lampStem, lampArm, lampShade);

    // Eager Monitor CanvasTexture (1024x448)
    if (!monitorCanvasRef.current) {
      monitorCanvasRef.current = document.createElement('canvas');
      monitorCanvasRef.current.width = 1024;
      monitorCanvasRef.current.height = 448;
      paintMonitorCanvas(
        monitorCanvasRef.current,
        employee,
        currentMonthPerformance,
        currentMonthIncome,
        totalPerformance,
        monthlySeries,
        privacyMasked
      );
    }
    const monitorTex = new THREE.CanvasTexture(monitorCanvasRef.current);
    monitorTex.colorSpace = THREE.SRGBColorSpace;
    monitorTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    monitorTexRef.current = monitorTex;

    // Ultrawide Monitor
    const monitorStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.1), legMat);
    monitorStand.position.set(0, 0.42, -0.52);
    const monitorFoot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.34), legMat);
    monitorFoot.position.set(0, 0.155, -0.46);
    const monitorShell = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 1.02, 0.06),
      new THREE.MeshStandardMaterial({ color: '#0b0f19', metalness: 0.78, roughness: 0.26 })
    );
    monitorShell.position.set(0, 0.94, -0.45);
    monitorShell.castShadow = true;

    const monitorScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.92),
      new THREE.MeshBasicMaterial({ map: monitorTex })
    );
    monitorScreen.position.set(0, 0.94, -0.415);
    deskGroup.add(monitorStand, monitorFoot, monitorShell, monitorScreen);

    // Right Charging Pedestal & Docked Personal Credential Badge (x = +1.52)
    if (!badgeFrontCanvasRef.current) {
      badgeFrontCanvasRef.current = document.createElement('canvas');
      badgeFrontCanvasRef.current.width = 1024;
      badgeFrontCanvasRef.current.height = 1520;
      void paintFrontCanvas(badgeFrontCanvasRef.current, employee, tier, null);
    }
    if (!badgeBackCanvasRef.current) {
      badgeBackCanvasRef.current = document.createElement('canvas');
      badgeBackCanvasRef.current.width = 1024;
      badgeBackCanvasRef.current.height = 1520;
      paintBackCanvas(badgeBackCanvasRef.current, employee, tier, totalPerformance);
    }
    const bFrontTex = new THREE.CanvasTexture(badgeFrontCanvasRef.current);
    bFrontTex.colorSpace = THREE.SRGBColorSpace;
    bFrontTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    badgeFrontTexRef.current = bFrontTex;

    const bBackTex = new THREE.CanvasTexture(badgeBackCanvasRef.current);
    bBackTex.colorSpace = THREE.SRGBColorSpace;
    bBackTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    badgeBackTexRef.current = bBackTex;

    const badgePadRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.02, 12, 36),
      new THREE.MeshBasicMaterial({ color: tier === 'aurora' ? '#fbbf24' : '#60a5fa' })
    );
    badgePadRing.rotation.x = Math.PI / 2;
    badgePadRing.position.set(1.52, 0.16, 0.26);
    deskGroup.add(badgePadRing);

    const cardW = 0.68;
    const cardH = 1.02;
    const r = 0.05;
    const cShape = new THREE.Shape();
    cShape.moveTo(-cardW / 2 + r, -cardH / 2);
    cShape.lineTo(cardW / 2 - r, -cardH / 2);
    cShape.quadraticCurveTo(cardW / 2, -cardH / 2, cardW / 2, -cardH / 2 + r);
    cShape.lineTo(cardW / 2, cardH / 2 - r);
    cShape.quadraticCurveTo(cardW / 2, cardH / 2, cardW / 2 - r, cardH / 2);
    cShape.lineTo(-cardW / 2 + r, cardH / 2);
    cShape.quadraticCurveTo(-cardW / 2, cardH / 2, -cardW / 2, cardH / 2 - r);
    cShape.lineTo(-cardW / 2, -cardH / 2 + r);
    cShape.quadraticCurveTo(-cardW / 2, -cardH / 2, -cardW / 2 + r, -cardH / 2);

    const badgeCoreGeo = new THREE.ExtrudeGeometry(cShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2
    });
    badgeCoreGeo.center();

    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(1.52, 0.78, 0.26);
    const badgeCore = new THREE.Mesh(
      badgeCoreGeo,
      new THREE.MeshPhysicalMaterial({
        color: tier === 'aurora' ? '#241b0f' : '#111827',
        metalness: 0.85,
        roughness: 0.2,
        clearcoat: 1,
        iridescence: 0.7
      })
    );
    badgeCore.castShadow = true;
    const decalGeo = new THREE.PlaneGeometry(cardW - 0.024, cardH - 0.024);
    const frontFace = new THREE.Mesh(decalGeo, new THREE.MeshPhysicalMaterial({ map: bFrontTex, roughness: 0.22, clearcoat: 0.9 }));
    frontFace.position.z = 0.029;
    const backFace = new THREE.Mesh(decalGeo, new THREE.MeshPhysicalMaterial({ map: bBackTex, roughness: 0.26, clearcoat: 0.8 }));
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.029;
    const clasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.075, 0.06),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.18 })
    );
    clasp.position.set(0, cardH / 2 + 0.03, 0);
    badgeGroup.add(badgeCore, frontFace, backFace, clasp);
    deskGroup.add(badgeGroup);

    // Growth-Unlocked Milestone Trophy on Left Pedestal (x = -1.52)
    const trophyPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, 0.07, 28),
      new THREE.MeshStandardMaterial({ color: '#111622', metalness: 0.7, roughness: 0.28 })
    );
    trophyPedestal.position.set(-1.52, 0.175, 0.18);
    deskGroup.add(trophyPedestal);

    const trophyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.015, 10, 36),
      new THREE.MeshBasicMaterial({ color: ledColor })
    );
    trophyRing.rotation.x = Math.PI / 2;
    trophyRing.position.set(-1.52, 0.215, 0.18);
    deskGroup.add(trophyRing);

    const trophyGroup = new THREE.Group();
    trophyGroup.position.set(-1.52, 0.62, 0.18);
    let trophyExtraRing: THREE.Mesh | null = null;

    if (milestone.level === 3) {
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.46, 0.46),
        new THREE.MeshStandardMaterial({ color: '#e4b85b', metalness: 0.92, roughness: 0.16, wireframe: true })
      );
      const inner = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.2, 0),
        new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#d97706', emissiveIntensity: 0.95, metalness: 0.8, roughness: 0.18 })
      );
      trophyGroup.add(outer, inner);
    } else if (milestone.level === 2) {
      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshPhysicalMaterial({ color: '#60a5fa', emissive: '#2563eb', emissiveIntensity: 0.65, roughness: 0.15, clearcoat: 1 })
      );
      trophyExtraRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.34, 0.022, 12, 36),
        new THREE.MeshStandardMaterial({ color: '#93c5fd', metalness: 0.85, roughness: 0.2 })
      );
      trophyGroup.add(core, trophyExtraRing);
    } else if (milestone.level === 1) {
      const prism = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshPhysicalMaterial({ color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.5, roughness: 0.18, clearcoat: 1 })
      );
      trophyGroup.add(prism);
    } else {
      const frosted = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshPhysicalMaterial({ color: '#64748b', transparent: true, opacity: 0.45, roughness: 0.35 })
      );
      trophyGroup.add(frosted);
    }
    deskGroup.add(trophyGroup);

    scene.add(deskGroup);

    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(280, container.clientWidth);
      const nh = Math.max(240, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const bgTarget = new THREE.Color();
    let t = 0;
    let badgeYaw = 0;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const animate = () => {
      t += 0.016;
      const isNight = nightRef.current;

      bgTarget.set(isNight ? '#060913' : '#d8e3f2');
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(bgTarget, 0.12);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }
      keyLight.intensity += ((isNight ? 1.55 : 2.65) - keyLight.intensity) * 0.1;
      deskLampLight.intensity += ((isNight ? 2.9 : 0.65) - deskLampLight.intensity) * 0.1;

      badgeYaw += (flipTargetRef.current - badgeYaw) * 0.12;
      badgeGroup.rotation.y = badgeYaw + (reducedMotion ? 0 : Math.sin(t * 0.9) * 0.18 - 0.22);
      badgeGroup.position.y = 0.78 + (reducedMotion ? 0 : Math.sin(t * 1.5) * 0.032);

      trophyGroup.rotation.y = t * (milestone.level >= 2 ? 0.65 : 0.4);
      trophyGroup.position.y = 0.62 + (reducedMotion ? 0 : Math.sin(t * 1.8) * 0.03);
      if (trophyExtraRing) {
        trophyExtraRing.rotation.x = t * 0.9;
      }

      if (camFlightRef.current.active) {
        camera.position.lerp(camFlightRef.current.pos, 0.085);
        controls.target.lerp(camFlightRef.current.target, 0.085);
        if (camera.position.distanceTo(camFlightRef.current.pos) < 0.05) {
          camFlightRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      pmrem.dispose();
      envTex.dispose();
      monitorTex.dispose();
      bFrontTex.dispose();
      bBackTex.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [milestone.level, tier]);

  return (
    <section className="desk-stage" aria-label="我的维度工位空间">
      <div className="desk-overlay-top">
        <div className="hq3d-hud-pill">
          <span className="iso-live-dot" />
          <strong>我的维度工位 · {employee.employeeNo || '待核号'}</strong>
        </div>

        <div className="hq3d-cam-bar" role="group" aria-label="工位视角切换">
          {DESK_CAMERA_PRESETS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              className={`hq3d-cam-btn${activeCam === cam.id ? ' is-active' : ''}`}
              onClick={() => {
                playClick();
                flyToPreset(cam.id);
              }}
            >
              {cam.label}
            </button>
          ))}
        </div>

        <div className="desk-hud-actions">
          <button
            type="button"
            className="hq3d-hud-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              playFlip();
              flipTargetRef.current = flipTargetRef.current === 0 ? Math.PI : 0;
            }}
          >
            <RotateCw size={12} />
            翻转通行证
          </button>
          <button
            type="button"
            className="hq3d-hud-pill"
            style={{ cursor: 'pointer' }}
            onClick={() => {
              playClick();
              setNightMode((n) => !n);
            }}
          >
            {nightMode ? <Sun size={12} /> : <Moon size={12} />}
            {nightMode ? '切换日间' : '切换夜色'}
          </button>
        </div>
      </div>

      <div className="desk-viewport">
        {webglFailed ? (
          <div style={{ padding: 36, textAlign: 'center', color: '#94a3b8' }}>
            个人维度工位（{employee.name} · {employee.employeeNo || '待核号'}）
          </div>
        ) : (
          <div ref={viewportRef} style={{ width: '100%', height: '100%' }} />
        )}
      </div>

      <div className="desk-footer-bar">
        <div className="milestone-pill">
          <Award size={15} style={{ color: 'var(--wd-gold)', flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--wd-ink)' }}>{milestone.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--wd-ink-muted)' }}>{milestone.nextLabel}</div>
          </div>
        </div>

        <div className="desk-footer-actions">
          {onDownloadBadge ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onDownloadBadge}>
              <Download size={14} />
              导出通行证 PNG
            </button>
          ) : null}
          {onDownloadPoster ? (
            <button type="button" className="btn btn-primary btn-sm" onClick={onDownloadPoster} disabled={posterSaving}>
              <Download size={14} />
              {posterSaving ? '生成海报…' : '保存个人海报 PNG'}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
