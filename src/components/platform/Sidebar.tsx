"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/discover", label: "Discover" },
  { href: "/friends", label: "Friends" },
  { href: "/avatar", label: "Avatar" },
  { href: "/studio/new", label: "Studio" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-44 shrink-0 border-r border-surface-line bg-surface-0 p-2.5 lg:block">
      <nav className="space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-surface-2 text-white"
                  : "text-zinc-400 hover:bg-surface-1 hover:text-zinc-100"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
