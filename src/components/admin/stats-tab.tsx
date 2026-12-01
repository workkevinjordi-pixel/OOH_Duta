"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { REASON_LABELS, type ReasonCode } from "@/lib/admin/logic";

interface F {
  stages: { key: string; label: string; count: number; conversion: number | null }[];
  generateFail: number;
  avgGenerateMs: number | null;
  avgSubmitToAirMs: number | null;
  rejectPct: number | null;
  rejectByReason: { reason: string; count: number; pct: number }[];
  interestedPct: number | null;
}

const pct = (v: number | null) => (v === null ? "-" : `${(v * 100).toFixed(1)}%`);
const sec = (v: number | null) =>
  v === null
    ? "-"
    : v >= 60000
      ? `${(v / 60000).toFixed(1)} menit`
      : `${(v / 1000).toFixed(1)} detik`;

export function StatsTab() {
  const [f, setF] = useState<F | null>(null);
  useEffect(() => {
    api<F>("/api/admin/funnel").then(setF);
  }, []);
  if (!f) return <p>Memuat...</p>;

  const card = "rounded-xl bg-white p-4 shadow-sm";
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Dashboard funnel</h2>
      <div className={card}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-black/60">
              <th>Tahap</th>
              <th className="text-right">Jumlah</th>
              <th className="text-right">Konversi dari tahap sebelumnya</th>
            </tr>
          </thead>
          <tbody>
            {f.stages.map((s) => (
              <tr key={s.key} className="border-t border-black/5">
                <td className="py-1.5">{s.label}</td>
                <td className="text-right font-semibold">{s.count}</td>
                <td className="text-right">{pct(s.conversion)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className={card}>
          <p className="text-xs text-black/60">Rata-rata waktu generate</p>
          <p className="text-xl font-bold">{sec(f.avgGenerateMs)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-black/60">Daftar sampai tayang</p>
          <p className="text-xl font-bold">{sec(f.avgSubmitToAirMs)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-black/60">Reject</p>
          <p className="text-xl font-bold">{pct(f.rejectPct)}</p>
        </div>
        <div className={card}>
          <p className="text-xs text-black/60">Centang minat properti</p>
          <p className="text-xl font-bold">{pct(f.interestedPct)}</p>
        </div>
      </div>
      <div className={card}>
        <p className="mb-2 font-semibold">Reject per alasan</p>
        {f.rejectByReason.length === 0 ? (
          <p className="text-sm text-black/60">Belum ada reject.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {f.rejectByReason.map((r) => (
              <li key={r.reason} className="flex justify-between">
                <span>{REASON_LABELS[r.reason as ReasonCode] ?? r.reason}</span>
                <span>
                  {r.count} ({pct(r.pct)})
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-black/60">Generate gagal: {f.generateFail}</p>
      </div>
    </section>
  );
}
