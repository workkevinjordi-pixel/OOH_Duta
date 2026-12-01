"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { buildWaLink } from "@/lib/admin/logic";

interface Row {
  id: string;
  name: string;
  phone_wa: string;
  public_token: string;
  status: string;
  queue_position: number | null;
  scheduled_air_at: string | null;
  wa_notified_at: string | null;
}

export function AirTab() {
  const [items, setItems] = useState<Row[]>([]);
  const [baseUrl, setBaseUrl] = useState("");
  const [displayPath, setDisplayPath] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ items: Row[]; baseUrl: string; displayPath: string }>("/api/admin/air");
      setDisplayPath(r.displayPath);
      setItems(r.items);
      setBaseUrl(r.baseUrl || window.location.origin);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setState terjadi setelah await, bukan sinkron
    void load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [load]);

  const act = async (id: string, action: "up" | "down" | "skip" | "aired" | "wa") => {
    setError(null);
    try {
      await api("/api/admin/air", { method: "POST", body: JSON.stringify({ id, action }) });
    } catch (e) {
      setError((e as Error).message);
    }
    void load();
  };

  const sendWa = (r: Row) => {
    const jam = r.scheduled_air_at
      ? new Date(r.scheduled_air_at).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : null;
    window.open(
      buildWaLink({
        phone: r.phone_wa,
        name: r.name,
        jam,
        statusUrl: `${baseUrl}/s/${r.public_token}`,
      }),
      "_blank",
    );
    void act(r.id, "wa");
  };

  const btn = "rounded-lg border border-black/15 px-2.5 py-1.5 text-sm hover:bg-black/5";
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-bold">Antrian tayang</h2>
        {displayPath && (
          <a
            href={displayPath}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-black/15 px-3 py-1.5 text-sm font-semibold hover:bg-black/5"
          >
            Buka layar display
          </a>
        )}
        <span className="text-xs text-black/60">
          Foto yang disetujui otomatis tayang di layar display, tidak perlu langkah lain.
        </span>
      </div>
      {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {items.length === 0 ? (
        <p className="rounded-xl bg-white p-8 text-center text-black/60">Antrian kosong.</p>
      ) : (
        <ul className="space-y-2">
          {items.map((r, i) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm"
            >
              <span className="w-8 text-center font-bold">{i + 1}</span>
              <span className="min-w-32 font-semibold">{r.name}</span>
              <span className="rounded-full bg-black/5 px-2 py-0.5 text-xs">{r.status}</span>
              {r.wa_notified_at && <span className="text-xs text-green-700">WA terkirim</span>}
              <span className="ml-auto flex flex-wrap gap-1.5">
                <button className={btn} onClick={() => act(r.id, "up")} aria-label="Naik">
                  ↑
                </button>
                <button className={btn} onClick={() => act(r.id, "down")} aria-label="Turun">
                  ↓
                </button>
                <button className={btn} onClick={() => sendWa(r)}>
                  Kirim WA
                </button>
                <a className={btn} href={`/api/admin/download?id=${r.id}`}>
                  Download
                </a>
                <button className={btn} onClick={() => act(r.id, "aired")}>
                  Sudah tayang
                </button>
                <button
                  className="rounded-lg bg-red-700 px-2.5 py-1.5 text-sm font-semibold text-white"
                  onClick={() =>
                    confirm(`Skip darurat untuk ${r.name}? Item langsung dicabut dari antrian.`) &&
                    act(r.id, "skip")
                  }
                >
                  Skip darurat
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
