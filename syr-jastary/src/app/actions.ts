"use server";

import { z } from "zod";
import { createPublicClient } from "@/lib/supabase/server";
import { districtIds } from "@/lib/i18n";

export type FormState = { status: "idle" | "ok" | "invalid" | "unavailable" | "failed"; fields?: string[] };

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

const applicationSchema = z
  .object({
    kind: z.enum(["head", "feedback", "consult"]),
    full_name: z.string().trim().min(2).max(120),
    phone: optionalText(32),
    email: z
      .string()
      .trim()
      .max(160)
      .transform((v) => (v === "" ? null : v))
      .pipe(z.email().nullable()),
    message: z.string().trim().min(5).max(4000),
    district_id: z.enum(districtIds).nullable().optional(),
    lang: z.enum(["kz", "ru"]),
    consent: z.literal(true),
  })
  .refine((d) => d.phone || d.email, { path: ["phone"] });

function read(form: FormData, key: string) {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}

/** Спам-боттарға арналған жасырын өріс және тым жылдам жіберу тексерісі */
function looksLikeBot(form: FormData) {
  if (read(form, "website")) return true;
  const started = Number(read(form, "started"));
  return Number.isFinite(started) && started > 0 && Date.now() - started < 2500;
}

export async function submitApplication(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = createPublicClient();
  if (!sb) return { status: "unavailable" };
  if (looksLikeBot(form)) return { status: "ok" };

  const parsed = applicationSchema.safeParse({
    kind: read(form, "kind"),
    full_name: read(form, "full_name"),
    phone: read(form, "phone"),
    email: read(form, "email"),
    message: read(form, "message"),
    district_id: read(form, "district_id") || null,
    lang: read(form, "lang") === "ru" ? "ru" : "kz",
    consent: form.get("consent") === "on",
  });
  if (!parsed.success) {
    return { status: "invalid", fields: parsed.error.issues.map((i) => String(i.path[0])) };
  }
  const { error } = await sb.from("applications").insert(parsed.data);
  if (error) {
    console.error("[applications]", error.message);
    return { status: "failed" };
  }
  return { status: "ok" };
}

const registrationSchema = z.object({
  event_id: z.uuid(),
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(5).max(32),
  email: z
    .string()
    .trim()
    .max(160)
    .transform((v) => (v === "" ? null : v))
    .pipe(z.email().nullable()),
  age: z.coerce.number().int().min(10).max(100).nullable(),
  district_id: z.enum(districtIds).nullable(),
  consent: z.literal(true),
});

export async function registerForEvent(_prev: FormState, form: FormData): Promise<FormState> {
  const sb = createPublicClient();
  if (!sb) return { status: "unavailable" };
  if (looksLikeBot(form)) return { status: "ok" };

  const parsed = registrationSchema.safeParse({
    event_id: read(form, "event_id"),
    full_name: read(form, "full_name"),
    phone: read(form, "phone"),
    email: read(form, "email"),
    age: read(form, "age") || null,
    district_id: read(form, "district_id") || null,
    consent: form.get("consent") === "on",
  });
  if (!parsed.success) {
    return { status: "invalid", fields: parsed.error.issues.map((i) => String(i.path[0])) };
  }
  const { error } = await sb.from("event_registrations").insert(parsed.data);
  if (error) {
    console.error("[registrations]", error.message);
    return { status: "failed" };
  }
  return { status: "ok" };
}
