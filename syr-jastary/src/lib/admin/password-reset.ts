export const MIN_PASSWORD_LENGTH = 8;

/** Сілтемедегі қатені оқу (?error_code=… немесе #error_code=…). */
export function linkError(href: string): string | null {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ""));
  return url.searchParams.get("error_code") ?? hash.get("error_code") ?? url.searchParams.get("error") ?? hash.get("error");
}

/** Жаңа құпиясөзді тексеру. Қате болса — хабарлама, дұрыс болса — null. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Құпиясөз кемінде ${MIN_PASSWORD_LENGTH} таңбадан тұруы керек.`;
  if (password !== confirm) return "Құпиясөздер сәйкес келмейді.";
  return null;
}
