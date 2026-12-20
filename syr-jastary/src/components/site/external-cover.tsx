"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Дереккөз суреті (тек рұқсат етілген сайттардан). Сурет ашылмаса —
 * жасырылады да, астындағы фирмалық мұқаба көрінеді. Браузерге тікелей
 * дереккөзден келеді: сайт серверінің CPU-ы мен трафигі жұмсалмайды.
 */
export function ExternalCover({ src }: { src: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    // Сурет гидратацияға дейін қате берсе, onError жетпей қалады
    const img = ref.current;
    if (img?.complete && img.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- сыртқы домендер next/image-ге қосылмайды
    <img
      ref={ref}
      src={src}
      alt=""
      width={1600}
      height={900}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}
