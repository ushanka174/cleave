"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AvatarHeadIcon } from "@/components/platform/AvatarHeadIcon";
import type { AvatarSkin } from "@/engine/playerRig";

interface Me {
  id: string;
  username: string;
}

type SearchScope = "worlds" | "creators" | "friends";

const MOBILE_LINKS = [
  { href: "/discover", label: "Discover" },
  { href: "/friends", label: "Friends" },
  { href: "/avatar", label: "Avatar" },
  { href: "/studio/new", label: "Studio" },
];

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("worlds");
  const [me, setMe] = useState<Me | null>(null);
  const [mySkin, setMySkin] = useState<Partial<AvatarSkin> | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const loadMe = () => {
      fetch("/api/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          setMe(d?.user ?? null);
          if (d?.user) {
            fetch("/api/skin")
              .then((sr) => (sr.ok ? sr.json() : null))
              .then((sd) => setMySkin(sd?.skin ?? null))
              .catch(() => {});
          } else {
            setMySkin(null);
          }
        })
        .catch(() => setMe(null));
    };
    loadMe();
    window.addEventListener("cleave:auth-changed", loadMe);
    window.addEventListener("cleave:skin-changed", loadMe);
    return () => {
      window.removeEventListener("cleave:auth-changed", loadMe);
      window.removeEventListener("cleave:skin-changed", loadMe);
    };
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    setMenuOpen(false);
    if (scope === "friends") {
      router.push(q ? `/friends?q=${encodeURIComponent(q)}` : "/friends");
      return;
    }
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (scope !== "worlds") params.set("scope", scope);
    const qs = params.toString();
    router.push(qs ? `/discover?${qs}` : "/discover");
  };

  const handleLogout = async () => {
    await fetch("/api/logout", { method: "POST" });
    setMe(null);
    setMenuOpen(false);
    window.dispatchEvent(new Event("cleave:auth-changed"));
    router.refresh();
  };

  const placeholder =
    scope === "worlds"
      ? "Search worlds..."
      : scope === "creators"
        ? "Search creators..."
        : "Search friends...";

  return (
    <header className="sticky top-0 z-30 border-b border-surface-line bg-surface-0/95 backdrop-blur-md">
      <div className="flex h-12 items-center justify-between gap-3 px-3 sm:px-4">
        <Link
          href="/discover"
          className="flex shrink-0 items-center gap-2 rounded-md font-display text-sm font-semibold tracking-tight text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/cleave-logo.png"
            alt="Cleave"
            className="h-6 w-6 rounded-md border border-white/10"
          />
          <span>Cleave</span>
        </Link>

        {/* Scoped search bar (Logo + Search + User Avatar on desktop) */}
        <form
          onSubmit={handleSearch}
          className="hidden max-w-md flex-1 items-center overflow-hidden rounded-md border border-surface-line bg-surface-1 transition-colors focus-within:border-accent/70 sm:flex"
        >
          <label htmlFor="global-search-scope" className="sr-only">
            Search scope
          </label>
          <select
            id="global-search-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as SearchScope)}
            className="type-meta h-8 shrink-0 border-r border-surface-line bg-surface-2/60 px-2.5 text-zinc-200 focus:outline-none"
          >
            <option value="worlds">Worlds</option>
            <option value="creators">Creators</option>
            <option value="friends">Friends</option>
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className="type-meta h-8 w-full bg-transparent px-3 text-zinc-100 placeholder-zinc-400 focus:outline-none"
          />
        </form>

        <div className="flex items-center gap-2">
          {me ? (
            <div className="flex items-center gap-2">
              <Link
                href={`/users/${encodeURIComponent(me.username)}`}
                title={`View ${me.username}'s profile`}
                className="flex items-center gap-2 rounded-full border border-surface-line bg-surface-1 py-0.5 pl-0.5 pr-2.5 transition-colors hover:border-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <AvatarHeadIcon username={me.username} skin={mySkin} size="xs" online />
                <span className="type-meta hidden font-medium text-zinc-100 sm:inline">
                  {me.username}
                </span>
              </Link>
              <button
                onClick={handleLogout}
                className="type-meta hidden rounded-md border border-surface-line bg-surface-1 px-2.5 py-1 font-medium text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline-flex"
              >
                Log out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="type-meta rounded-md bg-accent px-3 py-1 font-semibold text-zinc-950 transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Log in
            </Link>
          )}

          {/* Drawer toggle only below lg where left Sidebar is hidden */}
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-surface-line bg-surface-1 text-zinc-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:hidden"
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

      {/* Tablet/mobile slide-down drawer */}
      {menuOpen && (
        <div className="space-y-3 border-t border-surface-line bg-surface-0 px-3 py-3 lg:hidden">
          <form onSubmit={handleSearch} className="flex overflow-hidden rounded-md border border-surface-line bg-surface-1 sm:hidden">
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as SearchScope)}
              aria-label="Search scope"
              className="type-meta h-9 border-r border-surface-line bg-surface-2/60 px-2 text-zinc-200 focus:outline-none"
            >
              <option value="worlds">Worlds</option>
              <option value="creators">Creators</option>
              <option value="friends">Friends</option>
            </select>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label={placeholder}
              className="type-meta h-9 w-full bg-transparent px-3 text-zinc-100 placeholder-zinc-400 focus:outline-none"
            />
          </form>

          <div className="grid grid-cols-2 gap-1.5">
            {MOBILE_LINKS.map((link) => {
              const active = pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`type-meta rounded-md border px-3 py-2 font-medium ${
                    active
                      ? "border-accent/60 bg-surface-2 text-white"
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
              <span className="type-meta font-medium text-zinc-200">{me.username}</span>
              <button
                onClick={handleLogout}
                className="type-meta rounded-md border border-surface-line bg-surface-1 px-2.5 py-1 text-zinc-300 hover:text-white"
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
