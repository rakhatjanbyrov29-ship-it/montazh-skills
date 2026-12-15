import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { useStore } from "../lib/store";
import logoUrl from "../assets/fc-kaysar-logo.jpg";
import { FIELD, ROOF_OPENING, SHELL, roofProfile } from "./layout";
import { MAT, TEX } from "./materials";
import { Beams, unitBox, unitCyl, type Beam } from "./geo";
import { ledBoardTexture, netTexture, scoreboardTexture } from "./textures";
import { makeGrass } from "./grass";
import { BEAMS, beamGeometry, beamMaterial } from "./atmosphere";
import { CornerFlags, Dugouts, Entrances, upgradeGoldMaterial, useScoreClock } from "./stadiumDetail";
import { useFrame } from "@react-three/fiber";

const dummy = new THREE.Object3D();

/** Точка на крыше: луч из центра под углом th, t=0 — край проёма, t=1 — край овала. */
export function roofPoint(th: number, t: number, out = new THREE.Vector3()) {
  const c = Math.cos(th), s = Math.sin(th);
  const kin = Math.min(ROOF_OPENING.x / Math.max(Math.abs(c), 1e-6), ROOF_OPENING.z / Math.max(Math.abs(s), 1e-6));
  const kout = 1 / Math.sqrt((c / SHELL.a) ** 2 + (s / SHELL.b) ** 2);
  const k = kin + (kout - kin) * t;
  return out.set(c * k, roofProfile(t), s * k);
}

const ellipsePt = (phi: number, a: number, b: number, y: number) => new THREE.Vector3(a * Math.cos(phi), y, b * Math.sin(phi));
/** Наружная нормаль эллипса в точке (для ориентации плоских профилей фасада). */
const ellipseNormal = (p: THREE.Vector3) => new THREE.Vector3(p.x / SHELL.a ** 2, 0, p.z / SHELL.b ** 2).normalize();

/** Плоская лента по эллипсу (прямоугольное сечение w×h) — горизонтальные пояса фасада. */
function ellipseBand(a: number, b: number, y: number, w: number, h: number, seg = 360) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const prof: [number, number][] = [
    [-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2],
  ];
  for (let i = 0; i <= seg; i++) {
    const phi = (i / seg) * Math.PI * 2;
    const p = ellipsePt(phi, a, b, y);
    const n = ellipseNormal(p);
    prof.forEach(([dx, dy], k) => {
      pos.push(p.x + n.x * dx, p.y + dy, p.z + n.z * dx);
      uv.push((i / seg) * 180, k / 4);
    });
  }
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < 4; k++) {
      const a0 = i * 4 + k, a1 = i * 4 + ((k + 1) % 4), b0 = a0 + 4, b1 = a1 + 4;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Скруглённый борт крыши по внешнему краю. */
function ellipseTube(a: number, b: number, y: number, r: number) {
  const pts = Array.from({ length: 180 }, (_, i) => ellipsePt((i / 180) * Math.PI * 2, a, b, y));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 360, r, 12, true);
}

/** Поле: PBR-газон, искусственная трава вокруг, ворота с сетками, флажки, скамейки, LED-борта. */
export function Pitch() {
  const grass = useMemo(() => makeGrass(), []);
  const quality = useStore((s) => s.quality);
  const layers = quality === "high" ? 10 : quality === "medium" ? 6 : 0;
  const shellRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = shellRef.current;
    if (!m) return;
    const sh = (grass.shell.userData as { shader?: { uniforms: { uLayers: { value: number } } } }).shader;
    if (sh) sh.uniforms.uLayers.value = layers;
    for (let i = 0; i < layers; i++) {
      dummy.position.set(0, 0.066 + (i + 1) * (0.045 / layers), 0);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.count = layers;
    m.instanceMatrix.needsUpdate = true;
  }, [layers, grass]);
  useFrame(({ camera }, dt) => {
    grass.uniforms.uCam.value.copy(camera.position);
    // бегущая строка на LED-бортах
    LED_MATS.forEach((m) => {
      if (m.map) m.map.offset.x = (m.map.offset.x + Math.min(dt, 0.1) * 0.045) % 1;
    });
    const m = shellRef.current;
    if (!m) return;
    const sh = (grass.shell.userData as { shader?: { uniforms: { uLayers: { value: number } } } }).shader;
    if (sh) sh.uniforms.uLayers.value = layers;
    // ворс рисуется только в квадрате вокруг камеры и только когда она низко над газоном
    const near = camera.position.y < 14 && Math.abs(camera.position.x) < FIELD.length / 2 + 25 && Math.abs(camera.position.z) < FIELD.width / 2 + 25;
    m.visible = near && layers > 0;
    if (near) {
      m.position.x = THREE.MathUtils.clamp(camera.position.x, -FIELD.length / 2, FIELD.length / 2);
      m.position.z = THREE.MathUtils.clamp(camera.position.z, -FIELD.width / 2, FIELD.width / 2);
    }
  });
  const net = useMemo(() => netTexture(), []);
  const led = useMemo(() => {
    const t = ledBoardTexture();
    return t;
  }, []);
  const ledMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: led, emissiveMap: led, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.6, roughness: 0.4 });
    MAT_DYNAMIC.led = m;
    return m;
  }, [led]);
  const boards = useMemo(() => {
    // [x, z, длина, поворот]
    const z = FIELD.width / 2 + 3.2, x = FIELD.length / 2 + 4.5;
    return [
      [0, z, 92, Math.PI],
      [-33, -z, 30, 0],
      [33, -z, 30, 0],
      [-x, 0, 44, Math.PI / 2],
      [x, 0, 44, -Math.PI / 2],
    ] as [number, number, number, number][];
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow material={MAT.surround}>
        <planeGeometry args={[124, 85]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} receiveShadow material={grass.base}>
        <planeGeometry args={[FIELD.length + 8, FIELD.width + 7]} />
      </mesh>
      <instancedMesh ref={shellRef} args={[undefined, grass.shell, 12]} receiveShadow frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[56, 56]} />
      </instancedMesh>
      {[-1, 1].map((s) => (
        <Goal key={s} side={s} net={net} />
      ))}
      <CornerFlags />
      {boards.map(([x, z, len, ry], i) => {
        const t = led.clone();
        t.repeat.set(len / 30, 1);
        t.needsUpdate = true;
        return (
          <group key={i} position={[x, 0, z]} rotation={[0, ry, 0]}>
            <mesh position={[0, 0.5, 0]} castShadow material={MAT.darkWall}>
              <boxGeometry args={[len, 0.95, 0.35]} />
            </mesh>
            <mesh position={[0, 0.52, 0.18]}>
              <planeGeometry args={[len - 0.1, 0.8]} />
              <meshStandardMaterial map={t} emissiveMap={t} emissive="#ffffff" emissiveIntensity={ledMat.emissiveIntensity} roughness={0.4} onUpdate={(m) => LED_MATS.add(m)} />
            </mesh>
          </group>
        );
      })}
      <Dugouts />
    </group>
  );
}

/** Материалы, яркость которых меняет освещение (день/закат/ночь). */
export const MAT_DYNAMIC: { led?: THREE.MeshStandardMaterial; board?: THREE.MeshBasicMaterial; downlight?: THREE.MeshStandardMaterial } = {};
export const LED_MATS = new Set<THREE.MeshStandardMaterial>();

function Goal({ side, net }: { side: number; net: THREE.Texture }) {
  const x = (side * FIELD.length) / 2;
  const w = 7.32, h = 2.44, d = 2;
  const netMat = useMemo(() => {
    const t = net.clone();
    t.repeat.set(6, 2);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.35, side: THREE.DoubleSide, color: "#ffffff", roughness: 0.8 });
  }, [net]);
  const support: Beam[] = useMemo(
    () => [
      [new THREE.Vector3(0, h, -w / 2), new THREE.Vector3(d, 0.2, -w / 2)],
      [new THREE.Vector3(0, h, w / 2), new THREE.Vector3(d, 0.2, w / 2)],
      [new THREE.Vector3(d, 0.05, -w / 2), new THREE.Vector3(d, 0.05, w / 2)],
    ],
    [],
  );
  return (
    <group position={[x, 0, 0]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[0, h / 2, z]} material={MAT.white} castShadow>
          <cylinderGeometry args={[0.06, 0.06, h, 16]} />
        </mesh>
      ))}
      <mesh position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT.white} castShadow>
        <cylinderGeometry args={[0.06, 0.06, w + 0.12, 16]} />
      </mesh>
      <Beams beams={support} w={0.04} h={0.04} geometry={unitCyl} material={MAT.white} cast={false} />
      <mesh position={[d, h * 0.42, 0]} rotation={[0, Math.PI / 2, 0]} material={netMat}>
        <planeGeometry args={[w, h * 0.84]} />
      </mesh>
      <mesh position={[d / 2, h * 0.6, 0]} rotation={[Math.PI / 2 - Math.atan2(h * 0.8, d), 0, Math.PI / 2]} material={netMat}>
        <planeGeometry args={[w, Math.hypot(d, h * 0.8)]} />
      </mesh>
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[d / 2, h / 2, z]} material={netMat}>
          <planeGeometry args={[d, h]} />
        </mesh>
      ))}
    </group>
  );
}

/** Табло (LED) в углу за трибуной D, как на фото. Логотип клуба — без изменений. */
function Scoreboard() {
  const clock = useScoreClock();
  const [board, setBoard] = useState(() => scoreboardTexture(null));
  useEffect(() => {
    const img = new Image();
    img.onload = () => setBoard(scoreboardTexture(img));
    img.src = logoUrl;
  }, []);
  return (
    <group position={[74.6, 12.4, 17]} rotation={[0, -Math.PI / 2, 0]}>
      <mesh position={[0, 0, -0.4]} material={MAT.darkSteel} castShadow>
        <boxGeometry args={[11.2, 5.2, 0.7]} />
      </mesh>
      <mesh position={[0, -3.6, -0.5]} material={MAT.darkSteel}>
        <boxGeometry args={[0.5, 2.2, 0.5]} />
      </mesh>
      <mesh position={[0, 0, -0.03]}>
        <planeGeometry args={[10.6, 4.64]} />
        <meshBasicMaterial map={board} toneMapped={false} color={new THREE.Color(1.6, 1.6, 1.6)} onUpdate={(m) => (MAT_DYNAMIC.board = m)} />
      </mesh>
      {/* идущие часы матча поверх надписи 90:00 */}
      <mesh position={[4.31, 2.07, -0.02]}>
        <planeGeometry args={[1.59, 0.53]} />
        <meshBasicMaterial map={clock} toneMapped={false} color={new THREE.Color(1.6, 1.6, 1.6)} />
      </mesh>
    </group>
  );
}

/** Золотистая крыша с прямоугольным проёмом, фермы, прожекторы, подсветка борта, табло. */
export function Roof() {
  const visible = useStore((s) => s.roofVisible);
  const group = useRef<THREE.Group>(null);
  const [shown, setShown] = useState(true);

  const { top, under } = useMemo(() => {
    const N = 360, M = 18;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const p = new THREE.Vector3();
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= M; j++) {
        roofPoint((i / N) * Math.PI * 2, j / M, p);
        pos.push(p.x, p.y, p.z);
        uv.push(i / N, j / M);
      }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j, b = (i + 1) * (M + 1) + j;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) {
      g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]]));
      g.computeVertexNormals();
    }
    g.computeTangents?.();
    const u = g.clone();
    u.translate(0, -0.45, 0);
    return { top: g, under: u };
  }, []);

  const goldRoof = useMemo(() => {
    const r = TEX.roof;
    for (const t of [r.map, r.normalMap, r.roughnessMap]) t?.repeat.set(8, 1);
    return new THREE.MeshPhysicalMaterial({
      map: r.map,
      normalMap: r.normalMap,
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: r.roughnessMap,
      metalness: 0.62,
      roughness: 0.75,
      clearcoat: 0.2,
      clearcoatRoughness: 0.35,
      envMapIntensity: 1.2,
    });
  }, []);
  const underMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3c4046", roughness: 0.75, metalness: 0.3, side: THREE.BackSide }), []);

  // Фермы под крышей
  const trusses = useMemo(() => {
    const beams: Beam[] = [];
    const K = 84;
    for (let k = 0; k < K; k++) {
      const th = (k / K) * Math.PI * 2;
      const steps = 7;
      let prevTop: THREE.Vector3 | null = null, prevBot: THREE.Vector3 | null = null;
      for (let j = 0; j <= steps; j++) {
        const t = (j / steps) * 0.82;
        const tp = roofPoint(th, t).add(new THREE.Vector3(0, -0.6, 0));
        const bt = tp.clone().add(new THREE.Vector3(0, -(0.7 + 2.3 * (1 - t / 0.82)), 0));
        beams.push([tp.clone(), bt.clone()]);
        if (prevTop && prevBot) beams.push([prevTop, tp.clone()], [prevBot, bt.clone()], [prevBot, tp.clone()]);
        prevTop = tp;
        prevBot = bt;
      }
    }
    return beams;
  }, []);
  // Окантовка проёма: светлый борт с прожекторами
  const edge = useMemo(() => {
    const X = ROOF_OPENING.x, Z = ROOF_OPENING.z, y = roofProfile(0) - 0.3;
    const c = [new THREE.Vector3(-X, y, -Z), new THREE.Vector3(X, y, -Z), new THREE.Vector3(X, y, Z), new THREE.Vector3(-X, y, Z)];
    return c.map((p, i) => [p, c[(i + 1) % 4]] as Beam);
  }, []);

  // Прожекторы на мачтах по краю проёма (как на фото)
  const lamps = useMemo(() => {
    const out: { p: THREE.Vector3; look: THREE.Vector3 }[] = [];
    const X = ROOF_OPENING.x + 0.8, Z = ROOF_OPENING.z + 0.8, y = roofProfile(0.02) + 2.9;
    for (let x = -X + 4; x <= X - 4; x += 5.4) for (const z of [-Z, Z]) out.push({ p: new THREE.Vector3(x, y, z), look: new THREE.Vector3(x * 0.5, 0, -z * 0.3) });
    for (let z = -Z + 5; z <= Z - 5; z += 5.6) for (const x of [-X, X]) out.push({ p: new THREE.Vector3(x, y, z), look: new THREE.Vector3(-x * 0.3, 0, z * 0.5) });
    return out;
  }, []);
  const poles = useMemo(() => lamps.map(({ p }) => [p.clone().setY(p.y - 3.4), p.clone().setY(p.y - 0.25)] as Beam), [lamps]);
  const heads = useRef<THREE.InstancedMesh>(null);
  const lens = useRef<THREE.InstancedMesh>(null);
  const beams = useRef<THREE.InstancedMesh>(null);
  const beamGeo = useMemo(() => beamGeometry(), []);
  const beamMat = useMemo(() => beamMaterial(), []);
  // лучи включаются только когда видны (вечер/ночь, взгляд снаружи): иначе они мешали бы расчёту затенения
  useFrame(({ camera }) => {
    if (beams.current) beams.current.visible = BEAMS.uniforms.uI.value > 0.002 && camera.position.length() > 90;
  });
  useLayoutEffect(() => {
    lamps.forEach(({ p, look }, i) => {
      // луч света: конус от прожектора к полю
      const len = p.distanceTo(look);
      dummy.position.copy(p);
      dummy.scale.set(len * 0.11, len * 0.11, len);
      dummy.lookAt(look);
      dummy.updateMatrix();
      beams.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.copy(p);
      dummy.scale.set(1.15, 0.8, 0.45);
      dummy.lookAt(look);
      dummy.updateMatrix();
      heads.current!.setMatrixAt(i, dummy.matrix);
      dummy.translateZ(0.24);
      dummy.scale.set(1.0, 0.66, 0.05);
      dummy.updateMatrix();
      lens.current!.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [heads.current!, lens.current!, beams.current!]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [lamps]);

  // Подсветка под бортом крыши по периметру (тёплые точки на фото заката)
  const downlights = useRef<THREE.InstancedMesh>(null);
  const DL = 120;
  const downMat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: "#222", emissive: new THREE.Color("#ffc27a"), emissiveIntensity: 1, toneMapped: false });
    MAT_DYNAMIC.downlight = m;
    return m;
  }, []);
  useLayoutEffect(() => {
    const m = downlights.current!;
    for (let i = 0; i < DL; i++) {
      const p = ellipsePt((i / DL) * Math.PI * 2, SHELL.a + 1.0, SHELL.b + 1.0, SHELL.height - 0.35);
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(0.5, 0.08, 0.5);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, []);

  const fascia = useMemo(() => ellipseTube(SHELL.a + 0.7, SHELL.b + 0.7, SHELL.height + 0.45, 0.95), []);

  // Плавно поднять и растворить крышу
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    const mats = [goldRoof, underMat];
    if (visible) setShown(true);
    mats.forEach((m) => {
      m.transparent = true;
      m.needsUpdate = true;
    });
    const tl = gsap.timeline({
      onComplete: () => {
        if (!visible) setShown(false);
        else
          mats.forEach((m) => {
            m.transparent = false;
            m.needsUpdate = true;
          });
      },
    });
    tl.to(g.position, { y: visible ? 0 : 26, duration: 1.2, ease: "power3.inOut" }, 0);
    mats.forEach((m) => tl.to(m, { opacity: visible ? 1 : 0, duration: 1.2, ease: "power2.inOut" }, 0));
    return () => {
      tl.kill();
    };
  }, [visible, goldRoof, underMat]);

  return (
    <group>
      <group ref={group} visible={shown}>
        <mesh geometry={top} material={goldRoof} castShadow receiveShadow name="roof" />
        <mesh geometry={under} material={underMat} />
        <Beams beams={trusses} w={0.2} h={0.2} material={MAT.steel} cast={false} />
        <Beams beams={edge} w={0.9} h={1.3} material={MAT.white} />
        <Beams beams={poles} w={0.14} h={0.14} geometry={unitCyl} material={MAT.steel} cast={false} />
        <instancedMesh ref={heads} args={[unitBox, MAT.darkSteel, lamps.length]} />
        <instancedMesh ref={lens} args={[unitBox, MAT.floodLens, lamps.length]} />
        <instancedMesh ref={beams} args={[beamGeo, beamMat, lamps.length]} raycast={() => null} renderOrder={5} />
      </group>
      {/* борт крыши и подсветка остаются на месте: это часть фасада */}
      <mesh geometry={fascia} material={MAT.gold} castShadow receiveShadow />
      <instancedMesh ref={downlights} args={[unitCyl, downMat, DL]} />
      <Scoreboard />
    </group>
  );
}

/** Овальный фасад: тёмное остекление с импостами и золотая треугольная решётка (как на фото). */
export function Facade() {
  useMemo(() => upgradeGoldMaterial(), []);
  const glassGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, SHELL.height - 0.4, 240, 1, true);
    g.scale(SHELL.a - 1.4, 1, SHELL.b - 1.4);
    g.translate(0, (SHELL.height - 0.4) / 2 + 0.2, 0);
    g.computeVertexNormals();
    return g;
  }, []);
  useMemo(() => {
    // 4 панели в тайле: ~1.9 м панель по периметру ≈ 570 м → 75 тайлов
    for (const t of [TEX.glassTex.map, TEX.glassTex.roughnessMap, TEX.glassTex.emissiveMap]) t.repeat.set(75, 1);
  }, []);
  // Решётка: длинные диагонали пересекаются на поясах — получаются ромбы и треугольники
  const { lattice, bands } = useMemo(() => {
    const N = 108, a = SHELL.a + 0.15, b = SHELL.b + 0.15;
    const H = SHELL.height;
    const ys = [0.25, H * 0.25, H * 0.5, H * 0.75, H - 0.2];
    const beams: Beam[] = [];
    for (let i = 0; i < N; i++) {
      const p0 = (i / N) * Math.PI * 2, p1 = ((i + 1) / N) * Math.PI * 2;
      for (const [y0, y1] of [
        [ys[0], ys[2]],
        [ys[2], ys[4]],
      ]) {
        beams.push([ellipsePt(p0, a, b, y0), ellipsePt(p1, a, b, y1)]);
        beams.push([ellipsePt(p1, a, b, y0), ellipsePt(p0, a, b, y1)]);
      }
    }
    const bands = ys.map((y, i) => ellipseBand(a, b, y, i === 0 || i === 4 ? 1.3 : 0.9, i === 4 ? 0.7 : 0.38));
    return { lattice: beams, bands };
  }, []);
  return (
    <group>
      <mesh geometry={glassGeo} material={MAT.glass} receiveShadow />
      <Entrances />
      <Beams beams={lattice} w={0.62} h={1.1} material={MAT.gold} normal={ellipseNormal} />
      {bands.map((g, i) => (
        <mesh key={i} geometry={g} material={MAT.gold} castShadow receiveShadow />
      ))}
    </group>
  );
}

/** Углы между трибунами (закрытые объёмы до фасада) и пол внутри овала. */
export function Bowl() {
  const floor = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absellipse(0, 0, SHELL.a - 1.4, SHELL.b - 1.4, 0, Math.PI * 2, false, 0);
    const g = new THREE.ShapeGeometry(sh, 96);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
    return g;
  }, []);
  const corner = useMemo(() => {
    // контур: от торца трибуны A до трибуны D и по дуге овала
    const x0 = 51, z0 = 29, m = 2.2;
    const sh = new THREE.Shape();
    sh.moveTo(x0, z0);
    const xe = (SHELL.a - m) * Math.sqrt(1 - (z0 / (SHELL.b - m)) ** 2);
    sh.lineTo(xe, z0);
    const phi0 = Math.atan2(z0 / (SHELL.b - m), xe / (SHELL.a - m));
    const ze = (SHELL.b - m) * Math.sqrt(1 - (x0 / (SHELL.a - m)) ** 2);
    const phi1 = Math.atan2(ze / (SHELL.b - m), x0 / (SHELL.a - m));
    for (let k = 1; k <= 16; k++) {
      const p = phi0 + ((phi1 - phi0) * k) / 16;
      sh.lineTo((SHELL.a - m) * Math.cos(p), (SHELL.b - m) * Math.sin(p));
    }
    sh.lineTo(x0, z0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 10.5, bevelEnabled: false });
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 9.6, uv.getY(i) / 9.6);
    g.rotateX(Math.PI / 2);
    g.translate(0, 10.5, 0);
    return g;
  }, []);
  return (
    <group>
      <mesh geometry={floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={MAT.concrete} receiveShadow />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} scale={[sx, 1, sz]}>
            <mesh geometry={corner} material={[MAT.concrete, MAT.cladding]} castShadow receiveShadow />
            {/* остеклённый холл в углу */}
            <mesh position={[51 + 0.05, 7.2, 35]} rotation={[0, sx * sz > 0 ? -Math.PI / 2 : -Math.PI / 2, 0]} material={MAT.glassPlain}>
              <planeGeometry args={[10, 3.2]} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}
