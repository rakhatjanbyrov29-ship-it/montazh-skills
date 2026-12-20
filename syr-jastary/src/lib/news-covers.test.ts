import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NEWS_CATEGORIES, NEWS_COVERS, coverFor, coverVariant } from "./news-filters";

const pub = join(process.cwd(), "public");

describe("тақырыптық мұқабалар", () => {
  it("әр санатқа бар файл береді", () => {
    for (const c of NEWS_CATEGORIES) expect(existsSync(join(pub, coverFor(c))), c).toBe(true);
  });
  it("негізгі бес бағытқа жеке мұқаба", () => {
    expect(coverFor("sport")).toBe("/img/news-covers/sport.svg");
    expect(coverFor("education")).toBe("/img/news-covers/education.svg");
    expect(coverFor("volunteer")).toBe("/img/news-covers/volunteer.svg");
    expect(coverFor("culture")).toBe("/img/news-covers/culture.svg");
    expect(coverFor("policy")).toBe("/img/news-covers/policy.svg");
    expect(new Set(["sport", "education", "volunteer", "culture", "policy"].map((c) => coverFor(c as never))).size).toBe(5);
  });
  it("белгісіз санатқа жалпы мұқаба", () => {
    expect(coverFor(null)).toBe("/img/news-covers/general.svg");
    expect(coverFor(undefined)).toBe("/img/news-covers/general.svg");
    expect(coverFor("other")).toBe("/img/news-covers/general.svg");
  });
  it("мұқабалар 16:9, жеңіл және сыртқы сілтемесіз", () => {
    for (const name of NEWS_COVERS) {
      const svg = readFileSync(join(pub, "img/news-covers", `${name}.svg`), "utf8");
      expect(svg, name).toContain('viewBox="0 0 1600 900"');
      expect(svg.length, name).toBeLessThan(8_000);
      expect(svg, name).not.toMatch(/(href|src)="https?:/);
      expect(svg, name).not.toContain("<script");
    }
  });
});

describe("мұқаба нұсқасы", () => {
  it("тұрақты және 0–3 аралығында", () => {
    expect(coverVariant("x-abc")).toBe(coverVariant("x-abc"));
    const seen = new Set(Array.from({ length: 40 }, (_, i) => coverVariant(`x-${i}`)));
    expect([...seen].every((v) => v >= 0 && v <= 3)).toBe(true);
    expect(seen.size).toBe(4);
  });
});
