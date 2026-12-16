import { Suspense, lazy, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { GUESS, store, useStore, type Quality } from "../lib/store";
import { rememberQuality } from "../lib/quality";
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

/** Заставка уходит только когда видеокарта действительно нарисовала кадры — иначе на месте сцены было бы чёрное полотно. */
function Ready() {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 3) store.set({ ready: true });
  });
  return null;
}

/**
 * Тени считаются не каждый кадр. Солнце и стадион неподвижны, поэтому карта теней пересчитывается
 * только при движении солнца (смена времени суток), в первые секунды, после смены качества и для страховки — дважды в секунду.
 * Картинка та же, а видеокарта рисует сцену примерно вдвое реже.
 */
function ShadowCache() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const quality = useStore((s) => s.quality);
  const until = useRef(3); // первые 3 секунды — каждый кадр, пока сцена достраивается
  const next = useRef(0);
  const last = useRef(new THREE.Vector3(Infinity, 0, 0));
  const sun = useRef<THREE.DirectionalLight | null>(null);
  const clock = useThree((s) => s.clock);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useEffect(() => {
    until.current = clock.elapsedTime + 1;
    sun.current = null;
  }, [quality, clock]);
  useFrame(({ clock: c }) => {
    const t = c.elapsedTime;
    if (!sun.current) scene.traverse((o) => void (!sun.current && (o as THREE.DirectionalLight).isDirectionalLight && o.castShadow && (sun.current = o as THREE.DirectionalLight)));
    const p = sun.current?.position;
    const moved = !!p && p.distanceToSquared(last.current) > 1e-4;
    if (p) last.current.copy(p);
    if (moved || t < until.current || t >= next.current) {
      gl.shadowMap.needsUpdate = true;
      if (t >= next.current) next.current = t + 0.5;
    }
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

/** Постобработка грузится отдельным файлом и только там, где включена (на слабых устройствах не скачивается). */
const EffectsLazy = lazy(() => import("./Effects").then((m) => ({ default: m.Effects })));
function Effects() {
  const quality = useStore((s) => s.quality);
  if (quality === "low") return null;
  return (
    <Suspense fallback={null}>
      <EffectsLazy />
    </Suspense>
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
    if (ORDER[i] !== q) {
      store.set({ quality: ORDER[i] });
      rememberQuality(ORDER[i], GUESS.gpu);
    }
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
      <ShadowCache />
      <CameraRig layout={layout} />
      <Effects />
    </Canvas>
  );
}
