import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SHELL } from "./layout";
import { MAT } from "./materials";
import { buildingTextures } from "./textures";

// Окружение по фото: площадь с газонами и фонарями вокруг овала, парковки,
// кварталы 5-этажных кирпичных домов, несколько светлых высоток, река Сырдарья вдали.

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
const dummy = new THREE.Object3D();

function ellipseRing(a1: number, b1: number, a2: number, b2: number) {
  const sh = new THREE.Shape();
  sh.absellipse(0, 0, a2, b2, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, a1, b1, 0, Math.PI * 2, true, 0);
  sh.holes.push(hole);
  const g = new THREE.ShapeGeometry(sh, 128);
  g.rotateX(-Math.PI / 2);
  return g;
}

interface Placed { x: number; z: number; ry: number; sx?: number; sy?: number; sz?: number }

function Instanced({ geo, mat, items, cast = false }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Placed[]; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    items.forEach((it, i) => {
      dummy.position.set(it.x, 0, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={cast} receiveShadow />;
}

const PLAZA = { a: 150, b: 128 };

export const cityMaterials: THREE.MeshStandardMaterial[] = [];

const TYPES = [
  { w: 62, h: 15, d: 12, floors: 5, cols: 20, base: "#b8714f" },
  { w: 40, h: 15, d: 12, floors: 5, cols: 13, base: "#c58463" },
  { w: 26, h: 27, d: 18, floors: 9, cols: 8, base: "#e2e4e8" },
  { w: 30, h: 9, d: 14, floors: 3, cols: 9, base: "#c9a27e" },
];

export function City() {
  const data = useMemo(() => {
    const r = rng(20251214);
    const buildings: Placed[][] = TYPES.map(() => []);
    const inPlaza = (x: number, z: number, m = 0) => (x / (PLAZA.a + 40 + m)) ** 2 + (z / (PLAZA.b + 40 + m)) ** 2 < 1;
    for (let gx = -760; gx <= 760; gx += 95)
      for (let gz = -440; gz <= 760; gz += 80) {
        if (Math.abs(gz) < 22 || Math.abs(gx) < 22) continue; // проспекты
        const x = gx + (r() - 0.5) * 14, z = gz + (r() - 0.5) * 10;
        if (inPlaza(x, z, 30)) continue;
        if (Math.hypot(x, z) > 820) continue;
        const roll = r();
        const type = roll < 0.48 ? 0 : roll < 0.78 ? 1 : roll < 0.88 ? 2 : 3;
        const ry = r() < 0.75 ? 0 : Math.PI / 2;
        buildings[type].push({ x, z, ry });
        if (type !== 2 && r() < 0.6) buildings[type === 0 ? 1 : type].push({ x: x + (ry ? 30 : 0), z: z + (ry ? 0 : 30), ry: ry ? 0 : Math.PI / 2 });
      }
    // парковки с машинами (восток и запад от площади, как на фото)
    const cars: Placed[] = [];
    const carColors: string[] = [];
    const palette = ["#f2f2f2", "#c9ccd0", "#1d1f22", "#8a8f96", "#7d2a24", "#e9e6dc", "#2b3a55"];
    for (const side of [-1, 1])
      for (let row = 0; row < 7; row++)
        for (let k = 0; k < 26; k++) {
          if (r() < 0.22) continue;
          const x = side * (175 + row * 7.5), z = -70 + k * 5.4;
          cars.push({ x, z, ry: Math.PI / 2 + (r() - 0.5) * 0.06 });
          carColors.push(palette[Math.floor(r() * palette.length)]);
        }
    for (let k = 0; k < 120; k++) {
      // машины на дорогах
      const t = r() * Math.PI * 2;
      if (r() < 0.5) {
        cars.push({ x: (PLAZA.a + 8) * Math.cos(t), z: (PLAZA.b + 8) * Math.sin(t), ry: -t });
      } else {
        // проспекты начинаются от кольцевой дороги, а не идут сквозь стадион
        const sgn = r() < 0.5 ? -1 : 1;
        const lane = (r() < 0.5 ? -1 : 1) * 6;
        if (r() < 0.5) cars.push({ x: sgn * (PLAZA.a + 14 + r() * 560), z: lane, ry: Math.PI / 2 });
        else cars.push({ x: lane, z: sgn * (PLAZA.b + 14 + r() * 420), ry: 0 });
      }
      carColors.push(palette[Math.floor(r() * palette.length)]);
    }
    // газоны и фонари на площади
    const lawns: Placed[] = [];
    const lamps: Placed[] = [];
    const N = 40;
    for (let i = 0; i < N; i++) {
      const t = ((i + 0.5) / N) * Math.PI * 2;
      if (Math.abs(Math.sin(t * 2)) < 0.12) continue; // входы по осям
      const k = 1.17;
      lawns.push({ x: SHELL.a * k * Math.cos(t) * 1.04, z: SHELL.b * k * Math.sin(t) * 1.06, ry: -t + Math.PI / 2 });
    }
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * Math.PI * 2;
      lamps.push({ x: (SHELL.a + 10) * Math.cos(t), z: (SHELL.b + 10) * Math.sin(t), ry: 0 });
      lamps.push({ x: (PLAZA.a - 4) * Math.cos(t), z: (PLAZA.b - 4) * Math.sin(t), ry: 0 });
    }
    // деревья вдоль проспектов
    const trees: Placed[] = [];
    for (let s = -700; s <= 700; s += 14) {
      if (Math.abs(s) < PLAZA.a + 20) continue;
      trees.push({ x: s, z: 17, ry: 0, sx: 1, sy: 0.8 + r() * 0.5, sz: 1 }, { x: s, z: -17, ry: 0, sx: 1, sy: 0.8 + r() * 0.5, sz: 1 });
      trees.push({ x: 17, z: s * 0.7, ry: 0, sy: 0.8 + r() * 0.5 }, { x: -17, z: s * 0.7, ry: 0, sy: 0.8 + r() * 0.5 });
    }
    return { buildings, cars, carColors, lawns, lamps, trees };
  }, []);

  const typeMeshes = useMemo(
    () =>
      TYPES.map((t, i) => {
        const g = new THREE.BoxGeometry(t.w, t.h, t.d);
        g.translate(0, t.h / 2, 0);
        const { map, emissive } = buildingTextures(t.floors, t.cols, t.base, 7 + i * 13);
        const side = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0, roughness: 0.9 });
        const roof = new THREE.MeshStandardMaterial({ color: "#6d6660", roughness: 1 });
        cityMaterials.push(side);
        // порядок граней BoxGeometry: +x, -x, +y, -y, +z, -z
        return { g, mats: [side, side, roof, roof, side, side] };
      }),
    [],
  );

  const carGeo = useMemo(() => {
    const g = new THREE.BoxGeometry(1.8, 1.4, 4.4);
    g.translate(0, 0.7, 0);
    return g;
  }, []);
  const carMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.4 }), []);
  const carRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = carRef.current!;
    const c = new THREE.Color();
    data.cars.forEach((it, i) => {
      dummy.position.set(it.x, 0.05, it.z);
      dummy.rotation.set(0, it.ry, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, c.set(data.carColors[i]));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [data]);

  const geos = useMemo(() => {
    const lawn = new THREE.BoxGeometry(14, 0.12, 9);
    const lampPole = new THREE.CylinderGeometry(0.1, 0.14, 8, 6);
    lampPole.translate(0, 4, 0);
    const lampHead = new THREE.SphereGeometry(0.45, 10, 8);
    lampHead.translate(0, 8.1, 0);
    const tree = new THREE.IcosahedronGeometry(2.6, 0);
    tree.translate(0, 4.2, 0);
    const trunk = new THREE.CylinderGeometry(0.2, 0.25, 2.6, 5);
    trunk.translate(0, 1.3, 0);
    return { lawn, lampPole, lampHead, tree, trunk };
  }, []);
  const treeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5f7d3c", roughness: 1, flatShading: true }), []);
  const trunkMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5a4636", roughness: 1 }), []);

  const plaza = useMemo(() => ellipseRing(SHELL.a - 1, SHELL.b - 1, PLAZA.a, PLAZA.b), []);
  const ringRoad = useMemo(() => ellipseRing(PLAZA.a, PLAZA.b, PLAZA.a + 16, PLAZA.b + 16), []);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[5000, 5000]} />
        <meshStandardMaterial color="#a89a82" roughness={1} />
      </mesh>
      <mesh geometry={plaza} position={[0, 0.02, 0]} material={MAT.paving} receiveShadow />
      <mesh geometry={ringRoad} position={[0, 0.03, 0]} material={MAT.asphalt} receiveShadow />
      {/* проспекты */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} material={MAT.asphalt} receiveShadow>
        <planeGeometry args={[1800, 20]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, Math.PI / 2]} position={[0, 0.012, 0]} material={MAT.asphalt} receiveShadow>
        <planeGeometry args={[1500, 20]} />
      </mesh>
      {/* парковки */}
      {[-1, 1].map((s) => (
        <mesh key={s} rotation={[-Math.PI / 2, 0, 0]} position={[s * 197, 0.025, 0]} material={MAT.asphalt} receiveShadow>
          <planeGeometry args={[60, 150]} />
        </mesh>
      ))}
      {/* Сырдарья */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, -560]}>
        <planeGeometry args={[4000, 150]} />
        <meshStandardMaterial color="#4f7d95" roughness={0.15} metalness={0.3} />
      </mesh>
      {typeMeshes.map((t, i) => (
        <Instanced key={i} geo={t.g} mat={t.mats as unknown as THREE.Material} items={data.buildings[i]} cast />
      ))}
      <instancedMesh ref={carRef} args={[carGeo, carMat, data.cars.length]} />
      <Instanced geo={geos.lawn} mat={MAT.lawn} items={data.lawns} />
      <Instanced geo={geos.lampPole} mat={MAT.steel} items={data.lamps} />
      <Instanced geo={geos.lampHead} mat={MAT.lampHead} items={data.lamps} />
      <Instanced geo={geos.tree} mat={treeMat} items={data.trees} />
      <Instanced geo={geos.trunk} mat={trunkMat} items={data.trees} />
    </group>
  );
}
