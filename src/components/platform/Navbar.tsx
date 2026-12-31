"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface Me {
  id: string;
  username: string;
}

const LINKS = [
  { href: "/discover", label: "Discover" },
  { href: "/friends", label: "Friends" },
  { href: "/avatar", label: "Avatar" },
  { href: "/studio/new", label: "Create" },
];

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [me, setMe] = useState<Me | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setMe(d?.user ?? null))
      .catch(() => setMe(null));
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    setMenuOpen(false);
    router.push(q ? `/discover?q=${encodeURIComponent(q)}` : "/discover");
  };

  const handleLogout = async () => {
    await fetch("/api/logout", { method: "POST" });
    setMe(null);
    setMenuOpen(false);
    window.dispatchEvent(new Event("cleave:auth-changed"));
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-surface-line bg-surface-0/90 backdrop-blur-md">
      <div className="flex h-12 items-center justify-between gap-3 px-3 sm:px-4">
        <div className="flex items-center gap-5">
          <Link
            href="/discover"
            className="flex shrink-0 items-center gap-2 font-display text-sm font-semibold tracking-tight text-white"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/assets/cleave-logo.png"
              alt="Cleave"
              className="h-6 w-6 rounded-md border border-white/10"
            />
            <span>Cleave</span>
          </Link>

          <nav className="hidden items-center gap-0.5 md:flex">
            {LINKS.map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-surface-2 text-white"
                      : "text-zinc-400 hover:bg-surface-2/70 hover:text-zinc-100"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <form onSubmit={handleSearch} className="hidden max-w-xs flex-1 sm:block">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search worlds..."
            aria-label="Search worlds"
            className="h-8 w-full rounded-md border border-surface-line bg-surface-1 px-3 text-xs text-zinc-100 placeholder-zinc-500 transition-colors focus:border-zinc-500"
          />
        </form>

        <div className="flex items-center gap-2">
          {me ? (
            <>
              <span className="hidden text-xs font-medium text-zinc-300 sm:inline">
                {me.username}
              </span>
              <button
                onClick={handleLogout}
                className="hidden rounded-md border border-surface-line bg-surface-1 px-2.5 py-1 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-600 hover:text-white sm:inline-flex"
              >
                Log out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-md bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              Log in
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-surface-line bg-surface-1 text-zinc-300 hover:text-white md:hidden"
          >
            {menuOpen ? (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile slide-down drawer */}
      {menuOpen && (
        <div className="space-y-3 border-t border-surface-line bg-surface-0 px-3 py-3 md:hidden">
          <form onSubmit={handleSearch} className="sm:hidden">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search worlds..."
              aria-label="Search worlds"
              className="h-9 w-full rounded-md border border-surface-line bg-surface-1 px-3 text-sm text-zinc-100 placeholder-zinc-500"
            />
          </form>

          <div className="grid grid-cols-2 gap-1.5">
            {LINKS.map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`rounded-md border px-3 py-2 text-sm font-medium ${
                    active
                      ? "border-zinc-600 bg-surface-2 text-white"
                      : "border-surface-line bg-surface-1 text-zinc-300"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {me && (
            <div className="flex items-center justify-between border-t border-surface-line pt-2.5">
              <span className="text-xs font-medium text-zinc-300">{me.username}</span>
              <button
                onClick={handleLogout}
                className="rounded-md border border-surface-line bg-surface-1 px-2.5 py-1 text-xs text-zinc-300 hover:text-white"
              >
                Log out
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
