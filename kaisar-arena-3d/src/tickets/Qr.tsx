import { useMemo } from "react";
import qrcode from "qrcode-generator";

/** Тестовый QR-код (SVG, без загрузки из сети). */
export function Qr({ text, size = 132, label }: { text: string; size?: number; label: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { n, d };
  }, [text]);
  const m = 3;
  return (
    <svg className="qr" viewBox={`${-m} ${-m} ${n + 2 * m} ${n + 2 * m}`} width={size} height={size} shapeRendering="crispEdges" role="img" aria-label={label}>
      <rect x={-m} y={-m} width={n + 2 * m} height={n + 2 * m} fill="#fff" />
      <path d={d} fill="#111" />
    </svg>
  );
}
