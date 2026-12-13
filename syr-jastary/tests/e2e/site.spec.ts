import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Бұл тесттер Supabase кілттерінсіз құрастырылған сайтқа арналған:
// мазмұн ресми мәтіннен алынады, онлайн өтініштер өшірулі деп көрсетілуі тиіс.

test("түбір мекенжай қазақ тіліне бағытталады", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/kz$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "kk");
});

test("орыс тілді браузер /ru-ға бағытталады", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "ru-RU", extraHTTPHeaders: { "accept-language": "ru-RU,ru;q=0.9" } });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3200/");
  await expect(page).toHaveURL(/\/ru$/);
  await ctx.close();
});

test("басты бет: ұран, мәтін, басшылық дұрыс", async ({ page }) => {
  await page.goto("/kz");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("СЫР ЖАСТАРЫ —");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("МҮМКІНДІКТЕР МЕКЕНІ");
  await expect(page.getByText("Жаңа идеялар. Жаңа мүмкіндіктер. Жарқын болашақ.")).toBeVisible();
  await expect(page.getByText(/^Облыстық жастар ресурстық орталығы — өңір жастарының әлеуетін/)).toBeVisible();

  // Әр адамның аты өз суретімен (alt пен файл аты) сәйкес
  const pairs: [string, string][] = [
    ["Руслан Құрманов", "ruslan-kurmanov"],
    ["Амануллаева Тоғжан", "togzhan-amanullaeva"],
    ["Әли Кеңесұлы", "ali-kenesuly"],
    ["Алихан Нәлібаев", "alikhan-nalibaev"],
  ];
  for (const [name, file] of pairs) {
    const img = page.locator(`img[alt^="${name}"]`);
    await expect(img).toHaveCount(1);
    await expect(img).toHaveAttribute("src", new RegExp(file));
  }
  await expect(page.getByText("Мониторинг және талдау бөлімі")).toBeVisible();
});

test("ойдан шығарылған мазмұн жоқ: статистика жасырын, AI өшірулі", async ({ page }) => {
  await page.goto("/kz");
  await expect(page.locator("#stats")).toHaveCount(0);
  await expect(page.getByText(/Әзірге қосылмаған/)).toBeVisible();
  await expect(page.getByPlaceholder("Сұрағыңызды жазыңыз")).toHaveCount(0);
  await expect(page.getByText("Жаңалықтар жақында жарияланады.")).toBeVisible();
  // Расталған жалғыз байланыс
  await expect(page.locator('a[href="https://instagram.com/syr_jastary"]').first()).toBeVisible();
  // Онлайн өтініш қосылмағаны ашық айтылады
  await expect(page.locator("#contacts").getByText(/Онлайн өтініш қабылдау әлі қосылмаған/)).toBeVisible();
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
});

test("басшыға өтініш терезесі ашылады және жабылады", async ({ page }) => {
  await page.goto("/kz");
  await page.getByRole("button", { name: "Басшыға өтініш жолдау" }).click();
  const dialog = page.getByRole("dialog", { name: "Басшыға өтініш" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("карта: аумақты таңдау", async ({ page }) => {
  await page.goto("/kz");
  await page.locator("#territories").getByRole("button", { name: "Арал ауданы" }).first().click();
  await expect(page.locator("#territories").getByRole("heading", { name: "Арал ауданы" })).toBeVisible();
  await expect(page.getByText("Бұл аумақтың байланыс деректері әлі қосылмаған.")).toBeVisible();
  // SVG аумағын пернетақтамен таңдау
  const svgShieli = page.locator('path[aria-label="Шиелі ауданы"]');
  await svgShieli.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#territories").getByRole("heading", { name: "Шиелі ауданы" })).toBeVisible();
});

test("күнтізбе айды ауыстырады", async ({ page }) => {
  await page.goto("/kz/events");
  const label = page.locator("#events p[aria-live]");
  const before = await label.textContent();
  await page.getByRole("button", { name: "Келесі ай" }).click();
  await expect(label).not.toHaveText(before ?? "");
});

test("тіл ауыстыру /kz → /ru", async ({ page, isMobile }) => {
  await page.goto("/kz");
  await page.getByRole("link", { name: /РУС/ }).click();
  await expect(page).toHaveURL(/\/ru$/);
  await expect(page.getByRole("heading", { name: "Руководство" })).toBeVisible();
  void isMobile;
});

test("қараңғы тақырып қосылады", async ({ page }) => {
  await page.goto("/kz");
  await page.getByRole("button", { name: "Қараңғы тақырып" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("мобильді мәзір", async ({ page, isMobile }) => {
  test.skip(!isMobile, "тек мобильді");
  await page.goto("/kz");
  await page.getByRole("button", { name: "Мәзір" }).click();
  const nav = page.locator("#mobile-nav");
  await expect(nav).toBeVisible();
  await nav.getByRole("link", { name: "Жаңалықтар" }).click();
  await expect(page).toHaveURL(/\/kz\/news$/);
});

test("мүмкіндік санаты беті", async ({ page }) => {
  await page.goto("/kz");
  await page.getByRole("link", { name: /Гранттар мен байқаулар/ }).click();
  await expect(page).toHaveURL(/\/kz\/opportunities\/grants$/);
  await expect(page.getByRole("heading", { level: 2, name: "Гранттар мен байқаулар" })).toBeVisible();
});

test("белгісіз бет 404", async ({ page }) => {
  const r = await page.goto("/kz/news/joq-zhanalyk");
  expect(r?.status()).toBe(404);
  const r2 = await page.goto("/en");
  expect(r2?.status()).toBe(404);
});

test("админ: база қосылмаса баптау беті көрсетіледі", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/setup$/);
  await expect(page.getByRole("heading", { name: "Деректер базасы қосылмаған" })).toBeVisible();
});

test("AI маршруты кілтсіз 503 қайтарады", async ({ request }) => {
  const r = await request.post("/api/ai", { data: { q: "Сәлем", lang: "kz" } });
  expect(r.status()).toBe(503);
});

for (const path of ["/kz", "/ru", "/kz/events", "/kz/opportunities/career"]) {
  for (const scheme of ["light", "dark"] as const) {
    test(`қолжетімділік (axe, WCAG 2.2 AA): ${path} ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`)).toEqual([]);
    });
  }
}
