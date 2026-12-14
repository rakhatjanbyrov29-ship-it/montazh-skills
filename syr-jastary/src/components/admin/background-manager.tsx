"use client";

import { useActionState, useTransition } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import {
  addBackgroundPhotos,
  moveBackgroundPhoto,
  removeBackgroundPhoto,
  replaceBackgroundPhoto,
  type ActionState,
} from "@/app/admin/actions";
import type { BgPhoto } from "@/lib/admin/background";
import { MAX_BG_PHOTOS } from "@/lib/admin/background";
import { Alert, btnGhost, btnPrimary, inputCls } from "./ui";

function ReplaceForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(replaceBackgroundPhoto.bind(null, id), {} as ActionState);
  return (
    <form action={action} className="grid gap-2">
      <label className="text-xs font-medium">
        Ауыстыру
        <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/avif" required className="mt-1 block w-full text-xs font-normal" />
      </label>
      <button type="submit" disabled={pending} className={`${btnGhost} px-3 py-1.5 text-xs`}>
        {pending ? "Жүктелуде…" : "Ауыстыру"}
      </button>
      {state.error && <Alert>{state.error}</Alert>}
    </form>
  );
}

function Row({ photo, index, total }: { photo: BgPhoto; index: number; total: number }) {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionState>) =>
    start(async () => {
      const r = await fn();
      if (r.error) window.alert(r.error);
    });
  return (
    <li className="grid gap-4 rounded-xl bg-card p-3 ring-1 ring-line sm:grid-cols-[9rem_1fr_auto] sm:items-center" aria-busy={pending}>
      {/* eslint-disable-next-line @next/next/no-img-element -- админде алдын ала қарау, кез келген сілтеме */}
      <img src={photo.url} alt={`Фондық сурет ${index + 1}`} className="aspect-[4/3] w-full rounded-lg object-cover sm:w-36" loading="lazy" />
      <div className="min-w-0 text-sm">
        <p className="font-medium">№ {index + 1}</p>
        <p className="truncate text-xs text-ink-soft">{photo.url}</p>
        <div className="mt-3 max-w-xs">
          <ReplaceForm id={photo.id} />
        </div>
      </div>
      <div className="flex gap-2 sm:flex-col">
        <button type="button" disabled={pending || index === 0} onClick={() => run(() => moveBackgroundPhoto(photo.id, -1))} className={`${btnGhost} px-3`} aria-label="Жоғары жылжыту">
          <ArrowUp className="size-4" aria-hidden />
        </button>
        <button type="button" disabled={pending || index === total - 1} onClick={() => run(() => moveBackgroundPhoto(photo.id, 1))} className={`${btnGhost} px-3`} aria-label="Төмен жылжыту">
          <ArrowDown className="size-4" aria-hidden />
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => window.confirm("Суретті фоннан алып тастау керек пе?") && run(() => removeBackgroundPhoto(photo.id))}
          className={`${btnGhost} px-3 text-destructive`}
          aria-label="Өшіру"
        >
          <Trash2 className="size-4" aria-hidden />
        </button>
      </div>
    </li>
  );
}

export function BackgroundManager({ photos }: { photos: BgPhoto[] }) {
  const [state, action, pending] = useActionState(addBackgroundPhotos, {} as ActionState);
  return (
    <div className="grid max-w-3xl gap-6">
      {photos.length === 0 ? (
        <Alert tone="warn">
          Әзірге сурет қосылмаған. Сайтта медиатекадағы жарияланған фотолар, олар жоқ болса орталық ғимаратының суреті көрсетіледі.
        </Alert>
      ) : (
        <ol className="grid gap-3">
          {photos.map((p, i) => (
            <Row key={p.id} photo={p} index={i} total={photos.length} />
          ))}
        </ol>
      )}

      <form action={action} className="grid gap-4 rounded-xl p-4 ring-1 ring-line">
        <p className="font-medium">Сурет қосу</p>
        <label className="text-sm font-medium">
          Файлдар (бірнешеуін таңдауға болады)
          <input type="file" name="files" multiple accept="image/jpeg,image/png,image/webp,image/avif" className="mt-2 block text-sm font-normal" />
        </label>
        <label className="text-sm font-medium">
          Немесе сілтеме
          <input name="url" placeholder="/img/building.webp немесе https://…" className={inputCls} />
          <span className="mt-1 block text-xs font-normal text-ink-soft">Тек орталықтың өз суреттері: ғимарат, іс-шаралар, волонтерлер, жастар. Ұсынылатын өлшем: 1600 px, 10 МБ-қа дейін.</span>
        </label>
        {state.error && <Alert>{state.error}</Alert>}
        {state.ok && <Alert tone="ok">Сақталды.</Alert>}
        <div>
          <button type="submit" disabled={pending || photos.length >= MAX_BG_PHOTOS} className={btnPrimary}>
            {pending ? "Жүктелуде…" : "Қосу"}
          </button>
          <span className="ml-3 text-xs text-ink-soft">
            {photos.length} / {MAX_BG_PHOTOS}
          </span>
        </div>
      </form>
    </div>
  );
}
