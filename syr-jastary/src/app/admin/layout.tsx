import type { Metadata } from "next";
import "../globals.css";
import { Providers } from "@/components/site/providers";

export const metadata: Metadata = { title: "Әкімшілік панель — Сыр жастары", robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kk" suppressHydrationWarning>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
