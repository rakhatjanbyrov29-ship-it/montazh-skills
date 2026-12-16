import { Bloom, BrightnessContrast, EffectComposer, HueSaturation, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useStore } from "../lib/store";

/** Цветокоррекция по времени суток: чуть больше контраста и насыщенности, без «кислотности». */
const GRADE = { day: { sat: 0.06, con: 0.05 }, sunset: { sat: 0.1, con: 0.07 }, night: { sat: -0.03, con: 0.08 } };
const BLOOM = { day: 0.2, sunset: 0.45, night: 0.6 };
/**
 * Постобработка: Ambient Occlusion (N8AO), свечение ярких источников (Bloom),
 * кинематографическая тональная кривая (ACES Filmic), сглаживание (SMAA), лёгкая виньетка.
 * На слабых устройствах эффекты отключаются (адаптивное качество).
 */
export function Effects() {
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

