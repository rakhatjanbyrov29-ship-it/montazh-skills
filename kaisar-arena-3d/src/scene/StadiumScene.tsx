import { Suspense, useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { store } from "../lib/store";
import { STADIUM_CONFIG } from "../data/stadium.config";
import { buildLayout } from "./layout";
import { Stands } from "./Stands";
import { Bowl, Facade, Pitch, Roof } from "./Structure";
import { City } from "./City";
import { Lighting } from "./Lighting";
import { CameraRig } from "./CameraRig";

export const LAYOUT = buildLayout(STADIUM_CONFIG);

function Ready() {
  useEffect(() => {
    const id = setTimeout(() => store.set({ ready: true }), 250);
    return () => clearTimeout(id);
  }, []);
  return null;
}

export function StadiumScene() {
  const [dpr, setDpr] = useState<number | [number, number]>([1, 1.75]);
  const layout = useMemo(() => LAYOUT, []);
  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ position: [520, 300, 640], fov: 45, near: 0.08, far: 6000 }}
      gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping }}
      onPointerMissed={() => store.get().hoveredSector && store.set({ hoveredSector: null })}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr([1, 1.75])} flipflops={3} onFallback={() => setDpr(1)} />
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
    </Canvas>
  );
}
