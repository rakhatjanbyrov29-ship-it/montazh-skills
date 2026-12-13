"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { sidebar } from "@/lib/admin/resources";
import { cn } from "@/lib/utils";

export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Админ мәзірі" className="px-3 pb-4">
      <ul className="flex gap-1 overflow-x-auto lg:grid lg:overflow-visible">
        {sidebar.map((s) => {
          const active = s.href === "/admin" ? path === "/admin" : path.startsWith(s.href);
          return (
            <li key={s.href} className="shrink-0">
              <Link
                href={s.href}
                aria-current={active ? "page" : undefined}
                className={cn("block rounded-lg px-3 py-2 text-sm whitespace-nowrap hover:bg-paper-2", active && "bg-ink text-paper hover:bg-ink")}
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
