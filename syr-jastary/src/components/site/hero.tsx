"use client";

import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import type { Dict, Locale } from "@/lib/i18n";

export function Hero({ lang, t, image }: { lang: Locale; t: Dict; image: string }) {
  const root = useRef<HTMLElement>(null);

  // Бір ғана оркестрленген сәт: фото баяу орнығады, ұран жолдары төменнен шығады.
  useLayoutEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let ctx: { revert: () => void } | undefined;
    let cancelled = false;
    import("gsap").then(({ gsap }) => {
      if (cancelled || !root.current) return;
      ctx = gsap.context(() => {
        const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
        tl.from("[data-hero-photo]", { scale: 1.08, duration: 1.8, ease: "power2.out" }, 0)
          .from("[data-hero-line]", { yPercent: 105, duration: 1, stagger: 0.12 }, 0.15)
          .from("[data-hero-rest]", { autoAlpha: 0, y: 16, duration: 0.7, stagger: 0.08 }, 0.7);
      }, root);
    });
    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, []);

  return (
    <section ref={root} aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-[#2b2119] text-white">
      <div className="absolute inset-0 -z-10">
        <Image
          data-hero-photo
          src={image}
          alt={t.hero.photoAlt}
          fill
          priority
          sizes="100vw"
          className="object-cover object-[50%_45%]"
        />
        {/* Мәтін оқылуы үшін төменгі бөлігін ғана күңгірттейміз */}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(43,33,25,0.05)_0%,rgba(43,33,25,0.18)_40%,rgba(43,33,25,0.82)_76%,rgba(36,27,20,0.94)_100%)]" />
      </div>

      <div className="mx-auto flex min-h-[min(92svh,60rem)] max-w-[88rem] flex-col justify-end px-4 pt-40 pb-12 sm:px-6 sm:pb-16 lg:px-10">
        <h1 id="hero-title" className="font-display leading-[0.92] font-extrabold tracking-[-0.035em]">
          <span className="block overflow-hidden pb-[0.06em]">
            <span data-hero-line className="block text-[clamp(2.6rem,9vw,8.5rem)]">
              {t.hero.slogan1}
            </span>
          </span>
          <span className="block overflow-hidden pb-[0.08em]">
            <span data-hero-line className="block text-[clamp(2.1rem,7.4vw,7rem)] text-facade">
              {t.hero.slogan2}
            </span>
          </span>
        </h1>
        <div className="mt-8 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <p data-hero-rest className="max-w-xl font-serif-display text-xl text-white/90 italic sm:text-2xl">
            {t.hero.subtitle}
          </p>
          <div data-hero-rest className="flex flex-wrap gap-3">
            <Link
              href={`/${lang}#opportunities`}
              className="btn-champagne rounded-full px-6 py-3.5 font-medium transition-[filter] hover:brightness-105"
            >
              {t.hero.ctaPrimary}
            </Link>
            <Link
              href={`/${lang}#contacts`}
              className="rounded-full bg-white/10 px-6 py-3.5 font-medium text-white shadow-[inset_0_1px_0_0_rgb(255_255_255/0.35)] ring-1 ring-white/45 backdrop-blur-md transition-colors hover:bg-white/20"
            >
              {t.hero.ctaSecondary}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
