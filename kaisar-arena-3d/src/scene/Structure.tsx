import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { useStore } from "../lib/store";
import logoUrl from "../assets/fc-kaysar-logo.jpg";
import { FIELD, ROOF_OPENING, SHELL, roofProfile } from "./layout";
import { MAT } from "./materials";
import { netTexture, pitchTexture, roofRibTexture, scoreboardTexture } from "./textures";

const dummy = new THREE.Object3D();
const UPV = new THREE.Vector3(0, 1, 0);

/** Точка на крыше: луч из центра под углом th, t=0 — край проёма, t=1 — край овала. */
export function roofPoint(th: number, t: number, out = new THREE.Vector3()) {
  const c = Math.cos(th), s = Math.sin(th);
  const kin = Math.min(ROOF_OPENING.x / Math.max(Math.abs(c), 1e-6), ROOF_OPENING.z / Math.max(Math.abs(s), 1e-6));
  const kout = 1 / Math.sqrt((c / SHELL.a) ** 2 + (s / SHELL.b) ** 2);
  const k = kin + (kout - kin) * t;
  return out.set(c * k, roofProfile(t), s * k);
}

/** Набор экземпляров «балка между двумя точками». */
function useBeams(ref: React.RefObject<THREE.InstancedMesh | null>, beams: [THREE.Vector3, THREE.Vector3][], w: number, h: number) {
  useLayoutEffect(() => {
    const m = ref.current!;
    const dir = new THREE.Vector3();
    beams.forEach(([a, b], i) => {
      dir.subVectors(b, a);
      const len = dir.length();
      dummy.position.addVectors(a, b).multiplyScalar(0.5);
      dummy.quaternion.setFromUnitVectors(UPV, dir.normalize());
      dummy.scale.set(w, len, h);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [beams, ref, w, h]);
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

function Beams({ beams, w, h, material, cast = true }: { beams: [THREE.Vector3, THREE.Vector3][]; w: number; h: number; material: THREE.Material; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useBeams(ref, beams, w, h);
  return <instancedMesh ref={ref} args={[unitBox, material, beams.length]} castShadow={cast} receiveShadow />;
}

const ellipsePt = (phi: number, a: number, b: number, y: number) => new THREE.Vector3(a * Math.cos(phi), y, b * Math.sin(phi));

function ellipseTube(a: number, b: number, y: number, r: number) {
  const pts = Array.from({ length: 160 }, (_, i) => ellipsePt((i / 160) * Math.PI * 2, a, b, y));
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 320, r, 8, true);
}

/** Поле, газон вокруг, ворота с сетками, угловые флажки, скамейки запасных. */
export function Pitch() {
  const tex = useMemo(() => pitchTexture(), []);
  const net = useMemo(() => netTexture(), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} receiveShadow material={MAT.surround}>
        <planeGeometry args={[124, 85]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]} receiveShadow>
        <planeGeometry args={[FIELD.length, FIELD.width]} />
        <meshStandardMaterial map={tex} roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <Goal key={s} side={s} net={net} />
      ))}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} position={[(sx * FIELD.length) / 2, 0, (sz * FIELD.width) / 2]}>
            <mesh position={[0, 0.75, 0]} material={MAT.white}>
              <cylinderGeometry args={[0.03, 0.03, 1.5, 6]} />
            </mesh>
            <mesh position={[0.18 * -sx, 1.35, 0]}>
              <planeGeometry args={[0.36, 0.26]} />
              <meshStandardMaterial color="#f2c21b" side={THREE.DoubleSide} />
            </mesh>
          </group>
        )),
      )}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 9, 0, -38.2]}>
          <mesh position={[0, 1.1, 0]}>
            <boxGeometry args={[12, 2.2, 1.8]} />
            <meshPhysicalMaterial color="#cfe3ef" transmission={0} transparent opacity={0.35} roughness={0.1} />
          </mesh>
          <mesh position={[0, 0.45, -0.4]} material={s < 0 ? MAT.darkWall : MAT.darkWall}>
            <boxGeometry args={[11.6, 0.9, 0.8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Goal({ side, net }: { side: number; net: THREE.Texture }) {
  const x = (side * FIELD.length) / 2;
  const w = 7.32, h = 2.44, d = 2;
  const netMat = useMemo(() => {
    const t = net.clone();
    t.repeat.set(6, 2);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, transparent: false, side: THREE.DoubleSide, color: "#ffffff" });
  }, [net]);
  return (
    <group position={[x, 0, 0]} rotation={[0, side > 0 ? 0 : Math.PI, 0]}>
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[0, h / 2, z]} material={MAT.white} castShadow>
          <cylinderGeometry args={[0.06, 0.06, h, 12]} />
        </mesh>
      ))}
      <mesh position={[0, h, 0]} rotation={[Math.PI / 2, 0, 0]} material={MAT.white} castShadow>
        <cylinderGeometry args={[0.06, 0.06, w + 0.12, 12]} />
      </mesh>
      <mesh position={[d, h * 0.45, 0]} rotation={[0, Math.PI / 2, 0]} material={netMat}>
        <planeGeometry args={[w, h * 0.9]} />
      </mesh>
      <mesh position={[d / 2, h - 0.08, 0]} rotation={[Math.PI / 2 - 0.12, 0, Math.PI / 2]} material={netMat}>
        <planeGeometry args={[w, d]} />
      </mesh>
      {[-w / 2, w / 2].map((z) => (
        <mesh key={z} position={[d / 2, h / 2, z]} material={netMat}>
          <planeGeometry args={[d, h]} />
        </mesh>
      ))}
    </group>
  );
}

/** Золотистая крыша с прямоугольным проёмом, фермы, прожекторы, табло. */
export function Roof() {
  const visible = useStore((s) => s.roofVisible);
  const group = useRef<THREE.Group>(null);
  const [shown, setShown] = useState(true);

  const { top, under } = useMemo(() => {
    const N = 288, M = 14;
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
    // нормали должны смотреть вверх
    if (g.attributes.normal.getY(0) < 0) {
      g.setIndex(idx.map((_, k) => idx[k - (k % 3) + [0, 2, 1][k % 3]]));
      g.computeVertexNormals();
    }
    const u = g.clone();
    u.translate(0, -0.35, 0);
    return { top: g, under: u };
  }, []);

  const ribs = useMemo(() => roofRibTexture(), []);
  const goldRoof = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c9a650", metalness: 0.5, roughness: 0.42, map: ribs, transparent: true }), [ribs]);
  const underMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c3c8cc", roughness: 0.7, side: THREE.BackSide, transparent: true }), []);

  // Фермы под крышей
  const trusses = useMemo(() => {
    const beams: [THREE.Vector3, THREE.Vector3][] = [];
    const K = 72;
    for (let k = 0; k < K; k++) {
      const th = (k / K) * Math.PI * 2;
      const steps = 6;
      let prevTop: THREE.Vector3 | null = null, prevBot: THREE.Vector3 | null = null;
      for (let j = 0; j <= steps; j++) {
        const t = (j / steps) * 0.8;
        const tp = roofPoint(th, t).add(new THREE.Vector3(0, -0.5, 0));
        const bt = tp.clone().add(new THREE.Vector3(0, -(0.6 + 2.2 * (1 - t / 0.8)), 0));
        beams.push([tp.clone(), bt.clone()]);
        if (prevTop && prevBot) {
          beams.push([prevTop, tp.clone()], [prevBot, bt.clone()], [prevBot, tp.clone()]);
        }
        prevTop = tp;
        prevBot = bt;
      }
    }
    // балка по краю проёма
    const X = ROOF_OPENING.x, Z = ROOF_OPENING.z, y = roofProfile(0) - 0.6;
    const c = [new THREE.Vector3(-X, y, -Z), new THREE.Vector3(X, y, -Z), new THREE.Vector3(X, y, Z), new THREE.Vector3(-X, y, Z)];
    for (let i = 0; i < 4; i++) beams.push([c[i], c[(i + 1) % 4]]);
    return beams;
  }, []);

  // Прожекторы на стойках по краю проёма
  const lamps = useMemo(() => {
    const out: { p: THREE.Vector3; look: THREE.Vector3 }[] = [];
    const X = ROOF_OPENING.x + 1, Z = ROOF_OPENING.z + 1, y = roofProfile(0.02) + 2.8;
    for (let x = -X + 6; x <= X - 6; x += 6.6) for (const z of [-Z, Z]) out.push({ p: new THREE.Vector3(x, y, z), look: new THREE.Vector3(x * 0.6, 0, -z * 0.2) });
    for (let z = -Z + 6; z <= Z - 6; z += 6.6) for (const x of [-X, X]) out.push({ p: new THREE.Vector3(x, y, z), look: new THREE.Vector3(-x * 0.2, 0, z * 0.6) });
    return out;
  }, []);
  const poles = useMemo(() => lamps.map(({ p }) => [p.clone().setY(p.y - 3.2), p.clone().setY(p.y - 0.3)] as [THREE.Vector3, THREE.Vector3]), [lamps]);
  const heads = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = heads.current!;
    lamps.forEach(({ p, look }, i) => {
      dummy.position.copy(p);
      dummy.scale.set(1.1, 0.75, 0.5);
      dummy.lookAt(look);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [lamps]);

  // Табло (логотип клуба без изменений)
  const [board, setBoard] = useState(() => scoreboardTexture(null));
  useEffect(() => {
    const img = new Image();
    img.onload = () => setBoard(scoreboardTexture(img));
    img.src = logoUrl;
  }, []);

  // Плавно поднять и растворить крышу
  useEffect(() => {
    const g = group.current;
    if (!g) return;
    const mats = [goldRoof, underMat];
    if (visible) setShown(true);
    const tl = gsap.timeline({ onComplete: () => !visible && setShown(false) });
    tl.to(g.position, { y: visible ? 0 : 26, duration: 1.1, ease: "power3.inOut" }, 0);
    mats.forEach((m) => tl.to(m, { opacity: visible ? 1 : 0, duration: 1.1, ease: "power2.inOut" }, 0));
    return () => {
      tl.kill();
    };
  }, [visible, goldRoof, underMat]);

  return (
    <group ref={group} visible={shown}>
      <mesh geometry={top} material={goldRoof} castShadow receiveShadow name="roof" />
      <mesh geometry={under} material={underMat} />
      <Beams beams={trusses} w={0.22} h={0.22} material={MAT.steel} cast={false} />
      <Beams beams={poles} w={0.16} h={0.16} material={MAT.steel} cast={false} />
      <instancedMesh ref={heads} args={[unitBox, MAT.lampHead, lamps.length]} />
      <group position={[67.5, 15.8, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh position={[0, 0, -0.35]} material={MAT.darkWall}>
          <boxGeometry args={[12.6, 5.9, 0.6]} />
        </mesh>
        <mesh>
          <planeGeometry args={[12, 5.4]} />
          <meshBasicMaterial map={board} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Овальный фасад: тёмное остекление и золотые треугольные конструкции. */
export function Facade() {
  const glassGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, SHELL.height - 0.6, 192, 1, true);
    g.scale(SHELL.a - 1.2, 1, SHELL.b - 1.2);
    g.translate(0, (SHELL.height - 0.6) / 2 + 0.3, 0);
    g.computeVertexNormals();
    return g;
  }, []);
  const lattice = useMemo(() => {
    const N = 84, a = SHELL.a + 0.2, b = SHELL.b + 0.2;
    const ys = [0.3, SHELL.height / 2, SHELL.height];
    const beams: [THREE.Vector3, THREE.Vector3][] = [];
    for (let i = 0; i < N; i++) {
      const p0 = (i / N) * Math.PI * 2, p1 = ((i + 1) / N) * Math.PI * 2;
      for (let k = 0; k < 2; k++) {
        beams.push([ellipsePt(p0, a, b, ys[k]), ellipsePt(p1, a, b, ys[k + 1])]);
        beams.push([ellipsePt(p1, a, b, ys[k]), ellipsePt(p0, a, b, ys[k + 1])]);
      }
    }
    return beams;
  }, []);
  const rings = useMemo(
    () => [ellipseTube(SHELL.a + 0.2, SHELL.b + 0.2, 0.35, 0.35), ellipseTube(SHELL.a + 0.2, SHELL.b + 0.2, SHELL.height / 2, 0.3), ellipseTube(SHELL.a + 0.6, SHELL.b + 0.6, SHELL.height + 0.35, 0.85)],
    [],
  );
  return (
    <group>
      <mesh geometry={glassGeo} material={MAT.glass} />
      <Beams beams={lattice} w={0.75} h={0.9} material={MAT.gold} />
      {rings.map((g, i) => (
        <mesh key={i} geometry={g} material={MAT.gold} castShadow />
      ))}
    </group>
  );
}

/** Угловые объёмы между трибунами и пол внутри овала. */
export function Bowl() {
  const floor = useMemo(() => {
    const sh = new THREE.Shape();
    sh.absellipse(0, 0, SHELL.a - 1.2, SHELL.b - 1.2, 0, Math.PI * 2, false, 0);
    return new THREE.ShapeGeometry(sh, 96);
  }, []);
  return (
    <group>
      <mesh geometry={floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} material={MAT.concrete} receiveShadow />
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`}>
            <mesh position={[sx * 64.5, 8, sz * 45.5]} material={MAT.concrete} castShadow receiveShadow>
              <boxGeometry args={[11, 16, 18]} />
            </mesh>
            <mesh position={[sx * 64.5, 11, sz * 45.5 - sz * 9.05]} material={MAT.glass}>
              <boxGeometry args={[10, 3, 0.1]} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}
