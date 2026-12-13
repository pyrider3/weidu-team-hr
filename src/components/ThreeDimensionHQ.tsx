import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowRight, Clock, Pause, Play, Sparkles, UserCheck } from 'lucide-react';
import { formatYuan } from '../lib/format';
import { loadPhotoElement, paintMiniBadgeCanvas, resolveDefaultTier, type BadgeTier } from '../lib/badgeCanvas';
import { getNowHourFloat, getSkyState } from '../lib/skyTheme';
import { playClick, playTick } from '../lib/sound';
import type { EmployeeProfile } from '../types';

export interface OfficeRankingItem {
  employee: EmployeeProfile;
  confirmedPerformance: number;
  dealCount: number;
  commissionTotal: number;
  totalIncome: number;
  paidStatus: 'paid' | 'unpaid';
}

interface ThreeDimensionHQProps {
  rankings: OfficeRankingItem[];
  pendingApplicants: EmployeeProfile[];
  monthLabel: string;
  onSelectEmployee: (id: number) => void;
  onGoOnboarding: () => void;
}

interface Seat3D {
  x: number;
  y: number;
  z: number;
  zone: string;
}

const SEATS_BY_DEPT: Record<string, Seat3D[]> = {
  研发: [
    { x: -1.9, y: 2.35, z: -1.2, zone: '2F · 技术研发室' },
    { x: -0.7, y: 2.35, z: -1.4, zone: '2F · 技术研发室' },
    { x: -2.1, y: 2.35, z: 0.3, zone: '2F · 技术研发室' }
  ],
  设计: [
    { x: 1.4, y: 2.35, z: -1.2, zone: '2F · 产品设计室' },
    { x: 2.1, y: 2.35, z: 0.2, zone: '2F · 产品设计室' }
  ],
  运营: [
    { x: -1.6, y: 0.25, z: 0.7, zone: '1F · 客户成功室' },
    { x: -0.6, y: 0.25, z: 1.3, zone: '1F · 客户成功室' }
  ]
};

const FALLBACK_SEATS: Seat3D[] = [
  { x: -1.9, y: 2.35, z: -1.2, zone: '2F · 技术研发室' },
  { x: 1.4, y: 2.35, z: -1.2, zone: '2F · 产品设计室' },
  { x: -1.6, y: 0.25, z: 0.7, zone: '1F · 客户成功室' },
  { x: -0.7, y: 2.35, z: -1.4, zone: '2F · 技术研发室' },
  { x: 2.1, y: 2.35, z: 0.2, zone: '2F · 产品设计室' },
  { x: -0.6, y: 0.25, z: 1.3, zone: '1F · 客户成功室' },
  { x: -2.1, y: 2.35, z: 0.3, zone: '2F · 技术研发室' },
  { x: 0.4, y: 2.35, z: 1.1, zone: '2F · 中央协同区' }
];

const LOBBY_SEATS: Seat3D[] = [
  { x: 1.5, y: 0.25, z: 1.1, zone: '1F · 入职接待大厅' },
  { x: 2.2, y: 0.25, z: 0.5, zone: '1F · 入职接待大厅' },
  { x: 0.9, y: 0.25, z: 1.6, zone: '1F · 入职接待大厅' }
];

const CAMERA_PRESETS = [
  { id: 'overview', label: '全景', pos: [10.8, 8.6, 11.4] as const, target: [0, 1.8, 0] as const },
  { id: 'rd', label: '研发 2F', pos: [-5.8, 5.2, 4.6] as const, target: [-1.4, 2.5, -0.8] as const },
  { id: 'design', label: '设计 2F', pos: [5.8, 5.0, 4.8] as const, target: [1.6, 2.5, -0.5] as const },
  { id: 'ops', label: '运营 1F', pos: [-5.4, 3.0, 5.6] as const, target: [-1.1, 0.7, 0.9] as const },
  { id: 'lobby', label: '入职大厅', pos: [5.4, 3.0, 5.8] as const, target: [1.5, 0.7, 1.0] as const }
];

export function ThreeDimensionHQ({
  rankings,
  pendingApplicants,
  monthLabel,
  onSelectEmployee,
  onGoOnboarding
}: ThreeDimensionHQProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [webglFailed, setWebglFailed] = useState(false);

  const [hourFloat, setHourFloat] = useState<number>(() => getNowHourFloat());
  const [isLiveTime, setIsLiveTime] = useState(true);
  const [isPlayingCycle, setIsPlayingCycle] = useState(false);
  const [activeId, setActiveId] = useState<number | null>(() => rankings[0]?.employee.id ?? null);
  const [activeCam, setActiveCam] = useState('overview');

  const sky = useMemo(() => getSkyState(hourFloat), [hourFloat]);
  const skyRef = useRef(sky);
  skyRef.current = sky;

  useEffect(() => {
    if (!rankings.some((r) => r.employee.id === activeId)) {
      setActiveId(rankings[0]?.employee.id ?? null);
    }
  }, [rankings, activeId]);

  useEffect(() => {
    if (!isLiveTime || isPlayingCycle) return undefined;
    const t = window.setInterval(() => setHourFloat(getNowHourFloat()), 30000);
    return () => window.clearInterval(t);
  }, [isLiveTime, isPlayingCycle]);

  useEffect(() => {
    if (!isPlayingCycle) return undefined;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setHourFloat((prev) => (prev + dt * 1.1) % 24);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlayingCycle]);

  const seatedEmployees = useMemo(() => {
    const used = new Set<string>();
    const pickSeat = (dept: string, idx: number): Seat3D => {
      let candidates = FALLBACK_SEATS;
      if (dept.includes('研发') || dept.includes('技术')) candidates = [...SEATS_BY_DEPT.研发, ...FALLBACK_SEATS];
      else if (dept.includes('设计') || dept.includes('产品')) candidates = [...SEATS_BY_DEPT.设计, ...FALLBACK_SEATS];
      else if (dept.includes('运营') || dept.includes('客户') || dept.includes('市场')) candidates = [...SEATS_BY_DEPT.运营, ...FALLBACK_SEATS];

      for (const s of candidates) {
        const k = `${s.x},${s.y},${s.z}`;
        if (!used.has(k)) {
          used.add(k);
          return s;
        }
      }
      return FALLBACK_SEATS[idx % FALLBACK_SEATS.length];
    };

    return rankings.map((r, idx) => ({
      ...r,
      rank: idx + 1,
      seat: pickSeat(r.employee.department, idx)
    }));
  }, [rankings]);

  const maxPerf = Math.max(1, ...seatedEmployees.map((s) => s.confirmedPerformance));
  const selectedItem = seatedEmployees.find((s) => s.employee.id === activeId) || seatedEmployees[0] || null;

  const camFlightRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(10.8, 8.6, 11.4),
    target: new THREE.Vector3(0, 1.8, 0)
  });

  const flyTo = (pos: readonly [number, number, number], target: readonly [number, number, number], camId = '') => {
    if (camId) setActiveCam(camId);
    camFlightRef.current.pos.set(pos[0], pos[1], pos[2]);
    camFlightRef.current.target.set(target[0], target[1], target[2]);
    camFlightRef.current.active = true;
  };

  // Build Three.js 3D HQ Scene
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
    const w = Math.max(320, container.clientWidth);
    const h = Math.max(280, container.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070b15');
    scene.fog = new THREE.FogExp2('#070b15', 0.026);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);
    if (w < 540) {
      camera.position.set(12.6, 9.6, 13.4);
    } else {
      camera.position.set(10.8, 8.6, 11.4);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5.2;
    controls.maxDistance = 21;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.target.set(0, 1.8, 0);
    controls.addEventListener('start', () => {
      camFlightRef.current.active = false;
    });

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.7);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fffbeb', 2.4);
    sunLight.position.set(8, 12, 6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 34;
    const d = 8.5;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Interior warm PointLights (glow on at dusk/night)
    const interiorLights = [
      new THREE.PointLight('#fbbf24', 0, 7.5),
      new THREE.PointLight('#fbbf24', 0, 7.5),
      new THREE.PointLight('#60a5fa', 0, 7.5),
      new THREE.PointLight('#fbbf24', 0, 7.5)
    ];
    interiorLights[0].position.set(-1.5, 3.6, -0.4);
    interiorLights[1].position.set(1.5, 3.6, -0.4);
    interiorLights[2].position.set(-1.5, 1.6, 0.5);
    interiorLights[3].position.set(1.5, 1.6, 0.5);
    interiorLights.forEach((l) => scene.add(l));

    // Architectural Plinth & Ground Grid
    const plinthGeo = new THREE.BoxGeometry(9.6, 0.5, 8.0);
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#111622', metalness: 0.45, roughness: 0.42 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.25;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const rimStripGeo = new THREE.BoxGeometry(9.66, 0.06, 8.06);
    const rimStripMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#3b82f6',
      emissiveIntensity: 0.8
    });
    const rimStrip = new THREE.Mesh(rimStripGeo, rimStripMat);
    rimStrip.position.y = -0.05;
    scene.add(rimStrip);

    const grid = new THREE.GridHelper(28, 28, '#1e293b', '#0f172a');
    grid.position.y = -0.51;
    scene.add(grid);

    // Architectural Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.6 });
    const treeGroup = new THREE.Group();
    [[-3.9, -2.7], [-3.9, 2.5], [3.9, -2.6], [3.9, 2.7]].forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 8), trunkMat);
      trunk.position.set(tx, 0.32, tz);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), leafMat);
      crown.position.set(tx, 0.9, tz);
      crown.castShadow = true;
      treeGroup.add(trunk, crown);
    });
    scene.add(treeGroup);

    // 2-Story Dimension HQ Building
    const bldgGroup = new THREE.Group();
    const slabMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 0.72 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#090d16', metalness: 0.8, roughness: 0.25 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.18,
      roughness: 0.08,
      metalness: 0.1,
      reflectivity: 0.9,
      side: THREE.DoubleSide
    });

    // 1F & 2F Floors
    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 4.8), woodMat);
    floor1.position.y = 0.08;
    floor1.receiveShadow = true;
    bldgGroup.add(floor1);

    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 4.8), woodMat);
    floor2.position.y = 2.2;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    bldgGroup.add(floor2);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 5.0), slabMat);
    roof.position.y = 4.35;
    roof.castShadow = true;
    roof.receiveShadow = true;
    bldgGroup.add(roof);

    // Steel corner pillars + center divider
    [[-3.02, -2.32], [3.02, -2.32], [-3.02, 2.32], [3.02, 2.32], [0, -2.32], [0, 2.32]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.14), frameMat);
      col.position.set(px, 2.18, pz);
      col.castShadow = true;
      bldgGroup.add(col);
    });

    // Glass Curtain Walls (back + sides, leaving front open-cutaway look + subtle front low rail)
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 4.15), glassMat);
    backGlass.position.set(0, 2.2, -2.36);
    bldgGroup.add(backGlass);

    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 4.15), glassMat);
    leftGlass.rotation.y = Math.PI / 2;
    leftGlass.position.set(-3.04, 2.2, 0);
    bldgGroup.add(leftGlass);

    const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 4.15), glassMat);
    rightGlass.rotation.y = Math.PI / 2;
    rightGlass.position.set(3.04, 2.2, 0);
    bldgGroup.add(rightGlass);

    // Rooftop Solar Array
    const solarMat = new THREE.MeshStandardMaterial({ color: '#172554', metalness: 0.85, roughness: 0.18 });
    [-1.4, 1.4].forEach((sx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.15), solarMat);
      panel.position.set(sx, 4.55, -0.7);
      panel.rotation.x = 0.22;
      panel.castShadow = true;
      bldgGroup.add(panel);
    });

    // Floating Spinning Gold Dimension Core Sculpture on Roof
    const coreGroup = new THREE.Group();
    coreGroup.position.set(0, 5.28, 0);
    const outerCube = new THREE.Mesh(
      new THREE.BoxGeometry(0.88, 0.88, 0.88),
      new THREE.MeshStandardMaterial({ color: '#e4b85b', metalness: 0.9, roughness: 0.18, wireframe: true })
    );
    const innerCube = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({ color: '#fde68a', emissive: '#c59a3a', emissiveIntensity: 0.9, metalness: 0.8, roughness: 0.2 })
    );
    coreGroup.add(outerCube, innerCube);
    bldgGroup.add(coreGroup);

    // Dynamic Employee 3D Desks & Floating 3D Badges
    const pinProjectables: Array<{ key: string; worldPos: THREE.Vector3 }> = [];
    const deskMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.4, roughness: 0.35 });
    const miniClaspMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.22 });
    const floatingBadges: Array<{ group: THREE.Group; baseY: number; phaseOffset: number; yawAmp: number }> = [];
    const disposableTextures: THREE.CanvasTexture[] = [];
    let sceneAlive = true;

    const addFloatingBadge = (
      emp: EmployeeProfile,
      tier: BadgeTier,
      accentHex: string,
      px: number,
      floorY: number,
      pz: number,
      hoverAltitude: number,
      idx: number,
      subtitle?: string
    ) => {
      // Glowing holographic floor ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.018, 10, 32),
        new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, floorY + 0.02, pz);
      bldgGroup.add(ring);

      // Subtle vertical energy beam
      const tether = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.018, hoverAltitude, 8),
        new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      tether.position.set(px, floorY + hoverAltitude * 0.5, pz);
      bldgGroup.add(tether);

      // Mini 3D Badge CanvasTexture (paint sync BEFORE CanvasTexture creation)
      const miniCanvas = document.createElement('canvas');
      paintMiniBadgeCanvas(miniCanvas, emp, tier, null, subtitle);
      const tex = new THREE.CanvasTexture(miniCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      disposableTextures.push(tex);

      if (emp.photoUrl) {
        void loadPhotoElement(emp.photoUrl).then((img) => {
          if (!sceneAlive || !img) return;
          paintMiniBadgeCanvas(miniCanvas, emp, tier, img, subtitle);
          tex.needsUpdate = true;
        });
      }

      const badgeGroup = new THREE.Group();
      const baseY = floorY + hoverAltitude + 0.44;
      badgeGroup.position.set(px, baseY, pz);

      const core = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.84, 0.044),
        new THREE.MeshPhysicalMaterial({
          color: tier === 'aurora' ? '#231b10' : '#0f172a',
          metalness: 0.82,
          roughness: 0.22,
          clearcoat: 0.9,
          iridescence: tier === 'aurora' ? 0.8 : 0.4
        })
      );
      core.castShadow = true;
      badgeGroup.add(core);

      const faceGeo = new THREE.PlaneGeometry(0.52, 0.8);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.26,
        metalness: 0.14
      });
      const front = new THREE.Mesh(faceGeo, faceMat);
      front.position.z = 0.025;
      const back = new THREE.Mesh(faceGeo, faceMat);
      back.rotation.y = Math.PI;
      back.position.z = -0.025;
      badgeGroup.add(front, back);

      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.065), miniClaspMat);
      clasp.position.set(0, 0.44, 0);
      badgeGroup.add(clasp);

      bldgGroup.add(badgeGroup);
      floatingBadges.push({
        group: badgeGroup,
        baseY,
        phaseOffset: idx * 0.85,
        yawAmp: 0.42
      });

      return baseY + 0.56;
    };

    seatedEmployees.forEach((item, idx) => {
      const { x, y, z } = item.seat;
      const isTop = item.rank === 1 && item.confirmedPerformance > 0;
      const ratio = item.confirmedPerformance / maxPerf;
      const hoverH = 0.32 + ratio * 0.42;
      const tier = resolveDefaultTier(item.employee, isTop, item.confirmedPerformance);
      const accentHex = isTop ? '#fbbf24' : '#3b82f6';

      const desk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.56), deskMat);
      desk.position.set(x, y + 0.32, z);
      desk.castShadow = true;
      desk.receiveShadow = true;
      bldgGroup.add(desk);

      const pinTopY = addFloatingBadge(item.employee, tier, accentHex, x, y + 0.36, z, hoverH, idx);
      pinProjectables.push({
        key: `emp-${item.employee.id}`,
        worldPos: new THREE.Vector3(x, pinTopY, z)
      });
    });

    // Pending Applicants Floating 3D Badges in 1F Lobby
    pendingApplicants.slice(0, 3).forEach((app, idx) => {
      const s = LOBBY_SEATS[idx % LOBBY_SEATS.length];
      const pinTopY = addFloatingBadge(app, 'frost', '#f59e0b', s.x, s.y, s.z, 0.42, seatedEmployees.length + idx, '1F 待铸号');
      pinProjectables.push({
        key: `pend-${app.id}`,
        worldPos: new THREE.Vector3(s.x, pinTopY, s.z)
      });
    });

    scene.add(bldgGroup);

    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(260, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const projVec = new THREE.Vector3();
    const bgColor = new THREE.Color();
    let t = 0;

    const animate = () => {
      t += 0.016;
      const curSky = skyRef.current;

      // Update Real-Time 3D Sky & Lighting from Timeline
      bgColor.set(curSky.isDarkSky ? '#060811' : curSky.skyTop);
      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(bgColor, 0.15);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
      }

      const sunAngle = ((curSky.hourFloat - 6) / 12) * Math.PI;
      const isDay = curSky.hourFloat >= 5.5 && curSky.hourFloat <= 18.8;
      if (isDay) {
        sunLight.position.set(Math.cos(sunAngle) * -11, Math.max(2.5, Math.sin(sunAngle) * 13), 6);
        sunLight.color.set(curSky.phase === 'dusk' || curSky.phase === 'dawn' ? '#fdba74' : '#fffbeb');
        sunLight.intensity = curSky.phase === 'dusk' || curSky.phase === 'dawn' ? 1.9 : 2.5;
      } else {
        sunLight.position.set(-7, 10, -5);
        sunLight.color.set('#60a5fa');
        sunLight.intensity = 0.85;
      }

      const glowTarget = curSky.windowGlow > 0.3 ? 3.2 : 0.25;
      interiorLights.forEach((l) => {
        l.intensity += (glowTarget - l.intensity) * 0.12;
      });

      // Spin Roof Hypercube & Levitate Floating 3D Badges
      coreGroup.rotation.y = t * 0.45;
      coreGroup.rotation.x = Math.sin(t * 0.6) * 0.18;
      coreGroup.position.y = 5.26 + Math.sin(t * 1.4) * 0.09;
      floatingBadges.forEach((b) => {
        b.group.position.y = b.baseY + Math.sin(t * 1.6 + b.phaseOffset) * 0.045;
        b.group.rotation.y = Math.sin(t * 0.8 + b.phaseOffset) * b.yawAmp;
      });

      // Smooth camera flight
      if (camFlightRef.current.active) {
        camera.position.lerp(camFlightRef.current.pos, 0.08);
        controls.target.lerp(camFlightRef.current.target, 0.08);
        if (camera.position.distanceTo(camFlightRef.current.pos) < 0.08) {
          camFlightRef.current.active = false;
        }
      }
      controls.update();

      renderer.render(scene, camera);

      // Project 3D anchors to screen HTML pins cleanly
      const cw = container.clientWidth;
      const ch = container.clientHeight;
      for (const item of pinProjectables) {
        const el = labelRefs.current[item.key];
        if (!el) continue;
        projVec.copy(item.worldPos).project(camera);
        if (projVec.z > 1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        } else {
          const sx = (projVec.x * 0.5 + 0.5) * cw;
          const sy = (-projVec.y * 0.5 + 0.5) * ch;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
        }
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      sceneAlive = false;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      pmrem.dispose();
      envTex.dispose();
      disposableTextures.forEach((tx) => tx.dispose());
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
  }, [seatedEmployees, pendingApplicants, maxPerf]);

  const handleTrackPointer = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(0.998, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    setIsPlayingCycle(false);
    setIsLiveTime(false);
    setHourFloat(ratio * 24);
  };

  const presets = [
    { label: '清晨 07:00', hour: 7 },
    { label: '午后 14:30', hour: 14.5 },
    { label: '黄昏 18:10', hour: 18.17 },
    { label: '深夜 22:00', hour: 22 }
  ];

  return (
    <section className="hq3d-stage" aria-label="维度总部空间">
      {/* Floating HUD + Camera Presets (overlays canvas on desktop, flows cleanly above canvas on mobile) */}
      <div className="hq3d-overlay-top">
        <div className="hq3d-hud-pill">
          <span className="iso-live-dot" />
          <strong>DIMENSION HQ · {monthLabel}</strong>
          <span style={{ opacity: 0.5 }}>|</span>
          <span className="tabular-nums">{sky.clockText} · {sky.label}</span>
        </div>

        <div className="hq3d-cam-bar" role="group" aria-label="视角切换">
          {CAMERA_PRESETS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              className={`hq3d-cam-btn${activeCam === cam.id ? ' is-active' : ''}`}
              onClick={() => {
                playClick();
                flyTo(cam.pos, cam.target, cam.id);
              }}
            >
              {cam.label}
            </button>
          ))}
        </div>
      </div>

      <div className="hq3d-viewport">
        {webglFailed ? (
          <div style={{ padding: 32, textAlign: 'center', color: '#94a3b8' }}>
            当前环境暂不支持实时空间视图，请点击下方员工名录查看详情。
          </div>
        ) : (
          <div ref={viewportRef} style={{ width: '100%', height: '100%' }} />
        )}

        {/* Screen-Projected Floating Pins */}
        <div className="hq3d-label-layer">
          {seatedEmployees.map((item) => {
            const isTop = item.rank === 1 && item.confirmedPerformance > 0;
            const isSel = selectedItem?.employee.id === item.employee.id;
            return (
              <button
                key={item.employee.id}
                ref={(el) => { labelRefs.current[`emp-${item.employee.id}`] = el; }}
                type="button"
                className={`hq3d-pin${isTop ? ' is-top' : ''}${isSel ? ' is-selected' : ''}`}
                onClick={() => {
                  playClick();
                  setActiveId(item.employee.id);
                  flyTo(
                    [item.seat.x + 3.4, item.seat.y + 2.6, item.seat.z + 3.8],
                    [item.seat.x, item.seat.y + 0.6, item.seat.z]
                  );
                }}
              >
                <span>{item.employee.name}</span>
                <span className="tabular-nums" style={{ opacity: 0.85 }}>
                  ¥{Math.round(item.confirmedPerformance / 100000)}k
                </span>
              </button>
            );
          })}

          {pendingApplicants.slice(0, 3).map((app) => (
            <button
              key={app.id}
              ref={(el) => { labelRefs.current[`pend-${app.id}`] = el; }}
              type="button"
              className="hq3d-pin is-pending"
              onClick={() => {
                playClick();
                onGoOnboarding();
              }}
            >
              <UserCheck size={12} />
              待审：{app.name}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Precision Bar: Inspector + Custom Optical Time Track */}
      <div className="hq3d-bottom-bar">
        {selectedItem ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {selectedItem.employee.photoUrl ? (
              <img src={selectedItem.employee.photoUrl} alt="" className="avatar-sm" />
            ) : null}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 13.5 }}>{selectedItem.employee.name}</strong>
                <span className="mono" style={{ fontSize: 11.5, color: 'var(--wd-ink-muted)' }}>
                  {selectedItem.employee.employeeNo}
                </span>
                {selectedItem.rank === 1 && selectedItem.confirmedPerformance > 0 ? (
                  <span className="badge-pill badge-gold"><Sparkles size={11} />业绩第一</span>
                ) : null}
              </div>
              <div style={{ fontSize: 12, color: 'var(--wd-ink-muted)' }}>
                {selectedItem.seat.zone} · 业绩 <strong className="tabular-nums" style={{ color: 'var(--wd-ink)' }}>{formatYuan(selectedItem.confirmedPerformance)}</strong>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                playClick();
                onSelectEmployee(selectedItem.employee.id);
              }}
            >
              档案
              <ArrowRight size={13} />
            </button>
          </div>
        ) : null}

        <div className="optical-track-wrap">
          <div className="optical-slider-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playClick();
                setIsLiveTime(false);
                setIsPlayingCycle((p) => !p);
              }}
            >
              {isPlayingCycle ? <Pause size={13} /> : <Play size={13} />}
              {isPlayingCycle ? '暂停' : '昼夜'}
            </button>

            <div
              ref={trackRef}
              className="optical-track"
              role="slider"
              tabIndex={0}
              aria-label="昼夜光照时间轴"
              aria-valuemin={0}
              aria-valuemax={24}
              aria-valuenow={Math.round(hourFloat)}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                handleTrackPointer(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleTrackPointer(e.clientX);
              }}
              onPointerUp={() => playTick()}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') { setIsLiveTime(false); setHourFloat((h) => (h + 0.5) % 24); }
                if (e.key === 'ArrowLeft') { setIsLiveTime(false); setHourFloat((h) => (h - 0.5 + 24) % 24); }
              }}
            >
              <div className="optical-track-rail">
                <div className="optical-track-thumb" style={{ left: `${(hourFloat / 24) * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="optical-presets-row">
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                className="iso-preset-btn"
                onClick={() => {
                  playTick();
                  setIsPlayingCycle(false);
                  setIsLiveTime(false);
                  setHourFloat(p.hour);
                }}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              className={`iso-preset-btn${isLiveTime ? ' is-live' : ''}`}
              onClick={() => {
                playClick();
                setIsPlayingCycle(false);
                setIsLiveTime(true);
                setHourFloat(getNowHourFloat());
              }}
            >
              <Clock size={12} />实时
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
