"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface Me {
  id: string;
  username: string;
}

export function Navbar() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMe(d?.user ?? null))
      .catch(() => setMe(null));
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  const handleLogout = async () => {
    await fetch("/api/logout", { method: "POST" });
    setMe(null);
    window.dispatchEvent(new Event("cleave:auth-changed"));
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-4 border-b border-surface-line bg-surface-1 px-4">
      <div className="flex items-center gap-6">
        <Link href="/discover" className="flex items-center gap-2 font-display text-base font-bold tracking-tight text-white">
          <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-zinc-100 text-xs font-black text-surface-0">
            C
          </span>
          Cleave
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          <Link href="/discover" className="rounded px-2.5 py-1 text-sm text-zinc-300 transition-colors hover:bg-surface-2 hover:text-white">
            Discover
          </Link>
          <Link href="/avatar" className="rounded px-2.5 py-1 text-sm text-zinc-300 transition-colors hover:bg-surface-2 hover:text-white">
            Avatar
          </Link>
          <Link href="/friends" className="rounded px-2.5 py-1 text-sm text-zinc-300 transition-colors hover:bg-surface-2 hover:text-white">
            Friends
          </Link>
          <Link href="/studio/new" className="rounded px-2.5 py-1 text-sm text-zinc-300 transition-colors hover:bg-surface-2 hover:text-white">
            Create
          </Link>
        </nav>
      </div>

      <form onSubmit={handleSearch} className="max-w-sm flex-1">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search worlds"
          aria-label="Search worlds"
          className="h-8 w-full rounded bg-surface-0 px-3 text-sm text-zinc-100 placeholder-zinc-500 border border-surface-line focus:border-zinc-400"
        />
      </form>

      <div className="flex items-center gap-2">
        {me ? (
          <>
            <span className="hidden text-sm font-medium text-zinc-200 sm:inline">
              {me.username}
            </span>
            <button
              onClick={handleLogout}
              className="rounded border border-surface-line px-2.5 py-1 text-xs text-zinc-300 transition-colors hover:bg-surface-2 hover:text-white"
            >
              Log out
            </button>
          </>
        ) : (
          <Link
            href="/login"
            className="rounded bg-zinc-100 px-3 py-1 text-xs font-semibold text-surface-0 transition-colors hover:bg-white"
          >
            Log in
          </Link>
        )}
      </div>
    </header>
  );
}
