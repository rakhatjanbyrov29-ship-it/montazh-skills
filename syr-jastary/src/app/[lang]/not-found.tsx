import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-32 text-center">
      <h1 className="text-4xl font-bold">Бет табылмады</h1>
      <p lang="ru" className="mt-2 text-xl text-ink-soft">Страница не найдена</p>
      <p className="mt-6">
        <Link href="/kz" className="underline">
          Басты бет
        </Link>
        {"  /  "}
        <Link href="/ru" className="underline">
          Главная
        </Link>
      </p>
    </div>
  );
}
