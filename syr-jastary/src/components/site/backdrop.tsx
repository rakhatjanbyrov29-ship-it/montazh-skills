"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

export type BackdropPhoto = { url: string };

const INTERVAL = 12_000; // 10–15 с аралығы
const supabaseHost = (() => {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : "";
  } catch {
    return "";
  }
})();

/** Жергілікті және Supabase суреттері Next арқылы кішірейтіледі, басқа сілтемелер сол күйі. */
function optimizable(url: string) {
  if (url.startsWith("/")) return true;
  try {
    return new URL(url).hostname === supabaseHost;
  } catch {
    return false;
  }
}

function Side({ photos, index, side }: { photos: BackdropPhoto[]; index: number; side: "left" | "right" }) {
  // Тек ағымдағы және алдыңғы сурет қана жүктеледі — трафик аз.
  const prev = (index - 1 + photos.length) % photos.length;
  const visible = photos.length > 1 ? [prev, index] : [index];
  return (
    <div
      className={`site-backdrop__${side} absolute top-0 h-full w-full md:w-[38vw] ${side === "left" ? "left-0" : "right-0 hidden md:block"}`}
    >
      {visible.map((i) => (
        <Image
          key={`${side}-${i}`}
          src={photos[i].url}
          alt=""
          fill
          sizes="(min-width: 768px) 38vw, 100vw"
          quality={45}
          unoptimized={!optimizable(photos[i].url)}
          className="site-backdrop__photo object-cover"
          style={{
            opacity: i === index ? 1 : 0,
            objectPosition: side === "left" ? "30% 50%" : "70% 50%",
          }}
        />
      ))}
    </div>
  );
}

/**
 * Беттің артқы фоны: экранның шеттерінде орталық суреттері, бұлдыр,
 * бежевый фонға біртіндеп сіңеді. 12 секунд сайын баяу ауысады.
 * prefers-reduced-motion қосулы болса — ауыспайды.
 */
export function SiteBackdrop({ photos }: { photos: BackdropPhoto[] }) {
  const [i, setI] = useState(0);

  useEffect(() => {
    if (photos.length < 2) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setI((v) => (v + 1) % photos.length);
    }, INTERVAL);
    return () => window.clearInterval(id);
  }, [photos.length]);

  if (photos.length === 0) return null;
  // Оң жақта келесі сурет, сонда екі шетте әртүрлі кадр тұрады
  const right = photos.length > 1 ? (i + 1) % photos.length : i;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 opacity-[0.48] dark:opacity-[0.3]">
        <Side photos={photos} index={i} side="left" />
        <Side photos={photos} index={right} side="right" />
      </div>
      {/* Жұмсақ шампань жарық дақтары, фотоны фонға қосады */}
      <div className="absolute inset-0 bg-[radial-gradient(60rem_40rem_at_50%_-10%,rgb(255_247_235/0.7),transparent_70%),radial-gradient(40rem_30rem_at_100%_100%,rgb(217_178_124/0.18),transparent_70%)] dark:bg-[radial-gradient(60rem_40rem_at_50%_-10%,rgb(90_66_44/0.35),transparent_70%)]" />
    </div>
  );
}
