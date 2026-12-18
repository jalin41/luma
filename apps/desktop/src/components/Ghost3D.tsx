// 3D 幽灵（Three.js / WebGL）——以原版 2D SVG 幽灵为原型做 3D：
// - 轮廓：原 SVG 路径（圆顶 + 直边 + 底部四个波浪尖角），角点做圆滑处理
// - 体积：前后表面从轮廓向中心鼓起的软糖曲面，真实光照体积感
// - 上色：卡通分层着色（MeshToonMaterial + 顶点渐变），颜色贴近原版淡紫
// - 描边：放大的反向外壳，还原原版紫色描边
// - 五官：全部用清晰的几何体（不受贴图分辨率影响，不糊），13 种表情可切换
import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import type { PetExpression } from "@luma/characters";

interface Ghost3DProps {
  expression?: PetExpression;
  size?: number;
  skinColors?: [string, string] | null;
  tilt?: { x: number; y: number };
  /** 是否正在被拖动（3D 摇摆动画） */
  dragging?: boolean;
  /** 待机小动作（lookL/lookR/spin/hop/dance/nap/wink/shy/dizzy） */
  idleAnim?: string | null;
  /** 鼠标是否悬停在宠物上 */
  hovering?: boolean;
  /** WebGL 不可用时的回退渲染（例如 2D 矢量幽灵） */
  fallback?: ReactNode;
}

const FRONT_Z = 0.62;
const BACK_Z = 0.42;

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Chaikin 切角平滑：把路径上的尖角（尤其底部波浪尖）变圆润 */
function smoothClosed(points: THREE.Vector2[], iterations: number): THREE.Vector2[] {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    const next: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i]!;
      const p1 = pts[(i + 1) % pts.length]!;
      next.push(new THREE.Vector2(0.75 * p0.x + 0.25 * p1.x, 0.75 * p0.y + 0.25 * p1.y));
      next.push(new THREE.Vector2(0.25 * p0.x + 0.75 * p1.x, 0.25 * p0.y + 0.75 * p1.y));
    }
    pts = next;
  }
  return pts;
}

/** 原版幽灵轮廓（圆顶 + 直边 + 四个波浪尖角）→ 圆角化 → 前后鼓起的 3D 身体 */
function buildPuffedGhost(topHex: string, bottomHex: string): THREE.BufferGeometry {
  const s = 1.9 / 60;
  const X = (x: number) => (x - 60) * s;
  const Y = (y: number) => (62 - y) * s;
  const shape = new THREE.Shape();
  shape.moveTo(X(30), Y(96));
  shape.lineTo(X(30), Y(60));
  shape.quadraticCurveTo(X(30), Y(28), X(60), Y(28));
  shape.quadraticCurveTo(X(90), Y(28), X(90), Y(60));
  shape.lineTo(X(90), Y(96));
  shape.lineTo(X(80), Y(88));
  shape.lineTo(X(70), Y(96));
  shape.lineTo(X(60), Y(88));
  shape.lineTo(X(50), Y(96));
  shape.lineTo(X(40), Y(88));
  shape.closePath();

  const raw = shape.getPoints(10);
  const dedup: THREE.Vector2[] = [];
  for (const p of raw) {
    const last = dedup[dedup.length - 1];
    if (!last || last.distanceTo(p) > 1e-4) dedup.push(p);
  }
  if (dedup.length > 1 && dedup[0]!.distanceTo(dedup[dedup.length - 1]!) < 1e-4) dedup.pop();

  // 圆润底部尖角与其它拐角
  const boundary = smoothClosed(dedup, 2);

  let area = 0;
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i]!;
    const b = boundary[(i + 1) % boundary.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  if (area < 0) boundary.reverse();

  const centroid = new THREE.Vector2();
  for (const p of boundary) centroid.add(p);
  centroid.multiplyScalar(1 / boundary.length);

  const topColor = new THREE.Color(topHex);
  const bottomColor = new THREE.Color(bottomHex);
  const tmp = new THREE.Color();
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const addVertex = (x: number, y: number, z: number): number => {
    positions.push(x, y, z);
    // 用未平滑前的大致高度范围（±1.08）做颜色映射
    const t = Math.max(0, Math.min(1, (y + 1.08) / 2.16));
    tmp.copy(bottomColor).lerp(topColor, Math.pow(t, 0.7));
    colors.push(tmp.r, tmp.g, tmp.b);
    return positions.length / 3 - 1;
  };

  const N = boundary.length;
  const RINGS = 8;
  const fCenter = addVertex(centroid.x, centroid.y, FRONT_Z);
  const fRings: number[][] = [];
  for (let r = 1; r <= RINGS; r++) {
    const t = r / RINGS;
    const z = FRONT_Z * Math.sqrt(Math.max(0, 1 - t * t));
    const ring: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = boundary[i]!;
      ring.push(addVertex(centroid.x + (p.x - centroid.x) * t, centroid.y + (p.y - centroid.y) * t, z));
    }
    fRings.push(ring);
  }
  for (let i = 0; i < N; i++) indices.push(fCenter, fRings[0]![i]!, fRings[0]![(i + 1) % N]!);
  for (let r = 1; r < RINGS; r++) {
    const inner = fRings[r - 1]!;
    const outer = fRings[r]!;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      indices.push(inner[i]!, outer[i]!, outer[j]!);
      indices.push(inner[i]!, outer[j]!, inner[j]!);
    }
  }

  const bCenter = addVertex(centroid.x, centroid.y, -BACK_Z);
  const bRings: number[][] = [];
  for (let r = 1; r <= RINGS; r++) {
    const t = r / RINGS;
    const z = -BACK_Z * Math.sqrt(Math.max(0, 1 - t * t));
    const ring: number[] = [];
    for (let i = 0; i < N; i++) {
      const p = boundary[i]!;
      ring.push(addVertex(centroid.x + (p.x - centroid.x) * t, centroid.y + (p.y - centroid.y) * t, z));
    }
    bRings.push(ring);
  }
  for (let i = 0; i < N; i++) indices.push(bCenter, bRings[0]![(i + 1) % N]!, bRings[0]![i]!);
  for (let r = 1; r < RINGS; r++) {
    const inner = bRings[r - 1]!;
    const outer = bRings[r]!;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      indices.push(inner[i]!, outer[j]!, outer[i]!);
      indices.push(inner[i]!, inner[j]!, outer[j]!);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function heartShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.16);
  s.bezierCurveTo(-0.3, 0.04, -0.16, 0.26, 0, 0.12);
  s.bezierCurveTo(0.16, 0.26, 0.3, 0.04, 0, -0.16);
  return s;
}

function starShape(r = 0.16): THREE.Shape {
  const s = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const rad = (Math.PI / 4) * i;
    const rr = i % 2 === 0 ? r : r * 0.34;
    const x = Math.cos(rad) * rr;
    const y = Math.sin(rad) * rr;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

export function Ghost3D({
  expression,
  size = 132,
  skinColors,
  tilt,
  dragging,
  idleAnim,
  hovering,
  fallback,
}: Ghost3DProps) {
  const [failed, setFailed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const expressionRef = useRef<PetExpression | undefined>(expression);
  const tiltRef = useRef<{ x: number; y: number }>(tilt ?? { x: 0, y: 0 });
  const draggingRef = useRef(Boolean(dragging));
  const idleAnimRef = useRef<string | null>(idleAnim ?? null);
  const hoveringRef = useRef(Boolean(hovering));
  const applyExprRef = useRef<((expr: PetExpression) => void) | null>(null);

  useEffect(() => {
    expressionRef.current = expression;
    applyExprRef.current?.(expression ?? "idle");
  }, [expression]);

  useEffect(() => {
    tiltRef.current = tilt ?? { x: 0, y: 0 };
  }, [tilt]);

  useEffect(() => {
    draggingRef.current = Boolean(dragging);
  }, [dragging]);

  useEffect(() => {
    idleAnimRef.current = idleAnim ?? null;
  }, [idleAnim]);

  useEffect(() => {
    hoveringRef.current = Boolean(hovering);
  }, [hovering]);

  const color0 = skinColors?.[0] ?? "#f7f2ff";
  const color1 = skinColors?.[1] ?? "#b9a4ff";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "high-performance",
      });
    } catch (e) {
      console.warn("WebGL 初始化失败，回退到 2D 幽灵", e);
      setFailed(true);
      return;
    }
    // 关键：直接使用设备像素比（不压低上限），避免高分屏下发虚
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    renderer.setSize(size, size, true);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.style.display = "block";
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
    let raf = 0;
    let lastFrame = 0;
    let stopped = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      stopped = true;
      cancelAnimationFrame(raf);
      setFailed(true);
    };
    canvas.addEventListener("webglcontextlost", onContextLost);
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    camera.position.set(0, 0.05, 5.95);
    camera.lookAt(0, -0.02, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.8);
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(2.4, 3.8, 4.6);
    const rimLight = new THREE.DirectionalLight(0xb69cff, 1.15);
    rimLight.position.set(-3, 1.2, -2.2);
    const lowFill = new THREE.DirectionalLight(0xffd6ec, 0.45);
    lowFill.position.set(-1.6, -2.2, 3);
    scene.add(ambient, keyLight, rimLight, lowFill);

    const root = new THREE.Group();
    root.position.y = 0.02;
    scene.add(root);

    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // ---- 卡通分层着色（色阶清晰，不糊；压暗最高档避免顶部死白） ----
    const steps = [92, 146, 194, 232, 252];
    const gData = new Uint8Array(steps.length * 4);
    steps.forEach((v, i) => {
      gData[i * 4] = v;
      gData[i * 4 + 1] = v;
      gData[i * 4 + 2] = v;
      gData[i * 4 + 3] = 255;
    });
    const gradientMap = new THREE.DataTexture(gData, steps.length, 1, THREE.RGBAFormat);
    gradientMap.minFilter = THREE.NearestFilter;
    gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;

    const bodyGeo = buildPuffedGhost(color0, color1);
    const bodyMat = new THREE.MeshToonMaterial({
      vertexColors: true,
      gradientMap,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyGroup.add(bodyMesh);

    // 柔和淡紫描边外壳（更薄、更通透，避免白色背景上出现突兀黑边）
    const outlineGeo = bodyGeo.clone();
    outlineGeo.scale(1.032, 1.03, 1.055);
    const outlineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#a895e6"),
      transparent: true,
      opacity: 0.72,
      side: THREE.BackSide,
    });
    const outlineMesh = new THREE.Mesh(outlineGeo, outlineMat);
    bodyGroup.add(outlineMesh);

    // 左上高光（扁平椭圆，清晰不糊）
    const glossGeo = new THREE.CircleGeometry(1, 28);
    const glossMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const gloss = new THREE.Mesh(glossGeo, glossMat);
    gloss.scale.set(0.2, 0.085, 1);
    gloss.position.set(-0.45, 0.66, 0.34);
    gloss.rotation.z = -0.55;
    bodyGroup.add(gloss);

    // ---- 五官：全部使用几何体（矢量清晰，不存在贴图模糊） ----
    const face = new THREE.Group();
    bodyGroup.add(face);
    const FZ = FRONT_Z + 0.01;
    const inkMat = new THREE.MeshBasicMaterial({ color: "#3a2d12" });
    const whiteMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const mouthMat = new THREE.MeshBasicMaterial({ color: "#7a3b3b" });
    const tongueMat = new THREE.MeshBasicMaterial({ color: "#ff9aa2" });
    const blushMat = new THREE.MeshBasicMaterial({
      color: "#ff9aa2",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const yellowMat = new THREE.MeshBasicMaterial({ color: "#ffe08a" });
    const lilacMat = new THREE.MeshBasicMaterial({ color: "#cdbff5" });
    const heartMat = new THREE.MeshBasicMaterial({ color: "#ff6b9a" });
    const pinkMat = new THREE.MeshBasicMaterial({ color: "#ff9ec7" });

    const circleGeo = new THREE.CircleGeometry(1, 36);
    const eyeArcGeo = new THREE.TorusGeometry(0.125, 0.03, 8, 22, Math.PI);
    const smallArcGeo = new THREE.TorusGeometry(0.07, 0.024, 8, 16, Math.PI);
    const barGeo = new THREE.BoxGeometry(1, 1, 1);
    const heartGeo = new THREE.ExtrudeGeometry(heartShape(), { depth: 0.02, bevelEnabled: false });
    heartGeo.translate(0, 0, -0.01);
    const starGeo = new THREE.ExtrudeGeometry(starShape(0.16), { depth: 0.02, bevelEnabled: false });
    starGeo.translate(0, 0, -0.01);

    const mkGroup = (): THREE.Group => {
      const g = new THREE.Group();
      g.visible = false;
      face.add(g);
      return g;
    };
    const add = (
      g: THREE.Group,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      sx = 1,
      sy = 1,
      sz = 1,
      rz = 0,
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.rotation.z = rz;
      g.add(m);
      return m;
    };

    // 腮红（常显）
    add(face, circleGeo, blushMat, -0.56, -0.2, FZ - 0.014, 0.2, 0.125);
    add(face, circleGeo, blushMat, 0.56, -0.2, FZ - 0.014, 0.2, 0.125);

    const EX = 0.35;
    const EY = 0.14;

    const addOpenEye = (g: THREE.Group, cx: number, cy: number) => {
      add(g, circleGeo, inkMat, cx, cy, FZ, 0.185, 0.185);
      add(g, circleGeo, whiteMat, cx - 0.06, cy + 0.065, FZ + 0.004, 0.058, 0.058);
      add(g, circleGeo, whiteMat, cx + 0.06, cy - 0.06, FZ + 0.004, 0.022, 0.022);
    };

    const gEyesOpen = mkGroup();
    addOpenEye(gEyesOpen, -EX, EY);
    addOpenEye(gEyesOpen, EX, EY);

    const gEyesHappy = mkGroup();
    add(gEyesHappy, eyeArcGeo, inkMat, -EX, EY + 0.01, FZ, 1.05, 0.95, 1, 0);
    add(gEyesHappy, eyeArcGeo, inkMat, EX, EY + 0.01, FZ, 1.05, 0.95, 1, 0);

    const gEyesSleep = mkGroup();
    add(gEyesSleep, eyeArcGeo, inkMat, -EX, EY + 0.03, FZ, 1.0, 0.7, 1, Math.PI);
    add(gEyesSleep, eyeArcGeo, inkMat, EX, EY + 0.03, FZ, 1.0, 0.7, 1, Math.PI);

    const gEyesWink = mkGroup();
    addOpenEye(gEyesWink, -EX, EY);
    add(gEyesWink, eyeArcGeo, inkMat, EX, EY + 0.01, FZ, 1.05, 0.95, 1, 0);

    const gEyesPlay = mkGroup();
    add(gEyesPlay, barGeo, inkMat, -EX + 0.02, EY + 0.06, FZ, 0.18, 0.05, 0.05, -0.55);
    add(gEyesPlay, barGeo, inkMat, -EX + 0.02, EY - 0.06, FZ, 0.18, 0.05, 0.05, 0.55);
    add(gEyesPlay, barGeo, inkMat, EX - 0.02, EY + 0.06, FZ, 0.18, 0.05, 0.05, 0.55);
    add(gEyesPlay, barGeo, inkMat, EX - 0.02, EY - 0.06, FZ, 0.18, 0.05, 0.05, -0.55);

    const gEyesHeart = mkGroup();
    add(gEyesHeart, heartGeo, heartMat, -EX, EY, FZ, 0.62, 0.62, 1);
    add(gEyesHeart, heartGeo, heartMat, EX, EY, FZ, 0.62, 0.62, 1);

    const gEyesDizzy = mkGroup();
    for (const cx of [-EX, EX]) {
      add(gEyesDizzy, barGeo, inkMat, cx, EY, FZ, 0.24, 0.05, 0.05, 0.78);
      add(gEyesDizzy, barGeo, inkMat, cx, EY, FZ, 0.24, 0.05, 0.05, -0.78);
    }

    // 嘴型
    const gMouthSmile = mkGroup();
    add(gMouthSmile, eyeArcGeo, inkMat, 0, -0.15, FZ, 1.12, 0.85, 1, Math.PI);

    const gMouthOpen = mkGroup();
    const openMouthShape = new THREE.Shape();
    openMouthShape.moveTo(-0.17, -0.06);
    openMouthShape.quadraticCurveTo(0, -0.42, 0.17, -0.06);
    openMouthShape.closePath();
    const openMouthGeo = new THREE.ExtrudeGeometry(openMouthShape, { depth: 0.02, bevelEnabled: false });
    openMouthGeo.translate(0, 0, -0.01);
    add(gMouthOpen, openMouthGeo, mouthMat, 0, -0.03, FZ);
    const tongueMesh = add(gMouthOpen, circleGeo, tongueMat, 0, -0.22, FZ + 0.008, 0.08, 0.045);
    tongueMesh.visible = false;

    const gMouthO = mkGroup();
    add(gMouthO, circleGeo, mouthMat, 0, -0.18, FZ, 0.068, 0.075);

    const gMouthCat = mkGroup();
    add(gMouthCat, smallArcGeo, inkMat, -0.07, -0.13, FZ, 1, 0.85, 1, Math.PI);
    add(gMouthCat, smallArcGeo, inkMat, 0.07, -0.13, FZ, 1, 0.85, 1, Math.PI);

    const gMouthWavy = mkGroup();
    add(gMouthWavy, smallArcGeo, inkMat, -0.065, -0.16, FZ, 0.9, 0.75, 1, 0);
    add(gMouthWavy, smallArcGeo, inkMat, 0.065, -0.16, FZ, 0.9, 0.75, 1, Math.PI);

    // 符号装饰
    const gStarL = mkGroup();
    add(gStarL, starGeo, yellowMat, -0.64, 0.48, FZ + 0.01, 0.85, 0.85, 1);
    const gStarR = mkGroup();
    add(gStarR, starGeo, yellowMat, 0.66, 0.46, FZ + 0.01, 0.85, 0.85, 1);

    const gHearts = mkGroup();
    add(gHearts, heartGeo, pinkMat, 0.64, 0.48, FZ + 0.01, 0.3, 0.3, 1);
    add(gHearts, heartGeo, pinkMat, -0.64, 0.44, FZ + 0.01, 0.25, 0.25, 1);

    const gQuestion = mkGroup();
    const qArcGeo = new THREE.TorusGeometry(0.06, 0.026, 8, 18, Math.PI * 1.45);
    add(gQuestion, qArcGeo, lilacMat, 0.63, 0.47, FZ + 0.01, 1, 1, 1, -0.55);
    add(gQuestion, circleGeo, lilacMat, 0.6, 0.3, FZ + 0.01, 0.03, 0.03);

    const gZzz = mkGroup();
    const addZ = (cx: number, cy: number, sz: number) => {
      add(gZzz, barGeo, lilacMat, cx, cy + sz * 0.36, FZ + 0.01, sz, sz * 0.22, 0.04);
      add(gZzz, barGeo, lilacMat, cx, cy - sz * 0.36, FZ + 0.01, sz, sz * 0.22, 0.04);
      add(gZzz, barGeo, lilacMat, cx, cy, FZ + 0.01, sz * 1.12, sz * 0.22, 0.04, -0.85);
    };
    addZ(0.68, 0.48, 0.17);
    addZ(0.86, 0.68, 0.11);

    const allGroups = [
      gEyesOpen,
      gEyesHappy,
      gEyesSleep,
      gEyesWink,
      gEyesPlay,
      gEyesHeart,
      gEyesDizzy,
      gMouthSmile,
      gMouthOpen,
      gMouthO,
      gMouthCat,
      gMouthWavy,
      gStarL,
      gStarR,
      gHearts,
      gQuestion,
      gZzz,
    ];

    const applyExpr = (expr: PetExpression) => {
      for (const g of allGroups) g.visible = false;
      tongueMesh.visible = false;
      switch (expr) {
        case "happy":
          gEyesHappy.visible = true;
          gMouthOpen.visible = true;
          break;
        case "excited":
          gEyesHappy.visible = true;
          gMouthOpen.visible = true;
          gStarL.visible = true;
          gStarR.visible = true;
          break;
        case "sleep":
          gEyesSleep.visible = true;
          gMouthO.visible = true;
          gZzz.visible = true;
          break;
        case "curious":
          gEyesOpen.visible = true;
          gMouthO.visible = true;
          gQuestion.visible = true;
          break;
        case "play":
          gEyesPlay.visible = true;
          gMouthOpen.visible = true;
          gStarR.visible = true;
          break;
        case "love":
          gEyesHeart.visible = true;
          gMouthSmile.visible = true;
          gHearts.visible = true;
          break;
        case "wink":
          gEyesWink.visible = true;
          gMouthCat.visible = true;
          gStarR.visible = true;
          break;
        case "shy":
          gEyesSleep.visible = true;
          gMouthWavy.visible = true;
          break;
        case "dizzy":
          gEyesDizzy.visible = true;
          gMouthWavy.visible = true;
          break;
        case "eat":
          gEyesHappy.visible = true;
          gMouthOpen.visible = true;
          tongueMesh.visible = true;
          break;
        case "drink":
          gEyesHappy.visible = true;
          gMouthO.visible = true;
          break;
        case "bathe":
          gEyesHappy.visible = true;
          gMouthSmile.visible = true;
          break;
        default:
          gEyesOpen.visible = true;
          gMouthSmile.visible = true;
          break;
      }
    };
    applyExprRef.current = applyExpr;
    applyExpr(expressionRef.current ?? "idle");

    // ---- 道具：饭碗（eat） ----
    const bowlGroup = new THREE.Group();
    const bowlMat = new THREE.MeshToonMaterial({ color: "#f0cf9c", gradientMap });
    const rimMat = new THREE.MeshToonMaterial({ color: "#ffe9c4", gradientMap });
    const riceMat = new THREE.MeshBasicMaterial({ color: "#fffaf0" });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.2, 32), bowlMat);
    bowl.position.y = 0.1;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 12, 36), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.2;
    const rice = new THREE.Mesh(new THREE.SphereGeometry(0.25, 24, 16), riceMat);
    rice.scale.set(1, 0.55, 1);
    rice.position.y = 0.22;
    bowlGroup.add(bowl, rim, rice);
    const bits: THREE.Mesh[] = ["#f7c873", "#ffd98a", "#f7c873"].map((c, i) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 14, 10),
        new THREE.MeshBasicMaterial({ color: c }),
      );
      m.position.set(-0.13 + i * 0.13, 0.34, 0.05);
      bowlGroup.add(m);
      return m;
    });
    bowlGroup.scale.setScalar(0.86);
    bowlGroup.position.set(0, -1.3, 0.66);
    root.add(bowlGroup);

    // 飞向嘴里的饭粒（3D 小团子）
    const morselGeo = new THREE.SphereGeometry(0.07, 14, 10);
    const morselMat = new THREE.MeshBasicMaterial({ color: "#ffd98a" });
    const morsels = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(morselGeo, morselMat);
      root.add(m);
      return m;
    });

    // ---- 道具：水杯 + 吸管（drink） ----
    // 杯子固定在右前方，吸管从杯口斜着连到幽灵嘴边（顶端正好在嘴里），不自己乱飞
    const cupGroup = new THREE.Group();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#eaf6ff",
      roughness: 0.06,
      transparent: true,
      opacity: 0.45,
      clearcoat: 1,
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.125, 0.34, 28), glassMat);
    glass.position.y = 0.17;
    const waterGeo = new THREE.CylinderGeometry(0.12, 0.105, 0.22, 24);
    waterGeo.translate(0, 0.11, 0);
    const waterMat = new THREE.MeshBasicMaterial({ color: "#73c6ff" });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = 0.05;
    const cupBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 24), rimMat);
    cupGroup.add(glass, water, cupBase);
    cupGroup.position.set(0.52, -1.06, 0.52);
    root.add(cupGroup);

    const mouthLocal = new THREE.Vector3(0, -0.16, FRONT_Z + 0.025);
    const mouthRoot = new THREE.Vector3();
    const mouthRest = new THREE.Vector3(0, -0.16, FRONT_Z + 0.02);
    const cupTopWorld = new THREE.Vector3(0.52, -1.06 + 0.33, 0.52);
    const strawDir = mouthRest.clone().sub(cupTopWorld);
    const strawLen = strawDir.length();
    strawDir.normalize();
    const strawGeo = new THREE.CylinderGeometry(0.022, 0.022, strawLen + 0.02, 10);
    const strawMat = new THREE.MeshBasicMaterial({ color: "#ff8fb8" });
    const straw = new THREE.Mesh(strawGeo, strawMat);
    straw.position.copy(cupTopWorld).add(strawDir.clone().multiplyScalar(strawLen / 2 - 0.01));
    straw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), strawDir);
    root.add(straw);

    // 吸管口的小气泡
    const sipGeo = new THREE.SphereGeometry(0.03, 12, 8);
    const sipMat = new THREE.MeshBasicMaterial({ color: "#bfe8ff" });
    const sipBubbles = [0, 1].map(() => {
      const m = new THREE.Mesh(sipGeo, sipMat);
      root.add(m);
      return m;
    });

    // ---- 道具：洗澡泡沫 + 泡泡（bathe） ----
    const foamGroup = new THREE.Group();
    const foamMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
    const foamGeo = new THREE.SphereGeometry(1, 18, 12);
    const foamOffsets: [number, number, number, number][] = [
      [-0.3, 1.0, 0.14, 0.17],
      [0.0, 1.1, 0.12, 0.2],
      [0.3, 1.0, 0.14, 0.16],
      [-0.46, 0.88, 0.06, 0.12],
      [0.46, 0.88, 0.06, 0.12],
    ];
    for (const [x, y, z, r] of foamOffsets) {
      const f = new THREE.Mesh(foamGeo, foamMat);
      f.position.set(x, y, z);
      f.scale.setScalar(r);
      foamGroup.add(f);
    }
    bodyGroup.add(foamGroup);

    const bubblesGroup = new THREE.Group();
    const bubbleMat = new THREE.MeshBasicMaterial({ color: "#bfe6ff", transparent: true, opacity: 0.75 });
    const bubbleGeo = new THREE.SphereGeometry(0.07, 14, 10);
    const bubbleMeshes: { mesh: THREE.Mesh; angle: number; offset: number; speed: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(bubbleGeo, bubbleMat);
      bubblesGroup.add(b);
      bubbleMeshes.push({ mesh: b, angle: i * 1.05, offset: i * 0.17, speed: 0.5 + (i % 3) * 0.08 });
    }
    root.add(bubblesGroup);

    // 清洁时从头顶落下的水珠
    const dropGeo = new THREE.SphereGeometry(0.045, 10, 8);
    const dropMat = new THREE.MeshBasicMaterial({ color: "#8fd0ff" });
    const drops = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.scale.set(1, 1.5, 1);
      root.add(m);
      return m;
    });

    // ---- 道具：皮球（play） ----
    const ballGeo = new THREE.SphereGeometry(0.17, 24, 16);
    const ballMat = new THREE.MeshToonMaterial({ color: "#ff8fb8", gradientMap });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    root.add(ball);

    const start = performance.now();
    const animate = () => {
      if (stopped) return;
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      if (now - lastFrame < 28) return;
      lastFrame = now;
      const t = (now - start) / 1000;
      const expr = expressionRef.current ?? "idle";
      const dragNow = draggingRef.current;
      const idle = idleAnimRef.current;
      const hov = hoveringRef.current;

      bodyGroup.position.set(0, 0, 0);
      bodyGroup.rotation.set(0, 0, 0);
      bodyGroup.scale.set(1, 1, 1);
      gMouthOpen.scale.set(1, 1, 1);
      root.position.set(0, 0.02 + Math.sin(t * 1.9) * 0.035, 0);
      root.rotation.z = 0;
      root.scale.setScalar(1 + (hov && !dragNow ? 0.05 : 0));

      // 鼠标透视旋转加强（±~15°），并带轻微常驻左右摆动，让 3D 体积一眼可见
      let targetRotX = THREE.MathUtils.degToRad((tiltRef.current?.x ?? 0) * 0.85);
      let targetRotY = THREE.MathUtils.degToRad((tiltRef.current?.y ?? 0) * 0.85) + Math.sin(t * 0.75) * 0.12;
      if (idle === "lookL") targetRotY += 0.42;
      else if (idle === "lookR") targetRotY -= 0.42;
      // 玩耍时身体微微转向皮球，进食/喝水时朝向碗和杯子
      if (expr === "play") targetRotY -= 0.18;
      else if (expr === "drink") targetRotY += 0.06;
      if (idle === "spin") {
        root.rotation.y = (t % 1) * Math.PI * 2;
      } else {
        root.rotation.y += (targetRotY - root.rotation.y) * 0.12;
      }
      root.rotation.x += (targetRotX - root.rotation.x) * 0.12;

      if (dragNow) {
        root.rotation.z = Math.sin(t * 9) * 0.18;
        root.position.y += 0.08;
      }

      bowlGroup.visible = expr === "eat";
      cupGroup.visible = expr === "drink";
      straw.visible = expr === "drink";
      sipBubbles.forEach((b) => (b.visible = expr === "drink"));
      foamGroup.visible = expr === "bathe";
      bubblesGroup.visible = expr === "bathe";
      drops.forEach((d) => (d.visible = expr === "bathe"));
      ball.visible = expr === "play";
      // 饭粒只在进食动画中显示；否则停在 root 原点会变成肚子上的黄点
      if (expr !== "eat") morsels.forEach((m) => (m.visible = false));

      switch (expr) {
        case "happy":
          bodyGroup.position.y = Math.abs(Math.sin(t * 7)) * 0.1;
          break;
        case "excited":
          bodyGroup.position.y = Math.abs(Math.sin(t * 8.5)) * 0.14;
          bodyGroup.rotation.z = Math.sin(t * 8.5) * 0.06;
          break;
        case "sleep":
          bodyGroup.scale.set(1 + Math.sin(t * 1.5) * 0.02, 1 - Math.sin(t * 1.5) * 0.025, 1);
          break;
        case "love":
          bodyGroup.scale.setScalar(1 + Math.sin(t * 4) * 0.035);
          bodyGroup.rotation.z = Math.sin(t * 2.5) * 0.05;
          break;
        case "wink":
          bodyGroup.rotation.z = Math.sin(t * 3) * 0.08;
          break;
        case "shy":
          bodyGroup.scale.set(1 + Math.sin(t * 5) * 0.03, 1 - Math.sin(t * 5) * 0.045, 1);
          break;
        case "dizzy":
          bodyGroup.rotation.z = Math.sin(t * 9) * 0.15;
          break;
        case "play": {
          bodyGroup.position.y = Math.abs(Math.sin(t * 6.2)) * 0.12;
          bodyGroup.rotation.z = Math.sin(t * 6.2) * 0.07;
          // 皮球在幽灵身前（z 更靠前）弹跳，不会穿进身体
          const bt = (t % 0.9) / 0.9;
          ball.position.set(
            0.45 - bt * 0.2,
            -1.02 + Math.abs(Math.sin(bt * Math.PI * 2)) * 0.52,
            1.02,
          );
          break;
        }
        case "eat": {
          // 凑向饭碗：身体略微前倾下沉
          bodyGroup.rotation.x = -0.06 + Math.sin(t * 7) * 0.015;
          bodyGroup.position.set(0, -0.12 + Math.sin(t * 7) * 0.02, 0.05);
          bodyGroup.updateMatrix();
          // 嘴部的实时位置（跟着身体移动/旋转）
          mouthRoot.copy(mouthLocal).applyMatrix4(bodyGroup.matrix);
          const startPos = new THREE.Vector3(0, -0.93, 0.7);
          // 三颗饭粒依次从碗里沿弧线飞进嘴里，在嘴边缩小消失
          const cycle = 1.8;
          const fly = 0.55;
          morsels.forEach((m, i) => {
            const u = (t + i * 0.6) % cycle;
            if (u < 0.35 || u > 1.15) {
              m.visible = false;
              return;
            }
            m.visible = true;
            if (u < 0.35 + fly) {
              const v = (u - 0.35) / fly;
              const e = v * v * (3 - 2 * v);
              m.position.lerpVectors(startPos, mouthRoot, e);
              m.position.y += Math.sin(e * Math.PI) * 0.26;
              m.scale.setScalar(1);
            } else {
              const k = Math.min(1, (u - 0.35 - fly) / 0.25);
              m.position.copy(mouthRoot);
              m.scale.setScalar(Math.max(0.01, 1 - k));
            }
          });
          // 嘴巴开合咀嚼
          gMouthOpen.scale.y = 0.72 + Math.sin(t * 9) * 0.22;
          break;
        }
        case "drink": {
          const u = (t % 2.4) / 2.4;
          const sip = u < 0.5 ? smoothstep(0.08, 0.42, u) : 1 - smoothstep(0.58, 0.92, u);
          water.scale.y = 1 - sip * 0.55;
          // 幽灵微微前倾吸吸管（吸管顶端就在嘴边）
          bodyGroup.rotation.x = -0.05 * sip + Math.sin(t * 2.4) * 0.008;
          bodyGroup.position.y = -0.02 * sip;
          // 吸管口的小气泡往上飘
          sipBubbles.forEach((b, i) => {
            const bu = (t * 0.9 + i * 0.5) % 1;
            b.position.set(
              (i === 0 ? -0.05 : 0.07) + Math.sin(bu * 6 + i) * 0.02,
              -0.12 + bu * 0.34,
              FRONT_Z + 0.04 + bu * 0.08,
            );
            b.scale.setScalar(0.5 + (1 - bu) * 0.6);
          });
          break;
        }
        case "bathe": {
          bodyGroup.rotation.z = Math.sin(t * 5.2) * 0.07;
          bodyGroup.scale.set(
            1 + Math.sin(t * 5.2) * 0.025,
            1 - Math.sin(t * 5.2) * 0.03,
            1,
          );
          // 水珠从头顶落下
          drops.forEach((d, i) => {
            const du = (t * 0.75 + i * 0.34) % 1;
            d.position.set(i === 0 ? -0.26 : i === 1 ? 0 : 0.26, 1.92 - du * 1.05, 0.16);
            d.scale.set(1, 1.5, 1);
          });
          for (const b of bubbleMeshes) {
            const u = (t * b.speed + b.offset) % 1;
            b.mesh.position.set(
              Math.cos(b.angle + t * 0.3) * 0.82,
              -0.95 + u * 2.2,
              0.3 + Math.sin(b.angle) * 0.25,
            );
            b.mesh.scale.setScalar(0.6 + u * 0.6);
          }
          break;
        }
        default:
          break;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      applyExprRef.current = null;
      const allDisposables: { dispose: () => void }[] = [
        bodyGeo,
        bodyMat,
        outlineGeo,
        outlineMat,
        gradientMap,
        glossGeo,
        glossMat,
        circleGeo,
        eyeArcGeo,
        smallArcGeo,
        barGeo,
        heartGeo,
        starGeo,
        qArcGeo,
        inkMat,
        whiteMat,
        mouthMat,
        tongueMat,
        blushMat,
        yellowMat,
        lilacMat,
        heartMat,
        pinkMat,
        openMouthGeo,
        bowl.geometry,
        bowlMat,
        rim.geometry,
        rimMat,
        rice.geometry,
        riceMat,
        glass.geometry,
        glassMat,
        waterGeo,
        waterMat,
        strawGeo,
        strawMat,
        sipGeo,
        sipMat,
        morselGeo,
        morselMat,
        dropGeo,
        dropMat,
        cupBase.geometry,
        foamGeo,
        foamMat,
        bubbleGeo,
        bubbleMat,
        ballGeo,
        ballMat,
      ];
      for (const d of allDisposables) {
        try {
          d.dispose();
        } catch {
          /* ignore */
        }
      }
      for (const b of bits) {
        b.geometry.dispose();
        (b.material as THREE.Material).dispose();
      }
      canvas.removeEventListener("webglcontextlost", onContextLost);
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [size, color0, color1]);

  if (failed) {
    return (
      <>
        {fallback ?? (
          <div
            style={{ width: size, height: size }}
            aria-label="3D 幽灵"
            role="img"
          />
        )}
      </>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{ width: size, height: size }}
      aria-label="3D 幽灵"
      role="img"
    />
  );
}
