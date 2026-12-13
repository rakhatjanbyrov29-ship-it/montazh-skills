import { NextResponse } from "next/server";
import { z } from "zod";
import { isAiEnabled } from "@/lib/data";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ q: z.string().trim().min(2).max(600), lang: z.enum(["kz", "ru"]) });

/**
 * SYR AI серверлік маршруты.
 * AI_API_KEY (Anthropic) серверде ғана сақталады. Кілт жоқ немесе админ өшірсе — 503.
 * Ескерту: бұл маршрут нақты кілтпен әлі тексерілмеген; іске қосар алдында тексеріңіз.
 */
export async function POST(req: Request) {
  if (!(await isAiEnabled())) {
    return NextResponse.json({ error: "ai_disabled" }, { status: 503 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { q, lang } = parsed.data;

  const system =
    lang === "ru"
      ? "Ты помощник Областного молодёжного ресурсного центра Кызылординской области. Отвечай кратко по-русски. Если не знаешь точного ответа, честно скажи об этом и посоветуй обратиться в центр через Instagram @syr_jastary. Не выдумывай факты, контакты и даты."
      : "Сен Қызылорда облыстық жастар ресурстық орталығының көмекшісісің. Қазақ тілінде қысқа жауап бер. Нақты жауапты білмесең, оны ашық айт және орталыққа Instagram @syr_jastary арқылы жазуға кеңес бер. Деректерді, байланыстарды, күндерді ойдан шығарма.";

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.AI_API_KEY!,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "claude-haiku-5-5",
      max_tokens: 600,
      system,
      messages: [{ role: "user", content: q }],
    }),
  });
  if (!res.ok) {
    console.error("[ai]", res.status);
    return NextResponse.json({ error: "upstream" }, { status: 502 });
  }
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const answer = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
  return NextResponse.json({ answer });
}
