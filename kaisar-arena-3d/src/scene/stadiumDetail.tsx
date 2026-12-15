/**
 * Детали стадиона: главные входы (ступени, перила, стеклянные двери, козырьки),
 * скамейки запасных с креслами, развевающиеся угловые флажки, часы на табло,
 * архитектурная подсветка золотого фасада и фактура шлифованного металла.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FIELD, SHELL } from "./layout";
import { MAT } from "./materials";
import { buildSeatLODs } from "./seatModel";

/* ---------- золотой металл: шлифовка и подсветка снизу ---------- */

/** Шлифованный металл: тонкие продольные риски (карта шероховатости + нормалей). */
function brushedMaps() {
  const W = 256, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgb(128,128,128)";
  g.fillRect(0, 0, W, H);
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const y = r() * H, v = Math.round(100 + r() * 60);
    g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.4})`;
    g.fillRect(r() * W - 40, y, 30 + r() * 220, 1);
  }
  const rough = new THREE.CanvasTexture(c);
  rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
  rough.colorSpace = THREE.NoColorSpace;
  rough.repeat.set(2, 2);
  return rough;
}

export const FACADE_LIGHT = { uniforms: { uUp: { value: 0 } } };

/** Подключается один раз: риски металла + тёплая подсветка фасада снизу вверх ночью. */
export function upgradeGoldMaterial() {
  const m = MAT.gold;
  if (m.userData.upgraded) return;
  m.userData.upgraded = true;
  const rough = brushedMaps();
  m.roughnessMap = rough;
  m.roughness = 0.42;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uUp = FACADE_LIGHT.uniforms.uUp;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        {
          vec4 wp4 = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wp4 = instanceMatrix * wp4;
          #endif
          vWP = (modelMatrix * wp4).xyz;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uUp;\nvarying vec3 vWP;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          // прожекторы у основания фасада: свет сильнее внизу, тает к верху, лёгкие «пятна» между светильниками
          float h = clamp(vWP.y / 16.0, 0.0, 1.2);
          float ang = atan(vWP.z / 80.0, vWP.x / 100.0);
          float spots = 0.65 + 0.35 * pow(abs(cos(ang * 54.0)), 3.0);
          float wash = exp(-h * 2.1) * spots;
          totalEmissiveRadiance += vec3(1.0, 0.72, 0.38) * uUp * wash * 0.9;
        }`,
      );
  };
  m.customProgramCacheKey = () => "kaisar-gold-v2";
  m.needsUpdate = true;
}

/* ---------- главные входы ---------- */

function entranceGeometries() {
  const W = 14;
  const steps: THREE.BufferGeometry[] = [];
  // площадка у дверей 0.6 м и 4 ступени вниз к площади
  steps.push(new THREE.BoxGeometry(W + 1.2, 0.6, 3.4).translate(0, 0.3, 1.2));
  for (let k = 0; k < 4; k++) steps.push(new THREE.BoxGeometry(W + 1.2, 0.15 * (4 - k), 0.38).translate(0, (0.15 * (4 - k)) / 2, 2.9 + 0.38 * (k + 0.5)));
  // перила: стойки и поручни по краям и в середине лестницы
  const rails: THREE.BufferGeometry[] = [];
  for (const x of [-W / 2 - 0.3, -W / 6, W / 6, W / 2 + 0.3]) {
    const x0 = 2.9, x1 = 2.9 + 1.52;
    const a = new THREE.Vector3(x, 0.6 + 0.95, x0 - 0.8), b = new THREE.Vector3(x, 0.0 + 0.95, x1 + 0.2);
    const tube = new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 1, 0.03, 8);
    rails.push(tube);
    for (let t = 0; t <= 1.001; t += 0.5) {
      const p = a.clone().lerp(b, t);
      rails.push(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8).translate(p.x, p.y - 0.475, p.z));
    }
  }
  // боковые ограждения площадки
  for (const x of [-W / 2 - 0.3, W / 2 + 0.3]) {
    rails.push(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, 1.55, -0.4), new THREE.Vector3(x, 1.55, 2.1)), 1, 0.03, 8));
    for (const z of [-0.4, 0.85, 2.1]) rails.push(new THREE.CylinderGeometry(0.025, 0.025, 0.95, 8).translate(x, 1.075, z));
  }
  // двери: стеклянные полотна в тёмных рамах, ручки
  const frames: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const nDoor = 6, dw = 2.0, dh = 2.7, z0 = -1.5;
  for (let i = 0; i < nDoor; i++) {
    const x = (i - (nDoor - 1) / 2) * (dw + 0.18);
    glass.push(new THREE.BoxGeometry(dw - 0.1, dh - 0.1, 0.03).translate(x, 0.6 + dh / 2, z0));
    frames.push(new THREE.BoxGeometry(0.09, dh, 0.14).translate(x - dw / 2, 0.6 + dh / 2, z0));
    frames.push(new THREE.BoxGeometry(0.09, dh, 0.14).translate(x + dw / 2, 0.6 + dh / 2, z0));
    frames.push(new THREE.BoxGeometry(dw, 0.1, 0.14).translate(x, 0.6 + dh, z0));
    frames.push(new THREE.BoxGeometry(0.04, 0.9, 0.05).translate(x + dw / 2 - 0.25, 1.65, z0 + 0.09));
  }
  frames.push(new THREE.BoxGeometry(W + 0.6, 0.5, 0.3).translate(0, 0.6 + dh + 0.25, z0));
  // козырёк: плита с золотой кромкой и наклонные тяги к фасаду
  const canopy = new THREE.BoxGeometry(W + 2, 0.22, 5.2).translate(0, 4.4, 1.4);
  const trim = new THREE.BoxGeometry(W + 2.2, 0.42, 0.18).translate(0, 4.36, 4.05);
  const ties: THREE.BufferGeometry[] = [];
  for (const x of [-W / 2, -W / 6, W / 6, W / 2]) ties.push(new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(x, 4.45, 3.8), new THREE.Vector3(x, 7.4, -0.6)), 1, 0.05, 8));
  const strip = (list: THREE.BufferGeometry[]) =>
    mergeGeometries(
      list.map((g) => {
        const o = g.index ? g.toNonIndexed() : g;
        for (const k of Object.keys(o.attributes)) if (!["position", "normal", "uv"].includes(k)) o.deleteAttribute(k);
        return o;
      }),
    )!;
  return { steps: strip(steps), rails: strip([...rails, ...ties]), frames: strip(frames), glass: strip(glass), canopy, trim };
}

export function Entrances() {
  const g = useMemo(() => entranceGeometries(), []);
  const doorGlass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#2a3a44", metalness: 0.2, roughness: 0.04, transmission: 0, envMapIntensity: 1.6, emissive: new THREE.Color("#ffcf96"), emissiveIntensity: 0 }), []);
  useEffect(() => {
    DOOR_GLASS.mat = doorGlass;
  }, [doorGlass]);
  const spots = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map((phi) => {
    const a = SHELL.a + 0.15, b = SHELL.b + 0.15;
    const p = new THREE.Vector3(a * Math.cos(phi), 0, b * Math.sin(phi));
    const n = new THREE.Vector3(p.x / a ** 2, 0, p.z / b ** 2).normalize();
    return { p, ry: Math.atan2(n.x, n.z) };
  });
  return (
    <group>
      {spots.map(({ p, ry }, i) => (
        <group key={i} position={p} rotation={[0, ry, 0]}>
          <mesh geometry={g.steps} material={MAT.concrete} castShadow receiveShadow />
          <mesh geometry={g.rails} material={MAT.steel} castShadow />
          <mesh geometry={g.frames} material={MAT.darkSteel} castShadow />
          <mesh geometry={g.glass} material={doorGlass} />
          <mesh geometry={g.canopy} material={MAT.white} castShadow receiveShadow />
          <mesh geometry={g.trim} material={MAT.gold} castShadow />
        </group>
      ))}
    </group>
  );
}
export const DOOR_GLASS: { mat?: THREE.MeshPhysicalMaterial } = {};

/* ---------- скамейки запасных ---------- */

const BENCH_SEATS = buildSeatLODs().mid;

export function Dugouts() {
  const plastic = useRef<THREE.InstancedMesh>(null);
  const metal = useRef<THREE.InstancedMesh>(null);
  const N = 2 * 2 * 11;
  const shellGeo = useMemo(() => {
    // прозрачная крыша-«раковина» из поликарбоната
    const g = new THREE.CylinderGeometry(1.7, 1.7, 12, 24, 1, true, 0.35, Math.PI - 0.35);
    g.rotateZ(Math.PI / 2);
    return g;
  }, []);
  const shellMat = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#d9e7ef", metalness: 0, roughness: 0.08, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.4 }), []);
  const seatMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#b3121a", roughness: 0.5 }), []);
  useLayoutEffect(() => {
    const d = new THREE.Object3D();
    let i = 0;
    for (const s of [-1, 1])
      for (let row = 0; row < 2; row++)
        for (let k = 0; k < 11; k++) {
          // кресла смотрят на поле (+z)
          d.position.set(s * 9 + (k - 5) * 0.98, 0.4 + row * 0.38, -38.4 - row * 0.95);
          d.rotation.set(0, 0, 0);
          d.scale.setScalar(1.05);
          d.updateMatrix();
          plastic.current!.setMatrixAt(i, d.matrix);
          metal.current!.setMatrixAt(i, d.matrix);
          i++;
        }
    for (const m of [plastic.current!, metal.current!]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  return (
    <group>
      <instancedMesh ref={plastic} args={[BENCH_SEATS.plastic, seatMat, N]} castShadow receiveShadow raycast={() => null} />
      <instancedMesh ref={metal} args={[BENCH_SEATS.metal!, MAT.darkSteel, N]} raycast={() => null} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 9, 0, -39]}>
          <mesh position={[0, 0.2, -0.4]} material={MAT.concrete} receiveShadow>
            <boxGeometry args={[12, 0.4, 2.2]} />
          </mesh>
          <mesh position={[0, 1.3, -1.55]} material={MAT.darkWall} castShadow receiveShadow>
            <boxGeometry args={[12, 2.6, 0.12]} />
          </mesh>
          <mesh position={[0, 0.59, -0.6]} material={MAT.concrete} receiveShadow>
            <boxGeometry args={[12, 0.38, 1.0]} />
          </mesh>
          <mesh geometry={shellGeo} position={[0, 0.8, 0]} material={shellMat} />
          {[-6, 6].map((x) => (
            <mesh key={x} position={[x, 1.3, -0.3]} material={MAT.steel}>
              <boxGeometry args={[0.06, 2.4, 2.4]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/* ---------- угловые флажки, которые колышутся на ветру ---------- */

export function CornerFlags() {
  const geo = useMemo(() => new THREE.PlaneGeometry(0.42, 0.3, 10, 4).translate(0.21, 0, 0), []);
  const base = useMemo(() => Float32Array.from(geo.attributes.position.array), [geo]);
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#d71920", side: THREE.DoubleSide, roughness: 0.7 }), []);
  const flags = useRef<THREE.Mesh[]>([]);
  const geos = useMemo(() => [0, 1, 2, 3].map(() => geo.clone()), [geo]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    geos.forEach((g, fi) => {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3], y = base[i * 3 + 1];
        const k = x / 0.42; // у древка неподвижно, к краю сильнее
        p.setZ(i, Math.sin(x * 11 - t * 6.5 + fi) * 0.05 * k + Math.sin(y * 9 + t * 4) * 0.012 * k);
        p.setY(i, y - k * k * 0.03);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
  });
  return (
    <group>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz, j) => {
          const fi = (sx > 0 ? 2 : 0) + j;
          return (
            <group key={`${sx}${sz}`} position={[(sx * FIELD.length) / 2, 0, (sz * FIELD.width) / 2]}>
              <mesh position={[0, 0.75, 0]} material={MAT.white} castShadow>
                <cylinderGeometry args={[0.022, 0.026, 1.5, 10]} />
              </mesh>
              <mesh position={[0, 1.5, 0]} material={MAT.white}>
                <sphereGeometry args={[0.03, 10, 8]} />
              </mesh>
              <mesh ref={(el) => void (el && (flags.current[fi] = el))} geometry={geos[fi]} position={[0, 1.33, 0]} rotation={[0, sx > 0 ? Math.PI : 0, 0]} material={flagMat} castShadow />
            </group>
          );
        }),
      )}
    </group>
  );
}

/* ---------- часы матча на табло ---------- */

export function useScoreClock() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 192;
    c.height = 64;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    const sec = Math.floor(clock.elapsedTime);
    if (sec === last.current) return;
    last.current = sec;
    const c = tex.image as HTMLCanvasElement;
    const g = c.getContext("2d")!;
    g.fillStyle = "#d71920";
    g.fillRect(0, 0, 192, 64);
    g.fillStyle = "#ffffff";
    g.font = "700 42px Oswald, Arial, sans-serif";
    g.textAlign = "right";
    g.textBaseline = "middle";
    const m = Math.floor(sec / 60) % 90, s = sec % 60;
    g.fillText(`${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`, 180, 33);
    // сетка светодиодов, как на основном табло
    g.fillStyle = "rgba(0,0,0,0.28)";
    for (let y = 0; y < 64; y += 5) g.fillRect(0, y, 192, 1);
    for (let x = 0; x < 192; x += 5) g.fillRect(x, 0, 1, 64);
    tex.needsUpdate = true;
  });
  return tex;
}
