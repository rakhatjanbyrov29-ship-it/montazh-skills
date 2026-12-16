/**
 * Автоматический выбор качества графики при первом запуске.
 * Учитываются: видеокарта (по названию), объём памяти, число ядер, тип экрана, режим экономии трафика.
 * Затем качество подстраивается по реальной частоте кадров (PerformanceMonitor в StadiumScene),
 * а найденный уровень запоминается для этого устройства — при следующем визите сразу нужный.
 */
export type Quality = "high" | "medium" | "low";
const ORDER: Quality[] = ["low", "medium", "high"];
const KEY = "kaisar-arena-quality";

export interface QualityGuess {
  quality: Quality;
  max: Quality;
  gpu: string;
  reason: string;
}

function gpuName(): { name: string; maxTex: number } {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    if (!gl) return { name: "", maxTex: 0 };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    // пробный контекст сразу освобождаем: на телефонах число 3D-контекстов ограничено
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { name, maxTex };
  } catch {
    return { name: "", maxTex: 0 };
  }
}

const min = (a: Quality, b: Quality) => (ORDER.indexOf(a) <= ORDER.indexOf(b) ? a : b);

export function guessQuality(): QualityGuess {
  const url = new URLSearchParams(location.search).get("q");
  const { name, maxTex } = gpuName();
  if (url === "high" || url === "medium" || url === "low") return { quality: url, max: url, gpu: name, reason: "задано в адресе" };

  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const mem = nav.deviceMemory ?? 0; // Chrome/Android; Safari не сообщает
  const cores = nav.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const g = name.toLowerCase();

  let max: Quality = "high";
  let q: Quality;
  let reason: string;
  if (/swiftshader|llvmpipe|software|basic render/.test(g) || (maxTex && maxTex < 4096)) {
    max = "low";
    q = "low";
    reason = "программная графика или слабая видеокарта";
  } else if (/mali-(4|t[0-7])|adreno \(tm\) ([2-5]\d\d)\b|powervr (sgx|rogue ge)|videocore/.test(g)) {
    max = "medium";
    q = "low";
    reason = "старая мобильная видеокарта";
  } else if (coarse || small) {
    max = cores >= 8 && (mem === 0 || mem >= 6) ? "high" : "medium";
    q = (cores >= 8 && (mem === 0 || mem >= 4)) || /apple gpu/.test(g) ? "medium" : "low";
    reason = "телефон или планшет";
  } else if (/intel.*(hd|uhd) graphics|intel\(r\) (hd|uhd)|mesa intel/.test(g) && !/iris|arc/.test(g)) {
    q = "medium";
    reason = "встроенная графика Intel";
  } else {
    q = "high";
    reason = "компьютер";
  }
  if (mem && mem < 4) {
    max = min(max, "medium");
    q = "low";
    reason += ", мало памяти";
  }
  if (nav.connection?.saveData) {
    max = min(max, "medium");
    q = "low";
    reason += ", экономия трафика";
  }
  // что выяснили в прошлый раз по реальной частоте кадров на этом же устройстве
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null") as { q: Quality; gpu: string } | null;
    if (s && s.gpu === name && ORDER.includes(s.q)) {
      q = min(s.q, max);
      reason += ", запомнено с прошлого визита";
    }
  } catch {
    /* приватный режим */
  }
  return { quality: q, max, gpu: name, reason };
}

/** Запомнить качество, на котором устройство держит плавную картинку. */
export function rememberQuality(q: Quality, gpu: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ q, gpu }));
  } catch {
    /* приватный режим */
  }
}
