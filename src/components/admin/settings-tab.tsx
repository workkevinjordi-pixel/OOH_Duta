"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { parseQrSlot } from "@/lib/player/qr-slot";

interface S {
  autoApprove: boolean;
  submissionsOpen: boolean;
  retentionDays: number;
  slotIntervalSec: number | null;
  ugcSlotsPerLoop: number | null;
  loopSec: number | null;
  ugcWindowMinutes: number | null;
  ratePhonePerDay: number | null;
  rateIpPerHour: number | null;
  adPlaylist: {
    url: string;
    seconds: number;
    qr?: { x: number; y: number; size: number; w: number; h: number };
  }[];
}

const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

export function SettingsTab() {
  const [s, setS] = useState<S | null>(null);
  const [ads, setAds] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    api<S>("/api/admin/settings").then((r) => {
      setS(r);
      setAds(
        r.adPlaylist
          .map(
            (a) =>
              `${a.url} | ${a.seconds}${a.qr ? ` | ${a.qr.x},${a.qr.y},${a.qr.size},${a.qr.w},${a.qr.h}` : ""}`,
          )
          .join("\n"),
      );
    });
  }, []);
  if (!s) return <p>Memuat...</p>;

  const save = async () => {
    setMsg(null);
    const adPlaylist = ads
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [url, sec, qrText] = l.split("|").map((x) => x.trim());
        return {
          url,
          seconds: Number(sec) || 10,
          ...(parseQrSlot(qrText) ? { qr: parseQrSlot(qrText) } : {}),
        };
      });
    try {
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({ ...s, adPlaylist }),
      });
      setMsg("Tersimpan.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const input = "w-full rounded-lg border border-black/15 bg-white px-3 py-2";
  const num = (
    label: string,
    hint: string,
    key:
      | "slotIntervalSec"
      | "ugcSlotsPerLoop"
      | "loopSec"
      | "ugcWindowMinutes"
      | "retentionDays"
      | "ratePhonePerDay"
      | "rateIpPerHour",
  ) => (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <input
        className={input}
        inputMode="numeric"
        value={s[key] ?? ""}
        onChange={(e) => setS({ ...s, [key]: numOrNull(e.target.value) } as S)}
      />
      <span className="text-xs text-black/60">{hint}</span>
    </label>
  );

  return (
    <section className="max-w-xl space-y-4">
      <h2 className="text-xl font-bold">Pengaturan</h2>
      <label className="flex items-center gap-3 rounded-xl bg-white p-4">
        <input
          type="checkbox"
          className="size-5"
          checked={s.submissionsOpen}
          onChange={(e) => setS({ ...s, submissionsOpen: e.target.checked })}
        />
        <span>
          <b>Pendaftaran dibuka</b>
          <br />
          <span className="text-sm text-black/60">
            Matikan kalau antrian penuh. Landing menampilkan pesan antrian penuh.
          </span>
        </span>
      </label>
      {num(
        "Interval slot (detik)",
        "Lama tiap item UGC tampil, juga dasar estimasi tayang. Kosong = belum ditentukan, estimasi disembunyikan.",
        "slotIntervalSec",
      )}
      {num("Slot UGC per loop", "Kosong = pakai default sementara (3).", "ugcSlotsPerLoop")}
      {num(
        "Panjang loop (detik)",
        "Belum dipakai player, disimpan untuk keputusan bisnis.",
        "loopSec",
      )}
      {num(
        "Foto tayang ulang selama (menit)",
        "Foto yang sudah tayang tetap berputar di slideshow selama ini. Kosong = default 60.",
        "ugcWindowMinutes",
      )}
      {num("Retensi foto (hari)", "Foto dihapus setelah tayang atau ditolak.", "retentionDays")}
      {num("Batas kiriman per nomor WA per hari", "Kosong = default 3.", "ratePhonePerDay")}
      {num(
        "Batas kiriman per IP per jam",
        "Kosong = default 3. Satu jaringan seluler bisa dipakai banyak orang di CFD, naikkan kalau ada yang terblokir.",
        "rateIpPerHour",
      )}
      <label className="block">
        <span className="text-sm font-semibold">Iklan reguler di player</span>
        <textarea
          className={`${input} h-28 font-mono text-xs`}
          value={ads}
          onChange={(e) => setAds(e.target.value)}
          placeholder="/demo/ad-qr-slot.jpg | 15 | 1130,405,444,2000,1125"
        />
        <span className="text-xs text-black/60">
          Satu per baris: URL gambar | detik | slot QR opsional (x,y,ukuran,lebar,tinggi gambar).
          Kosong = hanya UGC dan layar cadangan.
        </span>
      </label>
      <div className="flex items-center gap-3">
        <button
          onClick={save}
          className="rounded-xl bg-[#0f3d3e] px-5 py-3 font-semibold text-white"
        >
          Simpan
        </button>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
      <hr />
      <a
        href="/api/admin/leads"
        className="inline-block rounded-xl border border-black/15 px-5 py-3 font-semibold"
      >
        Export leads (CSV)
      </a>
    </section>
  );
}
