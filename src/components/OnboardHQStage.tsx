import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  hitTestBadgeUv,
  loadPhotoElement,
  paintBackCanvas,
  paintFrontCanvas,
  type BadgeInteractiveState,
  type BadgeTier,
  type OnboardBadgeField
} from '../lib/badgeCanvas';
import type { EmployeeProfile } from '../types';

export type OnboardStagePhase = 'editing' | 'charging' | 'diving' | 'arrived';
export type OnboardCameraMode = 'lobby' | 'overview' | 'badge';
export type OnboardMobileView = 'intro' | 'sheet' | 'sheet-focused' | null;

interface OnboardHQStageProps {
  employee: EmployeeProfile;
  completionPct: number;
  etchTrigger: number;
  phase: OnboardStagePhase;
  chargeProgress: number;
  tierOverride: BadgeTier | null;
  flipTrigger: number;
  interactive?: BadgeInteractiveState;
  onSelectField?: (field: OnboardBadgeField | null) => void;
  onPhotoTap?: () => void;
}

const LOBBY_ANCHOR = new THREE.Vector3(1.42, 0.16, 0.95);

function resolveProgressiveTier(completionPct: number, phase: OnboardStagePhase, override: BadgeTier | null): BadgeTier {
  if (override) return override;
  if (phase === 'diving' || phase === 'arrived' || completionPct >= 100) return 'aurora';
  if (completionPct >= 65) return 'obsidian';
  return 'frost';
}

export function OnboardHQStage({
  employee,
  completionPct,
  etchTrigger,
  phase,
  chargeProgress,
  tierOverride,
  flipTrigger,
  interactive,
  onSelectField,
  onPhotoTap
}: OnboardHQStageProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const activeTier = resolveProgressiveTier(completionPct, phase, tierOverride);

  // Refs synced into the 60fps animation loop without recreating WebGL scene
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const pctRef = useRef(completionPct);
  pctRef.current = completionPct;
  const chargeRef = useRef(chargeProgress);
  chargeRef.current = chargeProgress;
  const interactiveRef = useRef<BadgeInteractiveState | undefined>(interactive);
  interactiveRef.current = interactive;
  const onSelectFieldRef = useRef(onSelectField);
  onSelectFieldRef.current = onSelectField;
  const onPhotoTapRef = useRef(onPhotoTap);
  onPhotoTapRef.current = onPhotoTap;
  const hoveredFieldRef = useRef<OnboardBadgeField | null>(null);
  const pendingPhotoTapRef = useRef(0);
  const photoImgCacheRef = useRef<HTMLImageElement | null>(null);
  const repaintFrontOnlyRef = useRef<() => void>(() => {});

  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontTexRef = useRef<THREE.CanvasTexture | null>(null);
  const backTexRef = useRef<THREE.CanvasTexture | null>(null);
  const bodyMatRef = useRef<THREE.MeshPhysicalMaterial | null>(null);

  const etchAnimRef = useRef(0);
  const flipTargetRef = useRef(0);
  const flipKickRef = useRef(0);
  const diveStateRef = useRef<{ active: boolean; elapsed: number; shockProgress: number }>({
    active: false,
    elapsed: 0,
    shockProgress: 1
  });

  // Trigger laser etch sweep across card on input changes
  useEffect(() => {
    if (etchTrigger > 0) {
      etchAnimRef.current = 1;
    }
  }, [etchTrigger]);

  // Trigger 180-deg flip with spring kick
  useEffect(() => {
    if (flipTrigger > 0) {
      flipTargetRef.current = flipTargetRef.current === 0 ? Math.PI : 0;
      flipKickRef.current = 3.2;
    }
  }, [flipTrigger]);

  useEffect(() => {
    if (interactive?.activeField) {
      flipTargetRef.current = 0;
    }
  }, [interactive?.activeField]);

  useEffect(() => {
    if (phase === 'diving') {
      diveStateRef.current = { active: true, elapsed: 0, shockProgress: 0 };
      flipTargetRef.current = 0;
    }
  }, [phase]);

  // Repaint front & back 1024x1520 textures on employee / tier / interactive edits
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

    const buildInteractivePayload = (): BadgeInteractiveState | undefined =>
      interactive
        ? {
            ...interactive,
            hoveredField: hoveredFieldRef.current
          }
        : undefined;

    repaintFrontOnlyRef.current = () => {
      if (!frontCanvasRef.current) return;
      void paintFrontCanvas(
        frontCanvasRef.current,
        employee,
        activeTier,
        photoImgCacheRef.current,
        interactiveRef.current ? { ...interactiveRef.current, hoveredField: hoveredFieldRef.current } : undefined
      ).then(() => {
        if (frontTexRef.current) frontTexRef.current.needsUpdate = true;
      });
    };

    paintBackCanvas(backCanvasRef.current, employee, activeTier, 0);
    if (backTexRef.current) backTexRef.current.needsUpdate = true;

    (async () => {
      if (!employee.photoUrl) {
        photoImgCacheRef.current = null;
      }
      await paintFrontCanvas(
        frontCanvasRef.current!,
        employee,
        activeTier,
        photoImgCacheRef.current,
        buildInteractivePayload()
      );
      if (frontTexRef.current) frontTexRef.current.needsUpdate = true;

      if (employee.photoUrl) {
        const img = await loadPhotoElement(employee.photoUrl);
        if (!alive || !img) return;
        photoImgCacheRef.current = img;
        await paintFrontCanvas(frontCanvasRef.current!, employee, activeTier, img, buildInteractivePayload());
        if (frontTexRef.current) frontTexRef.current.needsUpdate = true;
      }

      if (bodyMatRef.current) {
        if (activeTier === 'aurora') {
          bodyMatRef.current.color.set('#221b10');
          bodyMatRef.current.metalness = 0.88;
          bodyMatRef.current.roughness = 0.18;
          bodyMatRef.current.iridescence = 0.92;
        } else if (activeTier === 'obsidian') {
          bodyMatRef.current.color.set('#0f1524');
          bodyMatRef.current.metalness = 0.84;
          bodyMatRef.current.roughness = 0.24;
          bodyMatRef.current.iridescence = 0.45;
        } else {
          bodyMatRef.current.color.set('#1b3358');
          bodyMatRef.current.metalness = 0.38;
          bodyMatRef.current.roughness = 0.14;
          bodyMatRef.current.iridescence = 0.65;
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
    interactive?.activeField,
    interactive?.passwordLength,
    interactive?.completionPct,
    interactive?.nameEmpty,
    interactive?.phoneEmpty,
    interactive?.birthDateEmpty,
    interactive?.schoolEmpty,
    interactive?.majorEmpty
  ]);

  // Initialize Three.js 3D HQ Lobby Scene
  useEffect(() => {
    const container = containerRef.current;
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
    const h = Math.max(260, container.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050812');
    scene.fog = new THREE.FogExp2('#050812', 0.025);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 80);
    camera.position.set(4.8, 2.6, 6.4);
    const currentLookAt = new THREE.Vector3(LOBBY_ANCHOR.x, 1.02, LOBBY_ANCHOR.z);
    camera.lookAt(currentLookAt);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const hemiLight = new THREE.HemisphereLight('#93c5fd', '#0f172a', 0.45);
    scene.add(hemiLight);

    const moonLight = new THREE.DirectionalLight('#93c5fd', 1.45);
    moonLight.position.set(-7, 11, -4);
    moonLight.castShadow = true;
    moonLight.shadow.mapSize.set(2048, 2048);
    const sd = 8.5;
    moonLight.shadow.camera.left = -sd;
    moonLight.shadow.camera.right = sd;
    moonLight.shadow.camera.top = sd;
    moonLight.shadow.camera.bottom = -sd;
    moonLight.shadow.bias = -0.0005;
    scene.add(moonLight);

    const rimWarm = new THREE.DirectionalLight('#fde68a', 0.55);
    rimWarm.position.set(6, 4.5, -3);
    scene.add(rimWarm);

    // Subtle low-angle diffuse fill so card text is legible without overhead glare
    const cardFill = new THREE.DirectionalLight('#dbeafe', 0.25);
    cardFill.position.set(-2.2, -1.5, 5.2);
    scene.add(cardFill);

    // Atmospheric rear/pedestal glow behind the badge (never reflects off front face)
    const lobbyHeroLight = new THREE.PointLight('#60a5fa', 1.1, 8.5);
    lobbyHeroLight.position.set(LOBBY_ANCHOR.x, 0.38, LOBBY_ANCHOR.z - 0.85);
    scene.add(lobbyHeroLight);

    const upperLights = [
      new THREE.PointLight('#60a5fa', 1.6, 7.5),
      new THREE.PointLight('#fbbf24', 1.6, 7.5),
      new THREE.PointLight('#3b82f6', 1.4, 7.5)
    ];
    upperLights[0].position.set(-1.5, 3.6, -0.4);
    upperLights[1].position.set(1.5, 3.6, -0.4);
    upperLights[2].position.set(-1.5, 1.6, 0.5);
    upperLights.forEach((l) => scene.add(l));

    // Plinth & Grid
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.5, 8.0),
      new THREE.MeshStandardMaterial({ color: '#101522', metalness: 0.45, roughness: 0.42 })
    );
    plinth.position.y = -0.25;
    plinth.receiveShadow = true;
    scene.add(plinth);

    const rimMat = new THREE.MeshStandardMaterial({
      color: '#3b82f6',
      emissive: '#3b82f6',
      emissiveIntensity: 0.9
    });
    const rimStrip = new THREE.Mesh(new THREE.BoxGeometry(9.66, 0.06, 8.06), rimMat);
    rimStrip.position.y = -0.05;
    scene.add(rimStrip);

    const grid = new THREE.GridHelper(32, 32, '#1e293b', '#0b1120');
    grid.position.y = -0.51;
    scene.add(grid);

    // Trees
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.6 });
    [[-3.9, -2.7], [-3.9, 2.5], [3.9, -2.6], [3.9, 2.7]].forEach(([tx, tz]) => {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.65, 8), trunkMat);
      trunk.position.set(tx, 0.32, tz);
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), leafMat);
      crown.position.set(tx, 0.9, tz);
      crown.castShadow = true;
      scene.add(trunk, crown);
    });

    // 2-Story Dimension HQ Building
    const bldgGroup = new THREE.Group();
    const slabMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.5, roughness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#26201a', roughness: 0.72 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#090d16', metalness: 0.8, roughness: 0.25 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.16,
      roughness: 0.08,
      metalness: 0.1,
      reflectivity: 0.9,
      side: THREE.DoubleSide
    });

    const floor1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 4.8), woodMat);
    floor1.position.y = 0.08;
    floor1.receiveShadow = true;
    const floor2 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.16, 4.8), woodMat);
    floor2.position.y = 2.2;
    floor2.castShadow = true;
    floor2.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.18, 5.0), slabMat);
    roof.position.y = 4.35;
    roof.castShadow = true;
    roof.receiveShadow = true;
    bldgGroup.add(floor1, floor2, roof);

    [[-3.02, -2.32], [3.02, -2.32], [-3.02, 2.32], [3.02, 2.32], [0, -2.32], [0, 2.32]].forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.3, 0.14), frameMat);
      col.position.set(px, 2.18, pz);
      col.castShadow = true;
      bldgGroup.add(col);
    });

    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 4.15), glassMat);
    backGlass.position.set(0, 2.2, -2.36);
    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 4.15), glassMat);
    leftGlass.rotation.y = Math.PI / 2;
    leftGlass.position.set(-3.04, 2.2, 0);
    const rightGlass = new THREE.Mesh(new THREE.PlaneGeometry(4.65, 4.15), glassMat);
    rightGlass.rotation.y = Math.PI / 2;
    rightGlass.position.set(3.04, 2.2, 0);
    bldgGroup.add(backGlass, leftGlass, rightGlass);

    const solarMat = new THREE.MeshStandardMaterial({ color: '#172554', metalness: 0.85, roughness: 0.18 });
    [-1.4, 1.4].forEach((sx) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 1.15), solarMat);
      panel.position.set(sx, 4.55, -0.7);
      panel.rotation.x = 0.22;
      bldgGroup.add(panel);
    });

    // Spinning Roof Gold Dimension Hypercube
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

    // Subtle 2F Colleague Ambient Desks & Presence Mini-Badges
    const deskMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.4, roughness: 0.35 });
    const ghostMat = new THREE.MeshPhysicalMaterial({
      color: '#1e3a8a',
      emissive: '#3b82f6',
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.7
    });
    const ghostBadges: THREE.Mesh[] = [];
    [[-1.9, 2.35, -1.2], [1.4, 2.35, -1.2], [-1.6, 0.25, 0.7]].forEach(([dx, dy, dz]) => {
      const desk = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.54), deskMat);
      desk.position.set(dx, dy + 0.32, dz);
      const mini = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.56, 0.03), ghostMat);
      mini.position.set(dx, dy + 0.95, dz);
      bldgGroup.add(desk, mini);
      ghostBadges.push(mini);
    });

    // 1F Lobby Holographic Pedestal & Light Beam
    const pedestalGroup = new THREE.Group();
    pedestalGroup.position.copy(LOBBY_ANCHOR);

    const outerRingMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.82 });
    const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.024, 12, 48), outerRingMat);
    outerRing.rotation.x = Math.PI / 2;
    outerRing.position.y = 0.02;

    const innerRingMat = new THREE.MeshBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.68 });
    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.018, 12, 36), innerRingMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.04;

    // Vertical gradient alpha map so the holographic cone fades smoothly at top with no hard rim
    const beamAlphaCanvas = document.createElement('canvas');
    beamAlphaCanvas.width = 32;
    beamAlphaCanvas.height = 256;
    const beamCtx = beamAlphaCanvas.getContext('2d')!;
    const beamGrad = beamCtx.createLinearGradient(0, 0, 0, 256);
    beamGrad.addColorStop(0, '#000000');
    beamGrad.addColorStop(0.28, '#404040');
    beamGrad.addColorStop(0.68, '#b8b8b8');
    beamGrad.addColorStop(1, '#ffffff');
    beamCtx.fillStyle = beamGrad;
    beamCtx.fillRect(0, 0, 32, 256);
    const beamAlphaTex = new THREE.CanvasTexture(beamAlphaCanvas);

    const beamMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      alphaMap: beamAlphaTex,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.BackSide
    });
    const lightBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.68, 1.85, 28, 1, true), beamMat);
    lightBeam.position.y = 0.95;

    // Expanding 1F shockwave ring triggered at dive arrival
    const shockMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const shockRing = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.035, 10, 48), shockMat);
    shockRing.rotation.x = Math.PI / 2;
    shockRing.position.y = 0.06;

    pedestalGroup.add(outerRing, innerRing, lightBeam, shockRing);
    bldgGroup.add(pedestalGroup);

    // Ensure full-resolution 1024x1520 canvases exist synchronously BEFORE CanvasTexture creation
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
      paintBackCanvas(backCanvasRef.current, employee, activeTier, 0);
    }

    const frontTex = new THREE.CanvasTexture(frontCanvasRef.current);
    frontTex.colorSpace = THREE.SRGBColorSpace;
    frontTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    frontTexRef.current = frontTex;

    const backTex = new THREE.CanvasTexture(backCanvasRef.current);
    backTex.colorSpace = THREE.SRGBColorSpace;
    backTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    backTexRef.current = backTex;

    // Hero Floating 3D Badge inside 1F Glass Lobby
    const cardW = 0.92;
    const cardH = 1.38;
    const r = 0.07;
    const cardShape = new THREE.Shape();
    cardShape.moveTo(-cardW / 2 + r, -cardH / 2);
    cardShape.lineTo(cardW / 2 - r, -cardH / 2);
    cardShape.quadraticCurveTo(cardW / 2, -cardH / 2, cardW / 2, -cardH / 2 + r);
    cardShape.lineTo(cardW / 2, cardH / 2 - r);
    cardShape.quadraticCurveTo(cardW / 2, cardH / 2, cardW / 2 - r, cardH / 2);
    cardShape.lineTo(-cardW / 2 + r, cardH / 2);
    cardShape.quadraticCurveTo(-cardW / 2, cardH / 2, -cardW / 2, cardH / 2 - r);
    cardShape.lineTo(-cardW / 2, -cardH / 2 + r);
    cardShape.quadraticCurveTo(-cardW / 2, -cardH / 2, -cardW / 2 + r, -cardH / 2);

    const badgeGeo = new THREE.ExtrudeGeometry(cardShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3
    });
    badgeGeo.center();

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#1b3358',
      metalness: 0.42,
      roughness: 0.22,
      clearcoat: 0.35,
      clearcoatRoughness: 0.35,
      iridescence: 0.55,
      iridescenceIOR: 1.35,
      envMapIntensity: 0.18
    });
    bodyMatRef.current = bodyMat;

    const heroBadgeGroup = new THREE.Group();
    heroBadgeGroup.position.set(LOBBY_ANCHOR.x, 1.18, LOBBY_ANCHOR.z);

    const badgeCore = new THREE.Mesh(badgeGeo, bodyMat);
    badgeCore.castShadow = true;
    heroBadgeGroup.add(badgeCore);

    const decalGeo = new THREE.PlaneGeometry(cardW - 0.03, cardH - 0.03);
    const frontFaceMat = new THREE.MeshStandardMaterial({
      map: frontTex,
      color: '#6b778c',
      emissiveMap: frontTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.86,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0
    });
    const frontMesh = new THREE.Mesh(decalGeo, frontFaceMat);
    frontMesh.position.z = 0.035;
    heroBadgeGroup.add(frontMesh);

    const backFaceMat = new THREE.MeshStandardMaterial({
      map: backTex,
      color: '#6b778c',
      emissiveMap: backTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.86,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0
    });
    const backMesh = new THREE.Mesh(decalGeo, backFaceMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -0.035;
    heroBadgeGroup.add(backMesh);

    // Clasp + Dynamic Curved 3D Lanyard Ribbon to 1F Ceiling
    const claspMat = new THREE.MeshStandardMaterial({
      color: '#3b485e',
      metalness: 0.45,
      roughness: 0.55,
      envMapIntensity: 0.12
    });
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), claspMat);
    clasp.position.set(0, cardH / 2 + 0.04, 0);
    heroBadgeGroup.add(clasp);

    // Generous invisible hit plane so badge grabs cleanly on touch & mouse
    const hitTargetMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    const hitTargetMesh = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 1.42, cardH * 1.32), hitTargetMat);
    heroBadgeGroup.add(hitTargetMesh);

    const tetherMat = new THREE.MeshBasicMaterial({
      color: '#93c5fd',
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const STRAP_SEGMENTS = 16;
    const strapGeo = new THREE.BufferGeometry();
    const strapPositions = new Float32Array((STRAP_SEGMENTS + 1) * 2 * 3);
    const strapIndices: number[] = [];
    for (let i = 0; i < STRAP_SEGMENTS; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      strapIndices.push(a, b, c, b, d, c);
    }
    strapGeo.setAttribute('position', new THREE.BufferAttribute(strapPositions, 3));
    strapGeo.setIndex(strapIndices);
    const tetherMesh = new THREE.Mesh(strapGeo, tetherMat);
    tetherMesh.frustumCulled = false;
    bldgGroup.add(tetherMesh);

    // Golden Laser Etch Sweep Beam across front face
    const laserMat = new THREE.MeshBasicMaterial({
      color: '#fde68a',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const laserBeam = new THREE.Mesh(new THREE.PlaneGeometry(cardW * 1.06, 0.07), laserMat);
    laserBeam.position.z = 0.042;
    heroBadgeGroup.add(laserBeam);

    bldgGroup.add(heroBadgeGroup);
    scene.add(bldgGroup);

    // Rising Lobby Energy Particles (outer halo, avoiding front card center)
    const PCOUNT = 64;
    const pPos = new Float32Array(PCOUNT * 3);
    const pSpeed = new Float32Array(PCOUNT);
    for (let i = 0; i < PCOUNT; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.68 + Math.random() * 0.42;
      const sinA = Math.sin(ang);
      const cosA = Math.cos(ang);
      const zOffset = sinA > 0.15 && Math.abs(cosA) < 0.72 ? -Math.abs(sinA) : sinA;
      pPos[i * 3] = LOBBY_ANCHOR.x + cosA * rad;
      pPos[i * 3 + 1] = 0.2 + Math.random() * 1.9;
      pPos[i * 3 + 2] = LOBBY_ANCHOR.z + zOffset * rad;
      pSpeed[i] = 0.4 + Math.random() * 0.8;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const pMat = new THREE.PointsMaterial({
      color: '#60a5fa',
      size: 0.032,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    const resizeObserver = new ResizeObserver(() => {
      const nw = Math.max(300, container.clientWidth);
      const nh = Math.max(240, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    resizeObserver.observe(container);

    // Tactile Badge-Only Drag & Spring-Damper Physics
    const restCenter = new THREE.Vector3(LOBBY_ANCHOR.x, 1.18, LOBBY_ANCHOR.z);
    const ceilingAnchor = new THREE.Vector3(LOBBY_ANCHOR.x, 2.18, LOBBY_ANCHOR.z);
    const badgePos = restCenter.clone();
    const badgeVel = new THREE.Vector3();
    let twistAngle = 0;
    let twistVel = 0;

    let dragging = false;
    let activePointerId = -1;
    let downClientX = 0;
    let downClientY = 0;
    let dragMoved = false;
    let downOutside = false;
    let downOutX = 0;
    let downOutY = 0;
    let downField: OnboardBadgeField | null = null;

    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const camDir = new THREE.Vector3();
    const grabOffset = new THREE.Vector3();
    const dragTarget = restCenter.clone();
    const prevHitPoint = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();
    const prevDragPos = new THREE.Vector3();
    const claspLocal = new THREE.Vector3(0, cardH / 2 + 0.08, 0);
    const claspWorld = new THREE.Vector3();
    const strapMid = new THREE.Vector3();
    const yAxis = new THREE.Vector3(0, 1, 0);
    const rightAxis = new THREE.Vector3(1, 0, 0);
    const sideVec = new THREE.Vector3();
    const tetherCurve = new THREE.QuadraticBezierCurve3(ceilingAnchor, strapMid, claspWorld);

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const pickFrontSlot = (): OnboardBadgeField | null => {
      if (!interactiveRef.current || Math.cos(twistAngle) <= 0.35) return null;
      const frontHits = raycaster.intersectObject(frontMesh, false);
      if (frontHits.length > 0 && frontHits[0].uv) {
        return hitTestBadgeUv(frontHits[0].uv.x, frontHits[0].uv.y);
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (dragging) return;
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObject(heroBadgeGroup, true);
      if (hits.length === 0) {
        downOutside = true;
        downOutX = e.clientX;
        downOutY = e.clientY;
        downField = null;
        return;
      }

      downOutside = false;
      downField = pickFrontSlot();
      dragging = true;
      activePointerId = e.pointerId;
      downClientX = e.clientX;
      downClientY = e.clientY;
      dragMoved = false;
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
      renderer.domElement.style.cursor = 'grabbing';

      camera.getWorldDirection(camDir);
      dragPlane.setFromNormalAndCoplanarPoint(camDir.clone().negate(), badgePos);
      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        grabOffset.copy(badgePos).sub(hitPoint);
        prevHitPoint.copy(hitPoint);
      } else {
        grabOffset.set(0, 0, 0);
        prevHitPoint.copy(badgePos);
      }
      dragTarget.copy(badgePos);
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);

      if (!dragging) {
        const slot = pickFrontSlot();
        if (slot !== hoveredFieldRef.current) {
          hoveredFieldRef.current = slot;
          repaintFrontOnlyRef.current();
        }
        const hits = raycaster.intersectObject(heroBadgeGroup, true);
        renderer.domElement.style.cursor = slot ? 'pointer' : hits.length > 0 ? 'grab' : 'default';
        return;
      }

      if (e.pointerId !== activePointerId) return;
      if (Math.hypot(e.clientX - downClientX, e.clientY - downClientY) > 6) {
        dragMoved = true;
      }

      if (raycaster.ray.intersectPlane(dragPlane, hitPoint)) {
        const rawPos = hitPoint.clone().add(grabOffset);
        const delta = rawPos.sub(restCenter);
        delta.x = THREE.MathUtils.clamp(delta.x, -1.05, 1.05);
        delta.y = THREE.MathUtils.clamp(delta.y, -0.36, 0.42);
        delta.z = THREE.MathUtils.clamp(delta.z, -0.45, 0.55);
        dragTarget.copy(restCenter).add(delta);

        twistVel = THREE.MathUtils.clamp(twistVel + (hitPoint.x - prevHitPoint.x) * 7.5, -14, 14);
        prevHitPoint.copy(hitPoint);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (downOutside) {
        downOutside = false;
        if (Math.hypot(e.clientX - downOutX, e.clientY - downOutY) <= 6) {
          onSelectFieldRef.current?.(null);
        }
        return;
      }
      if (!dragging || e.pointerId !== activePointerId) return;
      if (!dragMoved) {
        if (downField === 'photo') {
          pendingPhotoTapRef.current = performance.now();
          badgeVel.z -= 0.45;
        } else if (downField) {
          onSelectFieldRef.current?.(downField);
          badgeVel.z -= 0.45;
        } else {
          badgeVel.x += (Math.random() > 0.5 ? 1 : -1) * 1.1;
          twistVel += 2.6;
        }
      }
      dragging = false;
      activePointerId = -1;
      downField = null;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore capture release errors
      }
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const slot = pickFrontSlot();
      const hits = raycaster.intersectObject(heroBadgeGroup, true);
      renderer.domElement.style.cursor = slot ? 'pointer' : hits.length > 0 ? 'grab' : 'default';
    };

    const onCanvasClick = () => {
      if (performance.now() - pendingPhotoTapRef.current < 400) {
        pendingPhotoTapRef.current = 0;
        onPhotoTapRef.current?.();
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('click', onCanvasClick);

    const updateTetherGeometry = (activeYaw: number) => {
      heroBadgeGroup.updateMatrix();
      claspWorld.copy(claspLocal).applyMatrix4(heroBadgeGroup.matrix);
      strapMid.copy(ceilingAnchor).lerp(claspWorld, 0.5);
      strapMid.y -= 0.04;
      strapMid.z += 0.04;

      const pts = tetherCurve.getPoints(STRAP_SEGMENTS);
      const halfW = 0.032;
      for (let i = 0; i <= STRAP_SEGMENTS; i += 1) {
        const frac = i / STRAP_SEGMENTS;
        const p = pts[i];
        sideVec.copy(rightAxis).applyAxisAngle(yAxis, activeYaw * frac).multiplyScalar(halfW);
        strapPositions[i * 6] = p.x - sideVec.x;
        strapPositions[i * 6 + 1] = p.y - sideVec.y;
        strapPositions[i * 6 + 2] = p.z - sideVec.z;
        strapPositions[i * 6 + 3] = p.x + sideVec.x;
        strapPositions[i * 6 + 4] = p.y + sideVec.y;
        strapPositions[i * 6 + 5] = p.z + sideVec.z;
      }
      strapGeo.attributes.position.needsUpdate = true;
    };

    const desiredPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();
    const colorCyan = new THREE.Color('#38bdf8');
    const colorGold = new THREE.Color('#fbbf24');
    const colorBlue = new THREE.Color('#3b82f6');
    const workColor = new THREE.Color();

    let rafId = 0;
    let lastTime = performance.now();
    let t = 0;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      t += dt;

      const curPhase = phaseRef.current;
      const pct01 = Math.max(0, Math.min(1, pctRef.current / 100));
      const chg = Math.max(0, Math.min(1, chargeRef.current));
      const isGolden = curPhase === 'diving' || curPhase === 'arrived' || pct01 >= 0.99 || chg > 0.35;

      // Interpolate Lobby Energy Color (Cyan -> Gold)
      workColor.copy(colorCyan).lerp(colorGold, isGolden ? 1 : pct01 * 0.55);
      outerRingMat.color.copy(workColor);
      innerRingMat.color.copy(workColor);
      beamMat.color.copy(workColor);
      tetherMat.color.copy(workColor);
      pMat.color.copy(workColor);
      rimMat.color.copy(colorBlue).lerp(colorGold, curPhase === 'diving' || curPhase === 'arrived' ? 0.85 : chg);
      rimMat.emissive.copy(rimMat.color);

      // Pedestal rotation & beam energy
      const spinMult = curPhase === 'charging' ? 1 + chg * 4.5 : curPhase === 'diving' ? 3.5 : 1;
      outerRing.rotation.z = t * 0.55 * spinMult;
      innerRing.rotation.z = -t * 0.85 * spinMult;
      beamMat.opacity = curPhase === 'diving' || curPhase === 'arrived' ? 0.16 : 0.04 + pct01 * 0.03 + chg * 0.08;

      // Illuminate Lobby + HQ Interior on completion/charging/arrival
      const heroGlow = curPhase === 'diving' || curPhase === 'arrived' ? 1.8 : 0.95 + pct01 * 0.55 + chg * 1.1;
      lobbyHeroLight.intensity += (heroGlow - lobbyHeroLight.intensity) * 0.12;
      lobbyHeroLight.color.lerp(workColor, 0.1);
      upperLights.forEach((l) => {
        const tgt = curPhase === 'diving' || curPhase === 'arrived' ? 3.4 : 1.3 + pct01 * 0.9;
        l.intensity += (tgt - l.intensity) * 0.08;
      });

      // Roof hypercube & 2F ghost badges
      coreGroup.rotation.y = t * 0.45;
      coreGroup.rotation.x = Math.sin(t * 0.6) * 0.18;
      coreGroup.position.y = 5.26 + Math.sin(t * 1.4) * 0.08;
      ghostBadges.forEach((g, idx) => {
        g.rotation.y = Math.sin(t * 0.7 + idx) * 0.35;
      });

      // Hero 1F Floating Badge Drag + Spring Physics + Laser Etch + Shockwave
      if (flipKickRef.current !== 0) {
        twistVel += flipKickRef.current;
        flipKickRef.current = 0;
      }

      const diveExtraSpin = diveStateRef.current.active && !reducedMotion
        ? Math.sin(Math.min(1, diveStateRef.current.elapsed / 1.4) * Math.PI) * Math.PI * 2
        : 0;
      const floatY = reducedMotion ? 0 : Math.sin(t * 1.7) * 0.04;

      if (dragging) {
        prevDragPos.copy(badgePos);
        badgePos.lerp(dragTarget, Math.min(1, dt * 18));
        if (dt > 0.0001) {
          badgeVel.copy(badgePos).sub(prevDragPos).divideScalar(dt).clampLength(0, 7.5);
        }
      } else {
        const k = 28;
        const damp = Math.exp(-4.6 * dt);
        badgeVel.x = (badgeVel.x + (restCenter.x - badgePos.x) * k * dt) * damp;
        badgeVel.y = (badgeVel.y + (restCenter.y + floatY - badgePos.y) * k * dt) * damp;
        badgeVel.z = (badgeVel.z + (restCenter.z - badgePos.z) * k * dt) * damp;
        badgePos.addScaledVector(badgeVel, dt);
      }

      const hasActiveField = Boolean(interactiveRef.current?.activeField);
      if (hasActiveField) {
        flipTargetRef.current = 0;
      }

      const twistAccel = (flipTargetRef.current - twistAngle) * 14;
      twistVel = (twistVel + twistAccel * dt) * Math.exp(-3.8 * dt);
      twistAngle += twistVel * dt;

      const idleSway = reducedMotion || dragging || hasActiveField ? 0 : Math.sin(t * 1.05) * 0.14;
      const dispX = badgePos.x - restCenter.x;
      const dispZ = badgePos.z - restCenter.z;
      const swingZ = THREE.MathUtils.clamp(
        dispX * 0.36 + badgeVel.x * 0.04 + (reducedMotion || dragging || hasActiveField ? 0 : Math.sin(t * 0.9) * 0.025),
        -0.48,
        0.48
      );
      const tiltX = THREE.MathUtils.clamp(-dispZ * 0.42 - badgeVel.z * 0.04, -0.42, 0.42);
      const activeYaw = twistAngle + idleSway + diveExtraSpin;

      heroBadgeGroup.visible = true;
      tetherMesh.visible = true;
      heroBadgeGroup.position.copy(badgePos);
      heroBadgeGroup.rotation.set(tiltX, activeYaw, swingZ);
      updateTetherGeometry(activeYaw);

      if (etchAnimRef.current > 0) {
        etchAnimRef.current = Math.max(0, etchAnimRef.current - dt * 2.2);
        const p = 1 - etchAnimRef.current;
        laserBeam.position.y = (0.5 - p) * (cardH * 0.92);
        laserMat.opacity = Math.sin(p * Math.PI) * 0.92;
      } else {
        laserMat.opacity = 0;
      }

      if (diveStateRef.current.active) {
        diveStateRef.current.elapsed += dt;
        diveStateRef.current.shockProgress = Math.min(1, diveStateRef.current.elapsed / 1.1);
        const sp = diveStateRef.current.shockProgress;
        const scale = 1 + sp * 4.2;
        shockRing.scale.set(scale, scale, 1);
        shockMat.opacity = (1 - sp) * 0.88;
        if (diveStateRef.current.elapsed > 1.55) {
          diveStateRef.current.active = false;
        }
      } else {
        shockMat.opacity = 0;
      }

      // Rising Lobby Energy Particles
      const posAttr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const speedMult = curPhase === 'charging' ? 2.8 : curPhase === 'diving' ? 3.2 : 1;
      for (let i = 0; i < PCOUNT; i += 1) {
        arr[i * 3 + 1] += dt * pSpeed[i] * speedMult;
        if (arr[i * 3 + 1] > 2.15) {
          arr[i * 3 + 1] = 0.22;
        }
      }
      posAttr.needsUpdate = true;

      // Locked Camera Choreography (centered symmetrically on 1F Lobby)
      const isMobileViewport = container.clientWidth < 980;

      if (curPhase === 'diving' || curPhase === 'arrived') {
        if (isMobileViewport) {
          desiredPos.set(2.75, 1.44, 5.15);
          desiredTarget.set(LOBBY_ANCHOR.x, 0.98, LOBBY_ANCHOR.z);
        } else {
          desiredPos.set(2.55, 1.42, 4.05);
          desiredTarget.set(LOBBY_ANCHOR.x, 1.08, LOBBY_ANCHOR.z);
        }
      } else if (isMobileViewport) {
        if (hasActiveField) {
          desiredPos.set(1.75, 1.32, 4.15);
          desiredTarget.set(LOBBY_ANCHOR.x, 0.9, LOBBY_ANCHOR.z);
        } else {
          desiredPos.set(2.05, 1.38, 4.25);
          desiredTarget.set(LOBBY_ANCHOR.x, 1.08, LOBBY_ANCHOR.z);
        }
      } else {
        desiredPos.set(2.05, 1.38, 3.85);
        desiredTarget.set(LOBBY_ANCHOR.x, hasActiveField ? 1.02 : 1.12, LOBBY_ANCHOR.z);
      }

      if (curPhase === 'charging') {
        desiredPos.lerp(desiredTarget, 0.14 * chg);
        if (!reducedMotion) {
          desiredPos.x += Math.sin(now * 0.08) * 0.025 * chg;
          desiredPos.y += Math.cos(now * 0.09) * 0.02 * chg;
        }
      }

      const lerpAlpha = reducedMotion ? 0.32 : curPhase === 'diving' ? 0.08 : 0.085;
      camera.position.lerp(desiredPos, lerpAlpha);
      currentLookAt.lerp(desiredTarget, lerpAlpha);
      camera.lookAt(currentLookAt);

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
      renderer.domElement.removeEventListener('click', onCanvasClick);
      pmrem.dispose();
      envTex.dispose();
      frontTex.dispose();
      backTex.dispose();
      beamAlphaTex.dispose();
      strapGeo.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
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
  }, []);

  if (webglFailed) {
    return (
      <div className="onboard-hq-fallback">
        <div style={{ textAlign: 'center', color: '#94a3b8' }}>维度总部 1F 入职大厅</div>
      </div>
    );
  }

  return <div ref={containerRef} className="onboard-hq-canvas-layer" aria-label="维度总部 1F 入职大厅视图" />;
}
