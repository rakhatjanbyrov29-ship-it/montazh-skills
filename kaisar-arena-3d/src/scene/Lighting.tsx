import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { EXRLoader } from "three/addons/loaders/EXRLoader.js";
import * as THREE from "three";
import gsap from "gsap";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, Sky, Stars } from "@react-three/drei";
import { useStore, type Lighting as L } from "../lib/store";
import { MAT } from "./materials";
import { cityMaterials } from "./City";
import { LED_MATS, MAT_DYNAMIC } from "./Structure";
import { BEAMS, CLOUDS, cloudMaterial } from "./atmosphere";
import { CITY_FX } from "./cityDetail";
import { DOOR_GLASS, FACADE_LIGHT } from "./stadiumDetail";

interface Preset {
  sun: [number, number, number];
  sunColor: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fog: string;
  fogDensity: number;
  flood: number;
  lampGlow: number;
  floodHead: number;
  windows: number;
  glassGlow: number;
  led: number;
  downlight: number;
  exposure: number;
  env: number;
  /** мягкий отражённый свет под крышей (от освещённого поля) */
  fill: number;
  /** облака: освещённая и теневая сторона, плотность и покрытие */
  cloudLit: string;
  cloudShade: string;
  cloudOp: number;
  cover: number;
  /** яркость лучей прожекторов в дымке */
  beam: number;
}

// День — высокое солнце; закат — низкое солнце на западе, тёплый свет (как на фото с дрона);
// ночь — прожекторы на мачтах крыши, подсветка борта, окна города.
export const PRESETS: Record<L, Preset> = {
  day: { sun: [210, 170, 150], sunColor: "#fff3e0", sunI: 2.3, hemiSky: "#bcd6f2", hemiGround: "#8f7d5e", hemiI: 0.6, fog: "#c9d9e8", fogDensity: 0.00032, flood: 0, lampGlow: 0.2, floodHead: 0.6, windows: 0, glassGlow: 0, led: 0.9, downlight: 0, exposure: 0.8, env: 0.8, fill: 0.55, cloudLit: "#ffffff", cloudShade: "#a7b5c6", cloudOp: 0.92, cover: 0.5, beam: 0 },
  sunset: { sun: [-330, 38, -150], sunColor: "#ff9a52", sunI: 3.4, hemiSky: "#f0a27a", hemiGround: "#4b3a4c", hemiI: 0.55, fog: "#d98f6c", fogDensity: 0.00036, flood: 0.25, lampGlow: 2.2, floodHead: 3, windows: 0.45, glassGlow: 0.35, led: 1.5, downlight: 3.5, exposure: 1.0, env: 0.75, fill: 0.45, cloudLit: "#ffc08a", cloudShade: "#7a5a6e", cloudOp: 0.95, cover: 0.47, beam: 0.012 },
  night: { sun: [-120, 220, 180], sunColor: "#9db2ea", sunI: 0.12, hemiSky: "#1c2747", hemiGround: "#08090d", hemiI: 0.16, fog: "#0b0f1c", fogDensity: 0.0007, flood: 1, lampGlow: 6, floodHead: 14, windows: 1, glassGlow: 1, led: 3, downlight: 7, exposure: 0.95, env: 0.18, fill: 0.18, cloudLit: "#3b4566", cloudShade: "#151a28", cloudOp: 0.55, cover: 0.52, beam: 0.026 },
};

const FLOOD_POS: [number, number, number][] = [
  [-60, 27, -42],
  [60, 27, -42],
  [-60, 27, 42],
  [60, 27, 42],
  [0, 27, -44],
  [0, 27, 44],
];

export function Lighting() {
  const mode = useStore((s) => s.lighting);
  const quality = useStore((s) => s.quality);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const floods = useRef<(THREE.SpotLight | null)[]>([]);
  const fill = useRef<THREE.AmbientLight>(null);
  const { scene, gl } = useThree();
  const v = useMemo(() => {
    const p = PRESETS[mode];
    return { ...p, litC: new THREE.Color(p.cloudLit), shadeC: new THREE.Color(p.cloudShade), sunC: new THREE.Color(p.sunColor), skyC: new THREE.Color(p.hemiSky), gndC: new THREE.Color(p.hemiGround), fogC: new THREE.Color(p.fog), sunP: new THREE.Vector3(...p.sun) };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    scene.fog = new THREE.FogExp2(v.fogC, v.fogDensity);
  }, [scene, v]);

  // плавный переход между режимами
  useEffect(() => {
    const p = PRESETS[mode];
    const tl = gsap.timeline({ defaults: { duration: 1.6, ease: "power2.inOut" } });
    tl.to(v, { sunI: p.sunI, hemiI: p.hemiI, flood: p.flood, lampGlow: p.lampGlow, floodHead: p.floodHead, windows: p.windows, glassGlow: p.glassGlow, led: p.led, downlight: p.downlight, exposure: p.exposure, env: p.env, fogDensity: p.fogDensity, fill: p.fill, cloudOp: p.cloudOp, cover: p.cover, beam: p.beam }, 0);
    const to = (c: THREE.Color, hex: string) => {
      const t = new THREE.Color(hex);
      tl.to(c, { r: t.r, g: t.g, b: t.b }, 0);
    };
    to(v.sunC, p.sunColor);
    to(v.skyC, p.hemiSky);
    to(v.gndC, p.hemiGround);
    to(v.fogC, p.fog);
    to(v.litC, p.cloudLit);
    to(v.shadeC, p.cloudShade);
    tl.to(v.sunP, { x: p.sun[0], y: p.sun[1], z: p.sun[2] }, 0);
    return () => {
      tl.kill();
    };
  }, [mode, v]);

  const [hdriBroken, setHdriBroken] = useState(false);
  const hdriFailed = () => setHdriBroken(true);
  const hdriTex = useHdri(mode);
  const hdri = hdriBroken ? null : hdriTex;
  useFrame((_, dt) => {
    const cu = CLOUDS.uniforms;
    cu.uTime.value += Math.min(dt, 0.1) * 10;
    cu.uSunDir.value.copy(v.sunP).normalize();
    cu.uLit.value.copy(v.litC);
    cu.uShade.value.copy(v.shadeC);
    cu.uOpacity.value = v.cloudOp;
    cu.uCover.value = v.cover;
    BEAMS.uniforms.uI.value = v.beam;
    // архитектурная подсветка фасада, фары машин, пятна света от фонарей
    FACADE_LIGHT.uniforms.uUp.value = v.windows * 1.1;
    if (DOOR_GLASS.mat) DOOR_GLASS.mat.emissiveIntensity = v.glassGlow * 0.9;
    CITY_FX.head.emissiveIntensity = 0.4 + v.windows * 4;
    CITY_FX.tail.emissiveIntensity = 0.5 + v.windows * 2.5;
    CITY_FX.pool.color.setScalar(Math.min(v.lampGlow, 6) * 0.05);
    if (sun.current) {
      sun.current.position.copy(v.sunP);
      sun.current.color.copy(v.sunC);
      sun.current.intensity = v.sunI;
    }
    if (hemi.current) {
      hemi.current.color.copy(v.skyC);
      hemi.current.groundColor.copy(v.gndC);
      hemi.current.intensity = v.hemiI;
    }
    floods.current.forEach((f) => f && (f.intensity = v.flood * 3.4));
    if (fill.current) fill.current.intensity = v.fill;
    const fog = scene.fog as THREE.FogExp2 | null;
    if (fog) {
      fog.color.copy(v.fogC);
      fog.density = v.fogDensity;
    }
    MAT.lampHead.emissiveIntensity = v.lampGlow;
    MAT.glass.emissiveIntensity = v.glassGlow * 0.55;
    MAT.glassPlain.emissiveIntensity = v.glassGlow * 0.35;
    cityMaterials.forEach((m) => (m.emissiveIntensity = v.windows * 1.1));
    LED_MATS.forEach((m) => (m.emissiveIntensity = v.led));
    if (MAT_DYNAMIC.downlight) MAT_DYNAMIC.downlight.emissiveIntensity = v.downlight;
    if (MAT_DYNAMIC.board) MAT_DYNAMIC.board.color.setScalar(0.9 + v.led * 0.45);
    FLOOD_HEAD.emissiveIntensity = v.floodHead;
    gl.toneMappingExposure = v.exposure;
    // настоящая HDR-карта неба ярче процедурной: приводим к той же силе
    scene.environmentIntensity = v.env * (hdri ? HDRI_GAIN[mode] : 1);
  });

  const clouds = useMemo(() => cloudMaterial(), []);
  const sunPos = PRESETS[mode].sun;
  const shadowSize = quality === "high" ? 4096 : quality === "medium" ? 2048 : 1024;
  return (
    <>
      {mode === "night" ? (
        <>
          <color attach="background" args={["#060912"]} />
          <Stars radius={1800} depth={400} count={2500} factor={18} saturation={0} fade />
        </>
      ) : (
        <Sky
          distance={4500}
          sunPosition={sunPos}
          turbidity={mode === "sunset" ? 10 : 3.5}
          rayleigh={mode === "sunset" ? 3.6 : 0.8}
          mieCoefficient={mode === "sunset" ? 0.014 : 0.004}
          mieDirectionalG={0.88}
        />
      )}
      {/* облака на куполе неба */}
      <mesh material={clouds} renderOrder={-1} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[4000, 48, 24]} />
      </mesh>
      <hemisphereLight ref={hemi} />
      <ambientLight ref={fill} color="#f3efe4" />
      <directionalLight
        ref={sun}
        castShadow
        key={shadowSize}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-camera-near={50}
        shadow-camera-far={1000}
        shadow-bias={-0.0003}
        shadow-normalBias={0.45}
        shadow-radius={3}
      />
      {FLOOD_POS.map((p, i) => (
        <spotLight key={i} ref={(el) => void (floods.current[i] = el)} position={p} angle={0.5} penumbra={0.8} decay={0} distance={0} intensity={0} target-position={[p[0] * 0.15, 0, p[2] * 0.15]} />
      ))}
      {/* Отражения: настоящая HDR-карта неба (Poly Haven, CC0) + свет прожекторов поверх неё.
          Пока она грузится — процедурная карта. */}
      {hdri && (
        <EnvGuard onFail={hdriFailed}>
          <Suspense fallback={null}>
          <Environment map={hdri} resolution={256} frames={1} key={"hdr" + mode}>
            {/* нейтральная подсветка сверху, чтобы цвета кресел и фасада не уходили в оттенок неба */}
            {mode !== "night" && <Lightformer form="rect" intensity={mode === "sunset" ? 2.4 : 4} color={mode === "sunset" ? "#ffd2b0" : "#ffffff"} position={[0, 80, 0]} scale={[300, 300, 1]} rotation-x={Math.PI / 2} />}
            {/* серая «земля» вместо коричневой почвы с фотографии неба */}
            <mesh position={[0, -3, 0]} rotation-x={-Math.PI / 2}>
              <circleGeometry args={[600, 32]} />
              <meshBasicMaterial color={mode === "night" ? "#0c0d10" : "#7a7a76"} />
            </mesh>
            {mode === "night" && <Lightformer form="rect" intensity={2.5} color="#fff4dc" position={[0, 40, 0]} scale={[120, 80, 1]} rotation-x={Math.PI / 2} />}
            {mode === "sunset" && <Lightformer form="rect" intensity={3} color="#ff8a40" position={[sunPos[0] * 0.25, 12, sunPos[2] * 0.25]} scale={[60, 20, 1]} target={[0, 0, 0]} />}
          </Environment>
          </Suspense>
        </EnvGuard>
      )}
      {!hdri && <Environment resolution={256} frames={1} key={mode}>
        {mode === "night" ? (
          <>
            <color attach="background" args={["#070a14"]} />
            <Lightformer form="rect" intensity={2.5} color="#fff4dc" position={[0, 40, 0]} scale={[120, 80, 1]} rotation-x={Math.PI / 2} />
            <Lightformer form="ring" intensity={1.2} color="#ffc27a" position={[0, 8, 0]} scale={[60, 60, 1]} rotation-x={Math.PI / 2} />
          </>
        ) : (
          <>
            <Sky distance={900} sunPosition={sunPos} turbidity={mode === "sunset" ? 10 : 3.5} rayleigh={mode === "sunset" ? 3.6 : 0.8} mieCoefficient={mode === "sunset" ? 0.014 : 0.004} mieDirectionalG={0.88} />
            <Lightformer form="rect" intensity={mode === "sunset" ? 1.2 : 1.8} color={mode === "sunset" ? "#ffb27a" : "#ffffff"} position={[0, 80, 0]} scale={[300, 300, 1]} rotation-x={Math.PI / 2} />
            <Lightformer form="rect" intensity={mode === "sunset" ? 4 : 2} color={mode === "sunset" ? "#ff8a40" : "#fff6e8"} position={[sunPos[0] * 0.25, Math.max(sunPos[1] * 0.25, 12), sunPos[2] * 0.25]} scale={[60, 20, 1]} target={[0, 0, 0]} />
          </>
        )}
      </Environment>}
    </>
  );
}

/** HDR-карты окружения лежат в отдельных файлах и подгружаются только для нужного режима. */
const HDRI_GAIN: Record<L, number> = { day: 0.42, sunset: 0.6, night: 1.4 };
const HDRI_LOAD: Record<L, () => Promise<{ default: string }>> = {
  day: () => import("@pmndrs/assets/hdri/sky.exr"),
  sunset: () => import("@pmndrs/assets/hdri/sunset.exr"),
  night: () => import("@pmndrs/assets/hdri/night.exr"),
};
function decodeExr(dataUrl: string) {
  // разбор прямо из памяти — без fetch(data:), который может блокироваться политикой безопасности страницы
  const bin = atob(dataUrl.slice(dataUrl.indexOf(",") + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const loader = new EXRLoader();
  const d = loader.parse(bytes.buffer);
  const t = new THREE.DataTexture(d.data as unknown as BufferSource as never, d.width, d.height, d.format, d.type);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.colorSpace = THREE.LinearSRGBColorSpace;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
}
function useHdri(mode: L) {
  const [map, setMap] = useState<Partial<Record<L, THREE.Texture>>>({});
  useEffect(() => {
    if (map[mode]) return;
    let live = true;
    HDRI_LOAD[mode]()
      .then((m) => {
        if (live) setMap((o) => ({ ...o, [mode]: decodeExr(m.default) }));
      })
      .catch((e) => console.warn("HDRI не загрузилась, используется процедурное небо", e));
    return () => {
      live = false;
    };
  }, [mode, map]);
  return map[mode] ?? null;
}

/** Если карта неба не загрузилась или упала при обработке — сцена продолжает работать с процедурным небом. */
class EnvGuard extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.warn("Окружение HDRI отключено", e);
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Материал линз стадионных прожекторов: ярко светится ночью (bloom). */
export const FLOOD_HEAD = MAT.floodLens;
