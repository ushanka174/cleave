"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV_ITEMS = [
  { href: "/discover", label: "Home" },
  { href: "/discover?sort=trending", label: "Discover" },
  { href: "/friends", label: "Friends" },
  { href: "/studio/new", label: "Studio" },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="hidden w-52 shrink-0 border-r border-[#2e323b] bg-[#1a1c21] p-3 lg:block">
      <nav className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href.split("?")[0];
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex items-center rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-[#23262d] text-white"
                  : "text-zinc-400 hover:bg-[#23262d]/60 hover:text-zinc-100"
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
