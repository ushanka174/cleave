"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (username.trim().length < 2) {
      setError("Username must be at least 2 characters.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/login" : "/api/register";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong. Try again.");
        setLoading(false);
        return;
      }
      router.push("/discover");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection.");
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface-0 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-surface-line bg-surface-1 p-7 shadow-card">
        <Link
          href="/discover"
          className="mb-6 inline-flex items-center gap-2 font-display text-lg font-bold text-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/cleave-logo.png"
            alt="Cleave"
            className="h-7 w-7 rounded-md border border-white/10"
          />
          Cleave
        </Link>

        <h1 className="type-display text-white">
          {mode === "login" ? "Log in" : "Create account"}
        </h1>
        <p className="type-meta mt-1 text-zinc-400">
          {mode === "login"
            ? "Pick up where you left off."
            : "Choose a username to build worlds and play with friends."}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="username" className="type-meta mb-1.5 block font-medium text-zinc-200">
              Username
            </label>
            <input
              id="username"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="type-body h-10 w-full rounded-lg border border-surface-line bg-surface-0 px-3 text-zinc-100 placeholder-zinc-500 transition-colors focus:border-accent focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className="type-meta mb-1.5 block font-medium text-zinc-200">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="type-body h-10 w-full rounded-lg border border-surface-line bg-surface-0 px-3 pr-14 text-zinc-100 placeholder-zinc-500 transition-colors focus:border-accent focus:outline-none"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="type-meta absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-100"
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="type-meta rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-red-200"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="type-body h-10 w-full rounded-lg bg-accent font-semibold text-zinc-950 transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            {loading ? "Please wait..." : mode === "login" ? "Log in" : "Sign up"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError(null);
          }}
          className="type-meta mt-5 w-full text-center text-zinc-400 hover:text-white"
        >
          {mode === "login" ? "Need an account? Sign up" : "Already have an account? Log in"}
        </button>
      </div>
    </main>
  );
}
