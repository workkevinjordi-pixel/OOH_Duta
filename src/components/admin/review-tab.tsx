/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { REASON_CODES, REASON_LABELS, type ReasonCode } from "@/lib/admin/logic";

interface Item {
  id: string;
  name: string;
  templateId: string;
  createdAt: string;
  photoUrl: string | null;
  resultUrl: string | null;
  extraUrl: string | null;
}

export function ReviewTab() {
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: Item[]; total: number }>("/api/admin/review");
      setItems(r.items);
      setTotal(r.total);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setState terjadi setelah await, bukan sinkron
    void load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    api<{ autoApprove: boolean }>("/api/admin/settings")
      .then((r) => setAuto(r.autoApprove))
      .catch(() => {});
  }, []);

  const current = items[0];

  const act = useCallback(
    async (body: { action: "approve" } | { action: "reject"; reason_code: ReasonCode }) => {
      if (!current || busy) return;
      setBusy(true);
      setError(null);
      try {
        await api("/api/admin/moderate", {
          method: "POST",
          body: JSON.stringify({ id: current.id, ...body }),
        });
        setItems((xs) => xs.slice(1));
        setTotal((t) => Math.max(0, t - 1));
        setRejecting(false);
      } catch (e) {
        setError((e as Error).message);
        void load();
      } finally {
        setBusy(false);
      }
    },
    [current, busy, load],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).tagName === "INPUT")
        return;
      const k = e.key.toLowerCase();
      if (rejecting) {
        if (k === "escape") setRejecting(false);
        const n = Number(k);
        if (n >= 1 && n <= REASON_CODES.length)
          void act({ action: "reject", reason_code: REASON_CODES[n - 1] });
        return;
      }
      if (k === "a") void act({ action: "approve" });
      if (k === "r" && current) setRejecting(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, rejecting, current]);

  return (
    <section>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="text-xl font-bold">Review</h2>
        <span className="rounded-full bg-black/5 px-3 py-1 text-sm">{total} menunggu</span>
        <span className="ml-auto text-xs text-black/60">
          Pintasan: A = approve, R = reject lalu angka 1-7
        </span>
      </div>
      {auto && (
        <p className="mb-3 rounded-lg bg-amber-100 p-3 text-sm font-semibold text-amber-900 ring-2 ring-amber-400">
          Auto approve AKTIF: foto yang selesai diproses langsung tayang tanpa review. Matikan di
          tab Pengaturan sebelum go-public.
        </p>
      )}
      {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {!current ? (
        <p className="rounded-xl bg-white p-8 text-center text-black/60">
          Tidak ada yang menunggu review.
        </p>
      ) : (
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="mb-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
            Periksa: rumah, logo, dan teks promo tidak berubah dari desain asli; wajah mirip foto;
            tidak ada tangan atau gambar aneh.
          </p>
          <p className="mb-3 text-sm">
            <b>{current.name}</b> · {current.templateId} ·{" "}
            {new Date(current.createdAt).toLocaleTimeString("id-ID")}
          </p>
          <div className="grid gap-4 md:grid-cols-[200px_1fr]">
            {current.photoUrl && (
              <img
                src={current.photoUrl}
                alt="Foto asli"
                className="w-full rounded-lg object-contain"
              />
            )}
            {current.resultUrl && (
              <img
                src={current.resultUrl}
                alt="Hasil"
                className="max-h-[65dvh] w-full rounded-lg object-contain"
              />
            )}
            {current.extraUrl && (
              <img
                src={current.extraUrl}
                alt="Hasil Grand Kamaya"
                className="w-full rounded-lg object-contain sm:col-span-2"
              />
            )}
          </div>
          {rejecting ? (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {REASON_CODES.map((c, i) => (
                <button
                  key={c}
                  disabled={busy}
                  onClick={() => act({ action: "reject", reason_code: c })}
                  className="rounded-xl border border-red-300 px-4 py-3 text-left font-semibold text-red-800 hover:bg-red-50"
                >
                  <kbd className="mr-2 rounded bg-black/10 px-1.5">{i + 1}</kbd>
                  {REASON_LABELS[c]}
                </button>
              ))}
              <button
                onClick={() => setRejecting(false)}
                className="rounded-xl px-4 py-3 underline"
              >
                Batal (Esc)
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                disabled={busy}
                onClick={() => act({ action: "approve" })}
                className="rounded-xl bg-[#0f3d3e] px-4 py-4 text-lg font-bold text-white disabled:opacity-50"
              >
                Approve (A)
              </button>
              <button
                disabled={busy}
                onClick={() => setRejecting(true)}
                className="rounded-xl border border-red-400 px-4 py-4 text-lg font-bold text-red-800"
              >
                Reject (R)
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
