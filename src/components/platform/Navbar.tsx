"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#2e323b] bg-[#1a1c21]/95 px-4 backdrop-blur">
      <div className="flex items-center gap-6">
        <Link href="/discover" className="flex items-center gap-2 font-black tracking-tight text-white">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white text-sm font-black text-black">
            C
          </span>
          <span className="text-lg">Cleave</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <Link href="/discover" className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-[#23262d]">
            Discover
          </Link>
          <Link href="/friends" className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-[#23262d]">
            Friends
          </Link>
          <Link href="/studio/new" className="rounded-md px-3 py-1.5 text-sm font-medium text-zinc-200 hover:bg-[#23262d]">
            Create
          </Link>
        </nav>
      </div>

      <form onSubmit={handleSearch} className="flex max-w-md flex-1 items-center">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search experiences..."
          className="w-full rounded-full bg-[#121316] px-4 py-1.5 text-sm text-zinc-100 placeholder-zinc-500 ring-1 ring-[#2e323b] focus:outline-none focus:ring-zinc-400"
        />
      </form>

      <div className="flex items-center gap-3">
        <Link
          href="/friends"
          className="rounded-md bg-[#23262d] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#2e323b] md:hidden"
        >
          Friends
        </Link>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-700 text-xs font-bold text-white">
          U
        </div>
      </div>
    </header>
  );
}
