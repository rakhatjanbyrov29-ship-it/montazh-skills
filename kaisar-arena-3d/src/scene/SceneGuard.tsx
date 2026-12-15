import { Component, type ReactNode } from "react";
import { store, useStore } from "../lib/store";

/** Есть ли в браузере WebGL (без него 3D-сцену не нарисовать). */
export function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") || c.getContext("webgl")) as WebGLRenderingContext | null;
    // пробный контекст сразу освобождаем: на телефонах число 3D-контекстов ограничено
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!gl;
  } catch {
    return false;
  }
}

const TEXT = {
  kk: { title: "3D-көрініс ашылмады", body: "Браузер 3D графиканы (WebGL) іске қоса алмады. Бет пен билеттер жұмыс істейді.", retry: "Қайта көру" },
  ru: { title: "3D-вид не открылся", body: "Браузер не смог запустить 3D-графику (WebGL). Страница и билеты работают.", retry: "Повторить" },
  en: { title: "3D view could not start", body: "The browser could not start 3D graphics (WebGL). The page and tickets still work.", retry: "Retry" },
};

function Fallback({ onRetry }: { onRetry: () => void }) {
  const t = TEXT[store.get().lang] ?? TEXT.ru;
  return (
    <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: "radial-gradient(ellipse at 50% 40%, #2a2218, #0b0c0f 70%)", color: "#f3efe4", textAlign: "center", padding: 24 }}>
      <div style={{ maxWidth: 420 }}>
        <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>{t.title}</div>
        <div style={{ fontSize: 14, opacity: 0.8, marginBottom: 16 }}>{t.body}</div>
        <button type="button" onClick={onRetry} style={{ padding: "10px 18px", borderRadius: 10, border: 0, background: "#d71920", color: "#fff", fontWeight: 700 }}>
          {t.retry}
        </button>
      </div>
    </div>
  );
}

/**
 * Защита сцены: любая ошибка 3D (нет WebGL, сбой загрузки, шейдера) не роняет всю страницу —
 * интерфейс остаётся, вместо сцены показывается понятное сообщение.
 */
export class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean; key: number }> {
  state = { failed: !hasWebGL(), key: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("3D-сцена остановлена:", e);
    store.set({ ready: true });
  }
  componentDidMount() {
    if (this.state.failed) store.set({ ready: true });
  }
  retry = () => {
    store.set({ glLost: 0, ready: false });
    this.setState((s) => ({ failed: !hasWebGL(), key: s.key + 1 }));
  };
  render() {
    if (this.state.failed) return <Fallback onRetry={this.retry} />;
    return (
      <LostGuard onRetry={this.retry}>
        <div key={this.state.key} style={{ position: "absolute", inset: 0 }}>{this.props.children}</div>
      </LostGuard>
    );
  }
}

/**
 * Если браузер дважды отключил 3D (не хватило памяти видеокарты), вместо чёрного полотна
 * показываем понятное сообщение с кнопкой «Повторить». Первый раз сцена сама перезапускается в лёгком качестве.
 */
function LostGuard({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  const lost = useStore((s) => s.glLost);
  if (lost >= 2) return <Fallback onRetry={onRetry} />;
  return <>{children}</>;
}
