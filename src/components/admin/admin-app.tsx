"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { AirTab } from "./air-tab";
import { ReviewTab } from "./review-tab";
import { SettingsTab } from "./settings-tab";
import { StatsTab } from "./stats-tab";
import { supabaseBrowser } from "@/lib/supabase/browser";

const TABS = [
  ["review", "Review"],
  ["air", "Antrian tayang"],
  ["stats", "Dashboard"],
  ["settings", "Pengaturan"],
] as const;
type Tab = (typeof TABS)[number][0];

export function AdminApp() {
  const [email, setEmail] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "login" | "forbidden" | "ready">("loading");
  const [tab, setTab] = useState<Tab>("review");

  const check = useCallback(async () => {
    try {
      const me = await api<{ email: string }>("/api/admin/me");
      setEmail(me.email);
      setState("ready");
    } catch (e) {
      setState(e instanceof ApiError && e.status === 403 ? "forbidden" : "login");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setState terjadi setelah await, bukan sinkron
    void check();
  }, [check]);

  const logout = async () => {
    await supabaseBrowser().auth.signOut();
    setEmail(null);
    setState("login");
  };

  if (state === "loading") return <p className="m-auto text-sm">Memuat...</p>;
  if (state === "login") return <Login onDone={check} />;
  if (state === "forbidden") {
    return (
      <div className="m-auto text-center">
        <p className="font-semibold">Akun ini tidak ada di daftar moderator.</p>
        <button className="mt-4 underline" onClick={logout}>
          Keluar
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 overflow-auto bg-[#f6f3ec]">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-black/10 bg-white px-4 py-2">
        <b className="mr-4">Grand Rivera Admin</b>
        {TABS.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${tab === k ? "bg-[#0f3d3e] text-white" : "hover:bg-black/5"}`}
          >
            {l}
          </button>
        ))}
        <span className="ml-auto text-xs text-black/60">{email}</span>
        <button className="text-xs underline" onClick={logout}>
          Keluar
        </button>
      </header>
      <div className="mx-auto max-w-6xl p-4">
        {tab === "review" && <ReviewTab />}
        {tab === "air" && <AirTab />}
        {tab === "stats" && <StatsTab />}
        {tab === "settings" && <SettingsTab />}
      </div>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return setErr("Email atau password salah.");
    onDone();
  };

  const input = "w-full rounded-xl border border-black/10 bg-white px-4 py-3";
  return (
    <form onSubmit={submit} className="m-auto w-full max-w-sm space-y-3">
      <h1 className="text-2xl font-bold">Masuk admin</h1>
      <input
        className={input}
        type="email"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="username"
      />
      <input
        className={input}
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="current-password"
      />
      {err && <p className="text-sm text-red-700">{err}</p>}
      <button
        disabled={busy}
        className="w-full rounded-xl bg-[#0f3d3e] px-4 py-3 font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Masuk..." : "Masuk"}
      </button>
    </form>
  );
}
