import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { ThreeEvent } from "@react-three/fiber";
import { actions, store, useStore } from "../lib/store";
import { roofYAt, type SectorLayout, type StadiumLayout } from "./layout";
import { MAT } from "./materials";
import { panelTexture, pressTexture, sectorSignTexture } from "./textures";

const UP = new THREE.Vector3(0, 1, 0);
const RED = new THREE.Color("#d71920");

/** Складное кресло (сиденье поднято, как на фото), смотрит в +Z. */
function seatGeometry() {
  const back = new THREE.BoxGeometry(0.44, 0.46, 0.05);
  back.translate(0, 0.62, -0.14);
  back.rotateX(-0.12);
  const pan = new THREE.BoxGeometry(0.42, 0.36, 0.05);
  pan.translate(0, 0.55, -0.04);
  const leg = new THREE.BoxGeometry(0.06, 0.34, 0.06);
  leg.translate(0, 0.17, -0.12);
  const g = mergeGeometries([back, pan, leg])!;
  g.computeVertexNormals();
  return g;
}

/** Ступенчатый профиль трибуны, вытянутый вдоль сектора. */
function tierGeometry(s: SectorLayout) {
  const { rows, } = s.config;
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
  const m = new THREE.Matrix4().makeBasis(s.d, UP, s.t).setPosition(s.origin);
  g.applyMatrix4(m);
  return g;
}

const seatGeo = seatGeometry();
const dummy = new THREE.Object3D();

function SectorBlock({ s }: { s: SectorLayout }) {
  const id = s.config.id;
  const hovered = useStore((st) => st.hoveredSector === id);
  const selected = useStore((st) => st.sectorId === id);
  const interactiveSeats = useStore((st) => st.sectorId === id && st.mode === "sector");
  const tier = useMemo(() => tierGeometry(s), [s]);
  const tierMat = useMemo(() => MAT.concrete.clone(), []);
  const seatMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 }), []);
  const inst = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = inst.current!;
    const c = new THREE.Color();
    s.seats.forEach((seat, i) => {
      dummy.position.set(...seat.position);
      dummy.rotation.set(0, seat.rotationY, 0);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, c.set(seat.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [s]);

  useEffect(() => {
    const k = selected ? 0.5 : hovered ? 0.32 : 0;
    tierMat.emissive.copy(RED);
    tierMat.emissiveIntensity = k;
    seatMat.emissive.copy(RED);
    seatMat.emissiveIntensity = hovered && !selected ? 0.25 : 0;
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
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (busy() || e.delta > 6) return;
    if (store.get().sectorId !== id) actions.selectSector(id);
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
      <mesh geometry={tier} material={tierMat} castShadow receiveShadow onPointerOver={over} onPointerOut={out} onClick={click} name={`tier-${id}`} />
      <instancedMesh
        ref={inst}
        args={[seatGeo, seatMat, s.seats.length]}
        receiveShadow
        onPointerMove={interactiveSeats ? seatMove : undefined}
        onPointerOut={interactiveSeats ? seatOut : undefined}
        onClick={interactiveSeats ? seatClick : undefined}
      />
      <SectorDecor s={s} />
    </group>
  );
}

const panelTex = panelTexture();
panelTex.repeat.set(6, 3);
const panelMat = new THREE.MeshStandardMaterial({ map: panelTex, color: "#8d939a", roughness: 0.85 });
const pressTex = pressTexture();
pressTex.wrapS = THREE.RepeatWrapping;

/** Передний борт, задняя стена до крыши, табличка сектора, столы прессы. */
function SectorDecor({ s }: { s: SectorLayout }) {
  const items = useMemo(() => {
    const rot = Math.atan2(-s.d.x, -s.d.z); // лицом к полю
    const mid = s.origin.clone().addScaledVector(s.t, s.width / 2);
    const back = mid.clone().addScaledVector(s.d, s.depth + 0.25);
    const wallTop = roofYAt(back.x, back.z) - 0.35;
    const sign = mid.clone().addScaledVector(s.d, s.depth - 0.03);
    sign.y = Math.min(s.topY + 2.6, wallTop - 1.6);
    const signTex = sectorSignTexture(s.config.id);
    const press = (s.config.pressRows ?? []).map((r) => {
      const p = mid.clone().addScaledVector(s.d, (r - 1) * s.geom.rowDepth + 0.12);
      p.y = s.geom.firstRowHeight + (r - 1) * s.geom.rowRise;
      return p;
    });
    return { rot, mid, back, wallTop, sign, signTex, press };
  }, [s]);
  const deskW = s.config.seatsPerRow * s.geom.seatWidth;
  const pt = useMemo(() => {
    const t = pressTex.clone();
    t.repeat.set(deskW / 2.4, 1);
    t.needsUpdate = true;
    return t;
  }, [deskW]);
  return (
    <group>
      <mesh position={[items.mid.x - s.d.x * 0.15, (s.geom.firstRowHeight + 0.3) / 2, items.mid.z - s.d.z * 0.15]} rotation={[0, items.rot, 0]} material={MAT.darkWall} castShadow>
        <boxGeometry args={[s.width, s.geom.firstRowHeight + 0.3, 0.3]} />
      </mesh>
      <mesh position={[items.back.x, items.wallTop / 2, items.back.z]} rotation={[0, items.rot, 0]} material={panelMat} castShadow receiveShadow>
        <boxGeometry args={[s.width, items.wallTop, 0.5]} />
      </mesh>
      <mesh position={[items.sign.x, items.sign.y, items.sign.z]} rotation={[0, items.rot, 0]}>
        <planeGeometry args={[1.5, 1.9]} />
        <meshStandardMaterial map={items.signTex} roughness={0.5} />
      </mesh>
      {items.press.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]} rotation={[0, items.rot, 0]}>
          <mesh position={[0, 0.38, 0]} material={MAT.white}>
            <boxGeometry args={[deskW, 0.76, 0.06]} />
          </mesh>
          <mesh position={[0, 0.4, 0.035]}>
            <planeGeometry args={[deskW, 0.6]} />
            <meshStandardMaterial map={pt} roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.78, -0.18]} material={MAT.white}>
            <boxGeometry args={[deskW, 0.04, 0.4]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Отметка выбранного места. */
function SeatMarker({ layout }: { layout: StadiumLayout }) {
  const seatId = useStore((s) => s.seatId);
  const mode = useStore((s) => s.mode);
  const ref = useRef<THREE.Group>(null);
  const seat = seatId ? layout.seatById.get(seatId) : null;
  useEffect(() => {
    if (!ref.current) return;
    let raf = 0;
    const t0 = performance.now();
    const loop = () => {
      const k = (performance.now() - t0) / 1000;
      if (ref.current) ref.current.position.y = (seat?.position[1] ?? 0) + 1.25 + Math.sin(k * 3) * 0.08;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [seat]);
  if (!seat || mode === "seat") return null;
  return (
    <group>
      <mesh position={[seat.position[0], seat.position[1] + 0.02, seat.position[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.32, 0.46, 32]} />
        <meshBasicMaterial color="#d71920" toneMapped={false} />
      </mesh>
      <group ref={ref} position={[seat.position[0], seat.position[1] + 1.25, seat.position[2]]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.22, 0.55, 20]} />
          <meshBasicMaterial color="#d71920" toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.38, 0]}>
          <sphereGeometry args={[0.24, 20, 16]} />
          <meshBasicMaterial color="#d71920" toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** Застеклённые ложи прессы и камеры за трибуной B (как на фото «SEKTOR B4»). */
function PressBoxes({ layout }: { layout: StadiumLayout }) {
  const b = layout.sectors.filter((s) => s.config.stand === "B");
  if (!b.length) return null;
  const top = Math.max(...b.map((s) => s.topY));
  const z = b[0].origin.z - b[0].depth + 0.04;
  const w = 64;
  return (
    <group>
      <mesh position={[0, top + 3.3, z]} material={MAT.glass}>
        <planeGeometry args={[w, 2.8]} />
      </mesh>
      {Array.from({ length: 17 }, (_, i) => (
        <mesh key={i} position={[-w / 2 + (i * w) / 16, top + 3.3, z + 0.06]} material={MAT.steel}>
          <boxGeometry args={[0.15, 2.9, 0.12]} />
        </mesh>
      ))}
    </group>
  );
}

export function Stands({ layout }: { layout: StadiumLayout }) {
  return (
    <group>
      {layout.sectors.map((s) => (
        <SectorBlock key={s.config.id} s={s} />
      ))}
      <SeatMarker layout={layout} />
      <PressBoxes layout={layout} />
    </group>
  );
}
