import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, Sky, Stars } from "@react-three/drei";
import { useStore, type Lighting as L } from "../lib/store";
import { MAT } from "./materials";
import { cityMaterials } from "./City";

interface Preset {
  sun: [number, number, number];
  sunColor: string;
  sunI: number;
  hemiSky: string;
  hemiGround: string;
  hemiI: number;
  fog: string;
  flood: number;
  lampGlow: number;
  windows: number;
  glassGlow: number;
  exposure: number;
  env: number;
}

// Солнце: день — высоко, закат — низко на западе (как на фото с закатом), ночь — луна + прожекторы.
const PRESETS: Record<L, Preset> = {
  day: { sun: [160, 260, 120], sunColor: "#fff4e2", sunI: 2.1, hemiSky: "#bcd6f2", hemiGround: "#8f7d5e", hemiI: 0.6, fog: "#cddff0", flood: 0, lampGlow: 0.3, windows: 0, glassGlow: 0, exposure: 0.82, env: 0.9 },
  sunset: { sun: [-320, 45, -140], sunColor: "#ffad66", sunI: 2.4, hemiSky: "#f2a978", hemiGround: "#4c3c55", hemiI: 0.65, fog: "#e7a27b", flood: 0.35, lampGlow: 1.6, windows: 0.35, glassGlow: 0.25, exposure: 1.0, env: 0.7 },
  night: { sun: [-120, 220, 180], sunColor: "#8fa8e6", sunI: 0.22, hemiSky: "#22304f", hemiGround: "#0c0d12", hemiI: 0.22, fog: "#0b1020", flood: 1, lampGlow: 4.5, windows: 1, glassGlow: 0.9, exposure: 1.05, env: 0.12 },
};

const FLOOD_POS: [number, number, number][] = [
  [-62, 26, -44],
  [62, 26, -44],
  [-62, 26, 44],
  [62, 26, 44],
];

export function Lighting() {
  const mode = useStore((s) => s.lighting);
  const sun = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const floods = useRef<(THREE.SpotLight | null)[]>([]);
  const { scene, gl } = useThree();
  const v = useMemo(() => ({ ...PRESETS[mode], sunC: new THREE.Color(PRESETS[mode].sunColor), skyC: new THREE.Color(PRESETS[mode].hemiSky), gndC: new THREE.Color(PRESETS[mode].hemiGround), fogC: new THREE.Color(PRESETS[mode].fog), sunP: new THREE.Vector3(...PRESETS[mode].sun) }), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scene.fog) scene.fog = new THREE.Fog(v.fogC, 700, 3200);
  }, [scene, v]);

  // плавный переход между режимами
  useEffect(() => {
    const p = PRESETS[mode];
    const tl = gsap.timeline({ defaults: { duration: 1.4, ease: "power2.inOut" } });
    tl.to(v, { sunI: p.sunI, hemiI: p.hemiI, flood: p.flood, lampGlow: p.lampGlow, windows: p.windows, glassGlow: p.glassGlow, exposure: p.exposure, env: p.env }, 0);
    const to = (c: THREE.Color, hex: string) => {
      const t = new THREE.Color(hex);
      tl.to(c, { r: t.r, g: t.g, b: t.b }, 0);
    };
    to(v.sunC, p.sunColor);
    to(v.skyC, p.hemiSky);
    to(v.gndC, p.hemiGround);
    to(v.fogC, p.fog);
    tl.to(v.sunP, { x: p.sun[0], y: p.sun[1], z: p.sun[2] }, 0);
    return () => {
      tl.kill();
    };
  }, [mode, v]);

  useFrame(() => {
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
    floods.current.forEach((f) => f && (f.intensity = v.flood * 9));
    if (scene.fog) (scene.fog as THREE.Fog).color.copy(v.fogC);
    MAT.lampHead.emissiveIntensity = v.lampGlow;
    MAT.glass.emissiveIntensity = v.glassGlow * 0.35;
    cityMaterials.forEach((m) => (m.emissiveIntensity = v.windows * 0.9));
    gl.toneMappingExposure = v.exposure;
    scene.environmentIntensity = v.env;
  });

  const sunPos = PRESETS[mode].sun;
  return (
    <>
      {mode === "night" ? (
        <>
          <color attach="background" args={["#070b16"]} />
          <Stars radius={1800} depth={400} count={2500} factor={18} saturation={0} fade />
        </>
      ) : (
        <Sky
          distance={4500}
          sunPosition={sunPos}
          turbidity={mode === "sunset" ? 9 : 4}
          rayleigh={mode === "sunset" ? 3.2 : 0.9}
          mieCoefficient={mode === "sunset" ? 0.012 : 0.004}
          mieDirectionalG={0.86}
        />
      )}
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-170}
        shadow-camera-right={170}
        shadow-camera-top={170}
        shadow-camera-bottom={-170}
        shadow-camera-near={50}
        shadow-camera-far={900}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
      />
      {FLOOD_POS.map((p, i) => (
        <spotLight key={i} ref={(el) => void (floods.current[i] = el)} position={p} angle={0.95} penumbra={0.6} decay={0} distance={0} intensity={0} target-position={[0, 0, 0]} />
      ))}
      <Environment resolution={128} frames={1} key={mode}>
        <color attach="background" args={[mode === "night" ? "#0b1020" : mode === "sunset" ? "#d98a5c" : "#9cc3e6"]} />
        <Lightformer form="rect" intensity={mode === "night" ? 0.6 : 2.2} color={mode === "sunset" ? "#ffc38a" : "#ffffff"} position={[0, 60, 0]} scale={[200, 200, 1]} rotation-x={Math.PI / 2} />
        <Lightformer form="rect" intensity={mode === "night" ? 0.3 : 1.2} color={mode === "sunset" ? "#ff9b5a" : "#dfeeff"} position={[-120, 10, 0]} scale={[60, 20, 1]} rotation-y={Math.PI / 2} />
        <Lightformer form="rect" intensity={mode === "night" ? 1.2 : 0.4} color="#fff1d6" position={[120, 25, 0]} scale={[60, 10, 1]} rotation-y={-Math.PI / 2} />
      </Environment>
    </>
  );
}
