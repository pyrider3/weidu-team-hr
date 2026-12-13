import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Download, Layers, RotateCw, Wind } from 'lucide-react';
import {
  TIER_LABEL,
  loadPhotoElement,
  paintBackCanvas,
  paintFrontCanvas,
  resolveDefaultTier,
  type BadgeTier
} from '../lib/badgeCanvas';
import { EMPLOYEE_STATUS_META } from '../lib/format';
import { playClick, playFlip } from '../lib/sound';
import type { EmployeeProfile } from '../types';

export type { BadgeTier };

interface LanyardBadge3DProps {
  employee: EmployeeProfile;
  isTopPerformer?: boolean;
  totalPerformanceCents?: number;
  impulseKey?: number;
  height?: number;
  showControls?: boolean;
  allowTierPreview?: boolean;
  subtitleHint?: string;
}

function buildLanyardStrapTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090b10';
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle woven lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let y = 0; y < c.height; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(c.width, y);
    ctx.stroke();
  }

  // Repeated vertical Dimension wordmark
  ctx.save();
  ctx.translate(256, 512);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 44px "Inter", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DIMENSION  ·  维度团队  ·  PASS', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function LanyardBadge3D({
  employee,
  isTopPerformer = false,
  totalPerformanceCents = 0,
  impulseKey = 0,
  height = 470,
  showControls = true,
  allowTierPreview = true,
  subtitleHint = '按住拖拽 · 松手回旋'
}: LanyardBadge3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const defaultTier = resolveDefaultTier(employee, isTopPerformer, totalPerformanceCents);
  const [tierOverride, setTierOverride] = useState<BadgeTier | null>(null);
  const activeTier = tierOverride ?? defaultTier;

  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontTexRef = useRef<THREE.CanvasTexture | null>(null);
  const backTexRef = useRef<THREE.CanvasTexture | null>(null);
  const bodyMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  const physicsApiRef = useRef<{
    flip: () => void;
    kick: (dx?: number, dy?: number) => void;
  } | null>(null);

  useEffect(() => {
    setTierOverride(null);
  }, [employee.id, defaultTier]);

  // Repaint front/back textures whenever employee fields or tier change
  useEffect(() => {
    let alive = true;
    if (!frontCanvasRef.current) {
      frontCanvasRef.current = document.createElement('canvas');
      frontCanvasRef.current.width = 1024;
      frontCanvasRef.current.height = 1520;
    }
    if (!backCanvasRef.current) {
      backCanvasRef.current = document.createElement('canvas');
      backCanvasRef.current.width = 1024;
      backCanvasRef.current.height = 1520;
    }

    paintBackCanvas(backCanvasRef.current, employee, activeTier, totalPerformanceCents);
    if (backTexRef.current) backTexRef.current.needsUpdate = true;

    (async () => {
      await paintFrontCanvas(frontCanvasRef.current!, employee, activeTier, null);
      if (frontTexRef.current) frontTexRef.current.needsUpdate = true;

      if (employee.photoUrl) {
        const photoImg = await loadPhotoElement(employee.photoUrl);
        if (!alive || !photoImg) return;
        await paintFrontCanvas(frontCanvasRef.current!, employee, activeTier, photoImg);
        if (frontTexRef.current) frontTexRef.current.needsUpdate = true;
      }

      if (bodyMatRef.current) {
        if (activeTier === 'aurora') {
          bodyMatRef.current.color.set('#1a1628');
          bodyMatRef.current.metalness = 0.85;
          bodyMatRef.current.roughness = 0.2;
          bodyMatRef.current.iridescence = 0.9;
        } else if (activeTier === 'obsidian') {
          bodyMatRef.current.color.set('#0e121b');
          bodyMatRef.current.metalness = 0.82;
          bodyMatRef.current.roughness = 0.25;
          bodyMatRef.current.iridescence = 0.35;
        } else {
          bodyMatRef.current.color.set('#1b3358');
          bodyMatRef.current.metalness = 0.35;
          bodyMatRef.current.roughness = 0.14;
          bodyMatRef.current.iridescence = 0.6;
        }
        bodyMatRef.current.needsUpdate = true;
      }
    })();
    return () => { alive = false; };
  }, [
    employee.name,
    employee.employeeNo,
    employee.photoUrl,
    employee.phone,
    employee.department,
    employee.jobTitle,
    employee.hireDate,
    employee.status,
    employee.educationLevel,
    employee.school,
    employee.major,
    employee.age,
    employee.gender,
    activeTier,
    totalPerformanceCents
  ]);

  useEffect(() => {
    if (impulseKey > 0) {
      physicsApiRef.current?.kick(0.08, 0.02);
    }
  }, [impulseKey]);

  // Initialize Three.js Scene + Verlet Rope Physics
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglFailed(true);
      return undefined;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(260, container.clientWidth);
    const h = Math.max(200, container.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / h, 0.1, 40);
    camera.position.set(0, 0.15, width / h > 1.15 ? 7.1 : 7.6);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemiLight = new THREE.HemisphereLight('#f8fafc', '#1e293b', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.4);
    keyLight.position.set(3.5, 5, 5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#60a5fa', 1.6);
    rimLight.position.set(-4, -1, 3);
    scene.add(rimLight);

    const goldRim = new THREE.PointLight('#e4b85b', 2.0, 12);
    goldRim.position.set(2.5, -2.5, 3);
    scene.add(goldRim);

    // Ensure canvas refs exist with full 1024x1520 resolution before CanvasTexture creation
    if (!frontCanvasRef.current) {
      frontCanvasRef.current = document.createElement('canvas');
      frontCanvasRef.current.width = 1024;
      frontCanvasRef.current.height = 1520;
      void paintFrontCanvas(frontCanvasRef.current, employee, activeTier, null);
    }
    if (!backCanvasRef.current) {
      backCanvasRef.current = document.createElement('canvas');
      backCanvasRef.current.width = 1024;
      backCanvasRef.current.height = 1520;
      paintBackCanvas(backCanvasRef.current, employee, activeTier, totalPerformanceCents);
    }

    const frontTex = new THREE.CanvasTexture(frontCanvasRef.current);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    frontTexRef.current = frontTex;

    const backTex = new THREE.CanvasTexture(backCanvasRef.current);
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    backTexRef.current = backTex;

    // 3D Chamfered Card Core
    const cardW = 1.94;
    const cardH = 2.88;
    const r = 0.14;
    const shape = new THREE.Shape();
    shape.moveTo(-cardW / 2 + r, -cardH / 2);
    shape.lineTo(cardW / 2 - r, -cardH / 2);
    shape.quadraticCurveTo(cardW / 2, -cardH / 2, cardW / 2, -cardH / 2 + r);
    shape.lineTo(cardW / 2, cardH / 2 - r);
    shape.quadraticCurveTo(cardW / 2, cardH / 2, cardW / 2 - r, cardH / 2);
    shape.lineTo(-cardW / 2 + r, cardH / 2);
    shape.quadraticCurveTo(-cardW / 2, cardH / 2, -cardW / 2, cardH / 2 - r);
    shape.lineTo(-cardW / 2, -cardH / 2 + r);
    shape.quadraticCurveTo(-cardW / 2, -cardH / 2, -cardW / 2 + r, -cardH / 2);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 3
    });
    extrudeGeo.center();

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#0e121b',
      metalness: 0.82,
      roughness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      iridescence: 0.65,
      iridescenceIOR: 1.35
    });
    bodyMatRef.current = bodyMat;

    const cardGroup = new THREE.Group();
    const coreMesh = new THREE.Mesh(extrudeGeo, bodyMat);
    cardGroup.add(coreMesh);

    // Front & Back crisp decal planes
    const decalGeo = new THREE.PlaneGeometry(cardW - 0.04, cardH - 0.04);
    const frontFaceMat = new THREE.MeshPhysicalMaterial({
      map: frontTex,
      roughness: 0.24,
      metalness: 0.16,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      iridescence: 0.35
    });
    const frontMesh = new THREE.Mesh(decalGeo, frontFaceMat);
    frontMesh.position.z = 0.039;
    cardGroup.add(frontMesh);

    const backFaceMat = new THREE.MeshPhysicalMaterial({
      map: backTex,
      roughness: 0.28,
      metalness: 0.14,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12
    });
    const backMesh = new THREE.Mesh(decalGeo, backFaceMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.039;
    cardGroup.add(backMesh);

    // Metallic Top Clasp / Clip
    const metalMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.92, roughness: 0.2 });
    const claspBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.12), metalMat);
    claspBase.position.set(0, cardH / 2 + 0.06, 0);
    cardGroup.add(claspBase);

    const claspRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 12, 24), metalMat);
    claspRing.position.set(0, cardH / 2 + 0.21, 0);
    cardGroup.add(claspRing);

    scene.add(cardGroup);

    // Lanyard Ribbon Strap (Verlet Chain)
    const NODE_COUNT = 8;
    const anchorPos = new THREE.Vector3(0, 3.05, 0);
    const restSegment = 0.24;
    const nodes = Array.from({ length: NODE_COUNT }, (_, i) => ({
      pos: new THREE.Vector3(0, anchorPos.y - i * restSegment, 0),
      prev: new THREE.Vector3(0, anchorPos.y - i * restSegment, 0)
    }));

    const strapTex = buildLanyardStrapTexture();
    const strapMat = new THREE.MeshStandardMaterial({
      map: strapTex,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.12
    });

    const STRAP_SEGMENTS = 24;
    const strapGeo = new THREE.BufferGeometry();
    const strapPositions = new Float32Array((STRAP_SEGMENTS + 1) * 2 * 3);
    const strapUvs = new Float32Array((STRAP_SEGMENTS + 1) * 2 * 2);
    const strapIndices: number[] = [];
    for (let i = 0; i <= STRAP_SEGMENTS; i += 1) {
      const v = i / STRAP_SEGMENTS;
      strapUvs[i * 4] = 0;
      strapUvs[i * 4 + 1] = v;
      strapUvs[i * 4 + 2] = 1;
      strapUvs[i * 4 + 3] = v;
      if (i < STRAP_SEGMENTS) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        strapIndices.push(a, b, c, b, d, c);
      }
    }
    strapGeo.setAttribute('position', new THREE.BufferAttribute(strapPositions, 3));
    strapGeo.setAttribute('uv', new THREE.BufferAttribute(strapUvs, 2));
    strapGeo.setIndex(strapIndices);
    const strapMesh = new THREE.Mesh(strapGeo, strapMat);
    scene.add(strapMesh);

    // Physics State
    let dragging = false;
    const dragTarget = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const hitPoint = new THREE.Vector3();

    let twistAngle = 0;
    let twistVel = 0;
    let twistRest = 0; // 0 for front, Math.PI for back
    let prevDragX = 0;
    let ambientTime = 0;

    const updateStrapGeometry = () => {
      const curve = new THREE.CatmullRomCurve3(nodes.map((n) => n.pos));
      const pts = curve.getPoints(STRAP_SEGMENTS);
      const halfW = 0.11;
      const rightVec = new THREE.Vector3(1, 0, 0);
      const twistQuat = new THREE.Quaternion();

      for (let i = 0; i <= STRAP_SEGMENTS; i += 1) {
        const frac = i / STRAP_SEGMENTS;
        const p = pts[i];
        twistQuat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), twistAngle * frac);
        const side = rightVec.clone().applyQuaternion(twistQuat).multiplyScalar(halfW);

        const pL = p.clone().sub(side);
        const pR = p.clone().add(side);

        strapPositions[i * 6] = pL.x;
        strapPositions[i * 6 + 1] = pL.y;
        strapPositions[i * 6 + 2] = pL.z;
        strapPositions[i * 6 + 3] = pR.x;
        strapPositions[i * 6 + 4] = pR.y;
        strapPositions[i * 6 + 5] = pR.z;
      }
      strapGeo.attributes.position.needsUpdate = true;
      strapGeo.computeVertexNormals();
    };

    const onPointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(cardGroup, true);
      if (hits.length > 0 || Math.abs(pointerNdc.x) < 0.72) {
        dragging = true;
        renderer.domElement.setPointerCapture(e.pointerId);
        raycaster.ray.intersectPlane(dragPlane, hitPoint);
        dragTarget.copy(hitPoint);
        prevDragX = hitPoint.x;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      if (!dragging) return;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const dx = hitPoint.x - prevDragX;
        twistVel += dx * 2.4;
        prevDragX = hitPoint.x;
        dragTarget.set(
          THREE.MathUtils.clamp(hitPoint.x, -2.5, 2.5),
          THREE.MathUtils.clamp(hitPoint.y + cardH * 0.35, -1.6, 2.4),
          THREE.MathUtils.clamp(Math.abs(hitPoint.x) * 0.25, 0, 0.9)
        );
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragging) {
        dragging = false;
        try {
          renderer.domElement.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore capture release errors
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);

    physicsApiRef.current = {
      flip: () => {
        twistRest = twistRest === 0 ? Math.PI : 0;
        twistVel += 1.6;
      },
      kick: (dx = 0.14, dy = 0.03) => {
        const tip = nodes[NODE_COUNT - 1];
        tip.prev.x -= dx;
        tip.prev.y -= dy;
        twistVel += dx * 2.1;
      }
    };

    // Initial gentle swing on mount so the badge stays centered & legible
    nodes[NODE_COUNT - 1].prev.x -= 0.025;
    twistVel += 0.25;

    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(260, container.clientWidth);
      const nh = Math.max(200, container.clientHeight);
      camera.aspect = nw / nh;
      camera.position.z = nw / nh > 1.15 ? 7.1 : 7.6;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const animate = () => {
      ambientTime += 0.016;

      // Verlet integration
      const damping = 0.982;
      const gravity = -0.019;
      for (let i = 1; i < NODE_COUNT; i += 1) {
        const n = nodes[i];
        const vx = (n.pos.x - n.prev.x) * damping;
        const vy = (n.pos.y - n.prev.y) * damping;
        const vz = (n.pos.z - n.prev.z) * damping;
        n.prev.copy(n.pos);
        n.pos.x += vx + (reducedMotion ? 0 : Math.sin(ambientTime * 1.1) * 0.0008);
        n.pos.y += vy + gravity;
        n.pos.z += vz;
      }

      if (dragging) {
        nodes[NODE_COUNT - 1].pos.lerp(dragTarget, 0.36);
      }

      // Distance constraints
      for (let iter = 0; iter < 6; iter += 1) {
        nodes[0].pos.copy(anchorPos);
        for (let i = 0; i < NODE_COUNT - 1; i += 1) {
          const a = nodes[i].pos;
          const b = nodes[i + 1].pos;
          const delta = b.clone().sub(a);
          const dist = Math.max(0.0001, delta.length());
          const diff = (dist - restSegment) / dist;
          if (i === 0) {
            b.addScaledVector(delta, -diff);
          } else {
            a.addScaledVector(delta, diff * 0.5);
            b.addScaledVector(delta, -diff * 0.5);
          }
        }
      }

      // Torsion spring on Y rotation
      const twistSpring = (twistRest - twistAngle) * 0.085;
      twistVel = (twistVel + twistSpring) * 0.91;
      twistAngle += twistVel * 0.16;

      // Card position & orientation from bottom strap segment
      const pTop = nodes[NODE_COUNT - 2].pos;
      const pEnd = nodes[NODE_COUNT - 1].pos;
      const dir = pEnd.clone().sub(pTop).normalize();

      const cardCenter = pEnd.clone().addScaledVector(dir, cardH * 0.5 + 0.19);
      cardGroup.position.copy(cardCenter);

      const swingZ = Math.atan2(dir.x, -dir.y);
      const tiltX = THREE.MathUtils.clamp(-dir.z * 0.85 + (!dragging ? pointerNdc.y * 0.12 : 0), -0.55, 0.55);
      cardGroup.rotation.set(tiltX, twistAngle + (!dragging ? pointerNdc.x * 0.16 : 0), swingZ);

      updateStrapGeometry();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);

      extrudeGeo.dispose();
      decalGeo.dispose();
      strapGeo.dispose();
      bodyMat.dispose();
      frontFaceMat.dispose();
      backFaceMat.dispose();
      metalMat.dispose();
      strapMat.dispose();
      frontTex.dispose();
      backTex.dispose();
      strapTex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleDownloadPng = () => {
    playClick();
    if (!frontCanvasRef.current) return;
    const a = document.createElement('a');
    a.download = `${employee.employeeNo || employee.name}-维度通行证.png`;
    a.href = frontCanvasRef.current.toDataURL('image/png');
    a.click();
  };

  const cycleTier = () => {
    playClick();
    const order: BadgeTier[] = ['aurora', 'obsidian', 'frost'];
    setTierOverride(order[(order.indexOf(activeTier) + 1) % order.length]);
    physicsApiRef.current?.kick(0.08, 0.02);
  };

  const fallbackMeta = useMemo(() => EMPLOYEE_STATUS_META[employee.status], [employee.status]);

  if (webglFailed) {
    return (
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>{employee.name} · {employee.employeeNo || '待铸造工号'}</strong>
          <span className={`badge-pill ${fallbackMeta.className}`}>{fallbackMeta.label}</span>
        </div>
        <div style={{ fontSize: 13, color: 'var(--wd-ink-muted)' }}>
          {employee.department} · {employee.jobTitle}
        </div>
      </div>
    );
  }

  return (
    <div className="lanyard-studio">
      <div ref={containerRef} className="lanyard-canvas-box" style={{ height }}>
        <div className="lanyard-hud-top">
          <span className="lanyard-chip">
            <span className="iso-live-dot" />
            {TIER_LABEL[activeTier]}
          </span>
          <span className="lanyard-chip" style={{ color: '#94a3b8' }}>
            {subtitleHint}
          </span>
        </div>
      </div>

      {showControls ? (
        <div className="lanyard-controls no-print">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playFlip();
                physicsApiRef.current?.flip();
              }}
            >
              <RotateCw size={13} />
              翻转背面
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                playClick();
                physicsApiRef.current?.kick(0.14, 0.03);
              }}
            >
              <Wind size={13} />
              甩一下
            </button>
            {allowTierPreview ? (
              <button type="button" className="btn btn-secondary btn-sm" onClick={cycleTier}>
                <Layers size={13} />
                {TIER_LABEL[activeTier]}
              </button>
            ) : null}
          </div>

          <button type="button" className="btn btn-secondary btn-sm" onClick={handleDownloadPng}>
            <Download size={13} />
            保存高清 PNG
          </button>
        </div>
      ) : null}
    </div>
  );
}
