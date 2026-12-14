import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { actions, store, useStore } from "../lib/store";
import logoUrl from "../assets/fc-kaysar-logo.jpg";
import { roofYAt, type SectorLayout, type StadiumLayout } from "./layout";
import { MAT } from "./materials";
import { Beams, boxUV, unitCyl, type Beam } from "./geo";
import { imageTexture, pressTexture, sectorSignTexture } from "./textures";
import { seatStatus, useTickets } from "../tickets/store";
import { STATUS_COLOR } from "../tickets/colors";

const UP = new THREE.Vector3(0, 1, 0);
const RED = new THREE.Color("#d71920");

/**
 * Пластиковое кресло стадиона (сиденье сложено, как на фото): изогнутая спинка-«ковш»,
 * откидное сиденье с фаской и крепление к ступени. Смотрит в +Z (к полю).
 */
function seatHi() {
  const R = 0.62, r = 0.585, a = 0.37;
  const back = new THREE.Shape();
  back.absarc(0, -0.48, R, Math.PI / 2 - a, Math.PI / 2 + a, false);
  back.absarc(0, -0.48, r, Math.PI / 2 + a, Math.PI / 2 - a, true);
  back.closePath();
  const bg = new THREE.ExtrudeGeometry(back, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 7 });
  bg.rotateX(-Math.PI / 2);
  bg.rotateX(-0.1);
  bg.translate(0, 0.42, -0.03);

  const pan = new THREE.Shape();
  const w = 0.42, h = 0.4, k = 0.06;
  pan.moveTo(-w / 2 + k, 0);
  pan.lineTo(w / 2 - k, 0);
  pan.quadraticCurveTo(w / 2, 0, w / 2, k);
  pan.lineTo(w / 2, h - k);
  pan.quadraticCurveTo(w / 2, h, w / 2 - k, h);
  pan.lineTo(-w / 2 + k, h);
  pan.quadraticCurveTo(-w / 2, h, -w / 2, h - k);
  pan.lineTo(-w / 2, k);
  pan.quadraticCurveTo(-w / 2, 0, -w / 2 + k, 0);
  const pg = new THREE.ExtrudeGeometry(pan, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1, curveSegments: 3 });
  pg.rotateX(0.2);
  pg.translate(0, 0.38, 0.03);

  const rail = new THREE.BoxGeometry(0.44, 0.05, 0.07);
  rail.translate(0, 0.39, -0.02);
  const foot = new THREE.BoxGeometry(0.05, 0.38, 0.05);
  foot.translate(0, 0.19, -0.05);
  const strip = (g: THREE.BufferGeometry) => {
    const o = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(o.attributes)) if (!["position", "normal", "uv"].includes(k)) o.deleteAttribute(k);
    return o;
  };
  return mergeGeometries([bg, pg, rail, foot].map(strip))!;
}

/** Упрощённое кресло для дальнего плана (LOD). */
function seatLo() {
  const back = new THREE.BoxGeometry(0.46, 0.5, 0.06);
  back.translate(0, 0.67, -0.12);
  back.rotateX(-0.1);
  const pan = new THREE.BoxGeometry(0.42, 0.4, 0.05);
  pan.translate(0, 0.58, 0.02);
  return mergeGeometries([back, pan])!;
}

const SEAT_HI = seatHi();
const SEAT_LO = seatLo();
/** До какого расстояния (м) показывать детальные кресла — зависит от качества графики */
const LOD_DIST = { high: 95, medium: 65, low: 0 } as const;

/** Ступенчатый профиль трибуны, вытянутый вдоль сектора. */
function tierGeometry(s: SectorLayout) {
  const { rows } = s.config;
  const { rowDepth, rowRise, firstRowHeight } = s.geom;
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(0, firstRowHeight);
  for (let r = 0; r < rows; r++) {
    const y = firstRowHeight + r * rowRise;
    sh.lineTo((r + 1) * rowDepth, y);
    if (r < rows - 1) sh.lineTo((r + 1) * rowDepth, y + rowRise);
  }
  sh.lineTo(rows * rowDepth, 0);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: s.width, bevelEnabled: false });
  // UV в метрах для бетонной текстуры
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 4, uv.getY(i) / 4);
  const m = new THREE.Matrix4().makeBasis(s.d, UP, s.t).setPosition(s.origin);
  g.applyMatrix4(m);
  return g;
}

const dummy = new THREE.Object3D();
type SeatMeshes = Map<string, { mesh: THREE.InstancedMesh; center: THREE.Vector3 }>;

function SectorBlock({ s, registry, logo }: { s: SectorLayout; registry: SeatMeshes; logo: THREE.Texture | null }) {
  const id = s.config.id;
  const hovered = useStore((st) => st.hoveredSector === id);
  const selected = useStore((st) => st.sectorId === id);
  const interactiveSeats = useStore((st) => st.sectorId === id && st.mode === "sector");
  const tier = useMemo(() => tierGeometry(s), [s]);
  const tierMat = useMemo(() => MAT.concrete.clone(), []);
  const seatMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.0, envMapIntensity: 1.4 }), []);
  const inst = useRef<THREE.InstancedMesh>(null);
  const matchId = useStore((st) => st.matchId);
  const rev = useTickets((t) => t.rev);

  useLayoutEffect(() => {
    const m = inst.current!;
    const c = new THREE.Color();
    s.seats.forEach((seat, i) => {
      dummy.position.set(...seat.position);
      dummy.rotation.set(0, seat.rotationY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, c.set(seat.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    registry.set(id, { mesh: m, center: s.center });
    return () => void registry.delete(id);
  }, [s, id, registry]);

  // Режим продажи: свободные кресла сохраняют настоящий цвет, остальные окрашены по статусу.
  useLayoutEffect(() => {
    const m = inst.current!;
    const c = new THREE.Color();
    s.seats.forEach((seat, i) => {
      const st = matchId ? seatStatus(matchId, seat) : "free";
      m.setColorAt(i, st === "free" ? c.set(seat.color) : c.set(STATUS_COLOR[st]));
    });
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [s, matchId, rev]);

  useEffect(() => {
    const k = selected ? 0.35 : hovered ? 0.25 : 0;
    tierMat.emissive.copy(RED);
    tierMat.emissiveIntensity = k;
    seatMat.emissive.copy(RED);
    seatMat.emissiveIntensity = hovered && !selected ? 0.3 : selected ? 0.08 : 0;
  }, [hovered, selected, tierMat, seatMat]);

  const busy = () => store.get().flying || store.get().mode === "seat";
  const over = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (busy()) return;
    store.set({ hoveredSector: id });
    document.body.style.cursor = "pointer";
  };
  const out = () => {
    if (store.get().hoveredSector === id) store.set({ hoveredSector: null });
    document.body.style.cursor = "";
  };
  /** ближайшее к точке место сектора (клик между креслами тоже выбирает место) */
  const nearest = (p: THREE.Vector3) => {
    let best = s.seats[0], bd = Infinity;
    for (const seat of s.seats) {
      const d = (seat.position[0] - p.x) ** 2 + (seat.position[1] + 0.5 - p.y) ** 2 + (seat.position[2] - p.z) ** 2;
      if (d < bd) (bd = d), (best = seat);
    }
    return bd < 2.5 ? best : null;
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (busy() || e.delta > 6) return;
    if (store.get().sectorId !== id) return actions.selectSector(id);
    const seat = store.get().mode === "sector" ? nearest(e.point) : null;
    if (seat) actions.selectSeat(seat.id, id);
  };
  const tierMove = (e: ThreeEvent<PointerEvent>) => {
    if (!interactiveSeats) return;
    e.stopPropagation();
    const seat = nearest(e.point);
    if (store.get().hoveredSeat !== (seat?.id ?? null)) store.set({ hoveredSeat: seat?.id ?? null, hoveredSector: null });
  };
  const seatMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const seat = e.instanceId != null ? s.seats[e.instanceId] : null;
    if (seat && store.get().hoveredSeat !== seat.id) store.set({ hoveredSeat: seat.id });
    document.body.style.cursor = "pointer";
  };
  const seatOut = () => {
    store.set({ hoveredSeat: null });
    document.body.style.cursor = "";
  };
  const seatClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (store.get().flying || e.delta > 6 || e.instanceId == null) return;
    actions.selectSeat(s.seats[e.instanceId].id, id);
  };

  return (
    <group>
      <mesh geometry={tier} material={tierMat} castShadow receiveShadow onPointerOver={interactiveSeats ? undefined : over} onPointerMove={interactiveSeats ? tierMove : undefined} onPointerOut={interactiveSeats ? seatOut : out} onClick={click} name={`tier-${id}`} />
      <instancedMesh
        ref={inst}
        args={[SEAT_LO, seatMat, s.seats.length]}
        castShadow
        receiveShadow
        onPointerOver={interactiveSeats ? undefined : over}
        onPointerOut={interactiveSeats ? seatOut : out}
        onPointerMove={interactiveSeats ? seatMove : undefined}
        onClick={interactiveSeats ? seatClick : click}
      />
      <SectorDecor s={s} logo={logo} />
    </group>
  );
}

const pressTex = pressTexture();

/** Передний борт со стеклянным ограждением, задняя стена из кассет, логотип клуба, табличка, столы прессы. */
function SectorDecor({ s, logo }: { s: SectorLayout; logo: THREE.Texture | null }) {
  const items = useMemo(() => {
    const rot = Math.atan2(-s.d.x, -s.d.z); // лицом к полю
    const mid = s.origin.clone().addScaledVector(s.t, s.width / 2);
    const back = mid.clone().addScaledVector(s.d, s.depth + 0.25);
    const wallTop = roofYAt(back.x, back.z) - 0.35;
    const wallGeo = boxUV(s.width, wallTop, 0.5, 9.6);
    const fh = s.geom.firstRowHeight;
    const frontGeo = boxUV(s.width, fh + 0.3, 0.3, 4);
    const sign = mid.clone().addScaledVector(s.d, s.depth - 0.03);
    sign.y = Math.min(s.topY + 2.4, wallTop - 1.8);
    const logoPos = mid.clone().addScaledVector(s.d, s.depth - 0.02);
    logoPos.y = Math.min(s.topY + 5.6, wallTop - 1.2);
    const signTex = sectorSignTexture(s.config.id);
    const press = (s.config.pressRows ?? []).map((r) => {
      const p = mid.clone().addScaledVector(s.d, (r - 1) * s.geom.rowDepth + 0.12);
      p.y = fh + (r - 1) * s.geom.rowRise;
      return p;
    });
    return { rot, mid, back, wallTop, wallGeo, frontGeo, sign, signTex, logoPos, press };
  }, [s]);
  const deskW = s.config.seatsPerRow * s.geom.seatWidth;
  const pt = useMemo(() => {
    const t = pressTex.clone();
    t.repeat.set(deskW / 2.4, 1);
    t.needsUpdate = true;
    return t;
  }, [deskW]);
  const fh = s.geom.firstRowHeight;
  return (
    <group>
      <mesh geometry={items.frontGeo} position={[items.mid.x - s.d.x * 0.15, (fh + 0.3) / 2, items.mid.z - s.d.z * 0.15]} rotation={[0, items.rot, 0]} material={MAT.concrete} castShadow receiveShadow />
      {/* стеклянное ограждение первого ряда */}
      <mesh position={[items.mid.x - s.d.x * 0.15, fh + 0.3 + 0.45, items.mid.z - s.d.z * 0.15]} rotation={[0, items.rot, 0]} material={MAT.railGlass}>
        <boxGeometry args={[s.width - 0.1, 0.9, 0.03]} />
      </mesh>
      <mesh position={[items.mid.x - s.d.x * 0.15, fh + 1.22, items.mid.z - s.d.z * 0.15]} rotation={[0, items.rot, Math.PI / 2]} material={MAT.steel}>
        <cylinderGeometry args={[0.035, 0.035, s.width - 0.1, 8]} />
      </mesh>
      <mesh geometry={items.wallGeo} position={[items.back.x, items.wallTop / 2, items.back.z]} rotation={[0, items.rot, 0]} material={MAT.cladding} castShadow receiveShadow />
      <mesh position={[items.sign.x, items.sign.y, items.sign.z]} rotation={[0, items.rot, 0]}>
        <planeGeometry args={[1.5, 1.9]} />
        <meshStandardMaterial map={items.signTex} roughness={0.45} />
      </mesh>
      {logo && (
        <mesh position={[items.logoPos.x, items.logoPos.y, items.logoPos.z]} rotation={[0, items.rot, 0]}>
          <planeGeometry args={[1.5, 1.5]} />
          <meshStandardMaterial map={logo} roughness={0.5} />
        </mesh>
      )}
      {items.press.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} rotation={[0, items.rot, 0]}>
          <mesh position={[0, 0.38, 0]} material={MAT.white} castShadow>
            <boxGeometry args={[deskW, 0.76, 0.06]} />
          </mesh>
          <mesh position={[0, 0.4, 0.035]}>
            <planeGeometry args={[deskW, 0.6]} />
            <meshStandardMaterial map={pt} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.78, -0.18]} material={MAT.white} castShadow>
            <boxGeometry args={[deskW, 0.04, 0.4]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Лестницы в проходах между секторами и поручни (инстансинг на весь стадион). */
function AislesAndRails({ layout }: { layout: StadiumLayout }) {
  const { steps, rails, posts } = useMemo(() => {
    const steps: THREE.Matrix4[] = [];
    const rails: Beam[] = [];
    const posts: Beam[] = [];
    const dummy = new THREE.Object3D();
    const byStand = new Map<string, SectorLayout[]>();
    layout.sectors.forEach((s) => byStand.set(s.config.stand, [...(byStand.get(s.config.stand) ?? []), s]));
    for (const list of byStand.values()) {
      const s0 = list[0];
      const g = s0.geom;
      // границы секторов вдоль трибуны: центры проходов
      const bounds: { u: number; w: number; rows: number }[] = [];
      const W = s0.width, n = list.length, A = g.aisleWidth;
      for (let k = 0; k <= n; k++) {
        const rows = Math.max(list[k - 1]?.config.rows ?? 0, list[k]?.config.rows ?? 0);
        if (k === 0) bounds.push({ u: A / 4, w: A / 2, rows });
        else if (k === n) bounds.push({ u: n * W - A / 4, w: A / 2, rows });
        else bounds.push({ u: k * W, w: A, rows });
      }
      const rot = Math.atan2(-s0.d.x, -s0.d.z);
      for (const b of bounds) {
        for (let r = 0; r < b.rows; r++) {
          const v = r * g.rowDepth + g.rowDepth * 0.75;
          const y = g.firstRowHeight + r * g.rowRise + g.rowRise / 4;
          const p = s0.origin.clone().addScaledVector(s0.t, b.u).addScaledVector(s0.d, v);
          p.y = y;
          dummy.position.copy(p);
          dummy.rotation.set(0, rot, 0);
          dummy.scale.set(b.w - 0.04, g.rowRise / 2, g.rowDepth / 2);
          dummy.updateMatrix();
          steps.push(dummy.matrix.clone());
        }
        if (b.w < g.aisleWidth) continue; // крайние полупроходы — без поручня
        const at = (r: number, h: number) => {
          const p = s0.origin.clone().addScaledVector(s0.t, b.u).addScaledVector(s0.d, r * g.rowDepth + g.rowDepth * 0.5);
          p.y = g.firstRowHeight + r * g.rowRise + h;
          return p;
        };
        rails.push([at(0, 0.95), at(b.rows - 1, 0.95)]);
        for (let r = 0; r < b.rows; r += 4) posts.push([at(r, 0), at(r, 0.95)]);
      }
    }
    return { steps, rails, posts };
  }, [layout]);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    steps.forEach((x, i) => m.setMatrixAt(i, x));
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [steps]);
  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, MAT.concrete, steps.length]} castShadow receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <Beams beams={rails} w={0.06} h={0.06} geometry={unitCyl} material={MAT.steel} cast={false} />
      <Beams beams={posts} w={0.05} h={0.05} geometry={unitCyl} material={MAT.steel} cast={false} />
    </group>
  );
}

/** Отметка выбранного места. */
function SeatMarker({ layout }: { layout: StadiumLayout }) {
  const seatId = useStore((s) => s.seatId);
  const mode = useStore((s) => s.mode);
  const ref = useRef<THREE.Group>(null);
  const seat = seatId ? layout.seatById.get(seatId) : null;
  useFrame((st) => {
    if (ref.current && seat) ref.current.position.y = seat.position[1] + 1.35 + Math.sin(st.clock.elapsedTime * 3) * 0.08;
  });
  if (!seat || mode === "seat") return null;
  return (
    <group>
      <mesh position={[seat.position[0], seat.position[1] + 0.02, seat.position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.32, 0.46, 32]} />
        <meshBasicMaterial color="#ff2a33" toneMapped={false} />
      </mesh>
      <group ref={ref} position={[seat.position[0], seat.position[1] + 1.35, seat.position[2]]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.22, 0.55, 20]} />
          <meshBasicMaterial color="#ff2a33" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <sphereGeometry args={[0.24, 20, 16]} />
          <meshBasicMaterial color="#ff2a33" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Застеклённые ложи прессы и комментаторов за трибуной B (как на фото «SEKTOR B4»). */
function PressBoxes({ layout }: { layout: StadiumLayout }) {
  const b = layout.sectors.filter((s) => s.config.stand === "B");
  if (!b.length) return null;
  const top = Math.max(...b.map((s) => s.topY));
  const z = b[0].origin.z - b[0].depth + 0.04;
  const w = 60;
  return (
    <group>
      <mesh position={[0, top + 3.4, z]} material={MAT.glassPlain}>
        <planeGeometry args={[w, 2.8]} />
      </mesh>
      <mesh position={[0, top + 1.85, z + 0.3]} material={MAT.concrete} castShadow>
        <boxGeometry args={[w, 0.3, 0.7]} />
      </mesh>
      {Array.from({ length: 21 }, (_, i) => (
        <mesh key={i} position={[-w / 2 + (i * w) / 20, top + 3.4, z + 0.06]} material={MAT.darkSteel}>
          <boxGeometry args={[0.12, 2.9, 0.12]} />
        </mesh>
      ))}
    </group>
  );
}

export function Stands({ layout }: { layout: StadiumLayout }) {
  const registry = useMemo<SeatMeshes>(() => new Map(), []);
  const quality = useStore((s) => s.quality);
  const [logo, setLogo] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => setLogo(imageTexture(img));
    img.src = logoUrl;
  }, []);
  // LOD кресел: детальная модель только рядом с камерой
  const frame = useRef(0);
  useFrame(({ camera }) => {
    if (frame.current++ % 6) return;
    const lim = LOD_DIST[quality];
    registry.forEach(({ mesh, center }) => {
      const want = camera.position.distanceTo(center) < lim ? SEAT_HI : SEAT_LO;
      if (mesh.geometry !== want) mesh.geometry = want;
    });
  });
  return (
    <group>
      {layout.sectors.map((s) => (
        <SectorBlock key={s.config.id} s={s} registry={registry} logo={logo} />
      ))}
      <AislesAndRails layout={layout} />
      <SeatMarker layout={layout} />
      <PressBoxes layout={layout} />
    </group>
  );
}
