import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { store, useStore, type Quality } from "../lib/store";
import { STADIUM_CONFIG } from "../data/stadium.config";
import { buildLayout } from "./layout";
import { Stands } from "./Stands";
import { Bowl, Facade, Pitch, Roof } from "./Structure";
import { City } from "./City";
import { Lighting } from "./Lighting";
import { CameraRig } from "./CameraRig";

export const LAYOUT = buildLayout(STADIUM_CONFIG);

const ORDER: Quality[] = ["low", "medium", "high"];
const DPR: Record<Quality, number | [number, number]> = { high: [1, 2], medium: [1, 1.5], low: 1 };
const BLOOM = { day: 0.2, sunset: 0.45, night: 0.6 };
/** Цветокоррекция по времени суток: чуть больше контраста и насыщенности, без «кислотности». */
const GRADE = { day: { sat: 0.06, con: 0.05 }, sunset: { sat: 0.1, con: 0.07 }, night: { sat: -0.03, con: 0.08 } };

/** Заставка уходит только когда видеокарта действительно нарисовала кадры — иначе на месте сцены было бы чёрное полотно. */
function Ready() {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 3) store.set({ ready: true });
  });
  return null;
}

/** Браузер может отключить 3D при нехватке памяти: перезапускаем сцену в лёгком качестве, а не оставляем чёрный экран. */
function onGlCreated({ gl }: { gl: THREE.WebGLRenderer }) {
  gl.domElement.addEventListener(
    "webglcontextlost",
    (e) => {
      e.preventDefault();
      console.warn("3D-контекст потерян — перезапуск в лёгком качестве");
      const lost = store.get().glLost + 1;
      store.set({ glLost: lost, ready: lost >= 2, quality: "low", maxQuality: "low" });
    },
    { once: true },
  );
}

/**
 * Постобработка: Ambient Occlusion (N8AO), свечение ярких источников (Bloom),
 * кинематографическая тональная кривая (ACES Filmic), сглаживание (SMAA), лёгкая виньетка.
 * На слабых устройствах эффекты отключаются (адаптивное качество).
 */
function Effects() {
  const quality = useStore((s) => s.quality);
  const lighting = useStore((s) => s.lighting);
  if (quality === "low") return null;
  return quality === "high" ? (
    <EffectComposer multisampling={0} key="high">
      <N8AO aoRadius={1.8} distanceFalloff={1} intensity={1.6} quality="medium" />
      <Bloom mipmapBlur luminanceThreshold={1.2} luminanceSmoothing={0.3} intensity={BLOOM[lighting]} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <HueSaturation saturation={GRADE[lighting].sat} />
      <BrightnessContrast contrast={GRADE[lighting].con} />
      <SMAA />
      <Vignette offset={0.28} darkness={0.42} />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={0} key="medium">
      <N8AO aoRadius={1.8} distanceFalloff={1} intensity={1.3} quality="performance" halfRes />
      <Bloom mipmapBlur luminanceThreshold={1.2} luminanceSmoothing={0.3} intensity={BLOOM[lighting]} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <BrightnessContrast contrast={GRADE[lighting].con} />
      <SMAA />
    </EffectComposer>
  );
}

export function StadiumScene() {
  const layout = useMemo(() => LAYOUT, []);
  const quality = useStore((s) => s.quality);
  const lost = useStore((s) => s.glLost);
  const step = (dir: 1 | -1) => {
    if (new URLSearchParams(location.search).has("q")) return; // качество задано вручную
    const { quality: q, maxQuality } = store.get();
    const i = Math.min(Math.max(ORDER.indexOf(q) + dir, 0), ORDER.indexOf(maxQuality));
    if (ORDER[i] !== q) store.set({ quality: ORDER[i] });
  };
  return (
    <Canvas
      key={lost}
      onCreated={onGlCreated}
      shadows="percentage"
      dpr={DPR[quality]}
      camera={{ position: [520, 300, 640], fov: 42, near: 0.08, far: 6000 }}
      gl={{ antialias: quality === "low", powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, stencil: false }}
      onPointerMissed={() => store.get().hoveredSector && store.set({ hoveredSector: null })}
    >
      <PerformanceMonitor bounds={() => [28, 55]} onDecline={() => step(-1)} onIncline={() => step(1)} flipflops={4} onFallback={() => step(-1)} />
      <Suspense fallback={null}>
        <Lighting />
        <Pitch />
        <Bowl />
        <Stands layout={layout} />
        <Roof />
        <Facade />
        <City />
        <Ready />
      </Suspense>
      <CameraRig layout={layout} />
      <Effects />
    </Canvas>
  );
}
