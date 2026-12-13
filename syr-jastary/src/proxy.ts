import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const locales = ["kz", "ru"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Админ-панель: Supabase сессиясын жаңарту
  if (pathname.startsWith("/admin")) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    let response = NextResponse.next({ request });
    if (!url || !key) return response;
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    await supabase.auth.getUser();
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }

  // Жария бөлім: тілсіз сілтемені тілдік нұсқаға бағыттау
  const hasLocale = locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (hasLocale) return NextResponse.next();

  const preferred = request.cookies.get("lang")?.value;
  const accept = request.headers.get("accept-language") ?? "";
  const lang = preferred && locales.includes(preferred) ? preferred : /^ru\b/i.test(accept) ? "ru" : "kz";
  const target = request.nextUrl.clone();
  target.pathname = `/${lang}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(target);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|img|favicon.ico|robots.txt|sitemap.xml|.*\\.[a-z0-9]+$).*)"],
};
