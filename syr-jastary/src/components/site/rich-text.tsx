/** Қарапайым мәтін: бос жолмен бөлінген абзацтар. HTML енгізілмейді (XSS қаупі жоқ). */
export function RichText({ text, className }: { text: string | null | undefined; className?: string }) {
  if (!text) return null;
  return (
    <div className={className}>
      {text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p, i) => (
          <p key={i} className="mt-5 first:mt-0 whitespace-pre-line">
            {p}
          </p>
        ))}
    </div>
  );
}
