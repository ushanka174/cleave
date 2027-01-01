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
    <aside
      aria-label="Primary navigation"
      className="hidden w-48 shrink-0 border-r border-surface-line bg-surface-0 p-2.5 lg:block"
    >
      <nav className="space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const active = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`type-meta block rounded-md px-3 py-2 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active
                  ? "border-l-2 border-accent bg-surface-2 text-white"
                  : "border-l-2 border-transparent text-zinc-300 hover:bg-surface-1 hover:text-white"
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
