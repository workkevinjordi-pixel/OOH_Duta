"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { buildSequence, PLAYER_DEFAULTS, type PlayItem } from "@/lib/player/sequence";

interface Playlist {
  ads: { url: string; seconds: number }[];
  ugc: { id: string; url: string }[];
  config: { ugcSlotsPerLoop: number; ugcSlotSeconds: number };
}

const RETRY_MS = 10_000;
const RELOAD_AFTER_MS = 4 * 60 * 60 * 1000;
const PRELOAD_TIMEOUT_MS = 5_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function preload(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    const t = setTimeout(() => resolve(false), PRELOAD_TIMEOUT_MS);
    img.onload = () => {
      clearTimeout(t);
      resolve(true);
    };
    img.onerror = () => {
      clearTimeout(t);
      resolve(false);
    };
    img.src = url;
  });
}

/** Layar cadangan statis. Selalu ada di belakang, jadi layar tidak pernah kosong atau menampilkan error. */
function Fallback() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f3d3e] text-center text-white">
      <p className="text-[4vw] font-semibold tracking-widest opacity-70">GRAND RIVERA</p>
      <p className="mt-[1.5vw] px-[6vw] text-[6vw] leading-tight font-bold">
        Liat dirimu di depan rumah impian
      </p>
      <p className="mt-[2vw] text-[2.4vw] opacity-80">Scan QR di sekitar sini untuk ikut</p>
    </div>
  );
}

export function Player() {
  const token = useSearchParams().get("token") ?? "";
  const [current, setCurrent] = useState<PlayItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    const started = Date.now();
    let lastGood: Playlist | null = null;

    const report = (id: string) =>
      void fetch("/api/player/aired", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, id }),
        keepalive: true,
      }).catch(() => {});

    async function loop() {
      while (!cancelled) {
        try {
          let data = lastGood;
          try {
            const res = await fetch(`/api/player/playlist?token=${encodeURIComponent(token)}`, {
              cache: "no-store",
            });
            if (res.ok) data = lastGood = (await res.json()) as Playlist;
          } catch {
            // pakai daftar terakhir yang berhasil diambil
          }

          const seq = data
            ? buildSequence(data.ads, data.ugc, {
                ugcSlotsPerLoop: data.config?.ugcSlotsPerLoop ?? PLAYER_DEFAULTS.ugcSlotsPerLoop,
                ugcSlotSeconds: data.config?.ugcSlotSeconds ?? PLAYER_DEFAULTS.ugcSlotSeconds,
              })
            : [];

          if (seq.length === 0) {
            setCurrent(null);
            await sleep(RETRY_MS);
          }
          for (const item of seq) {
            if (cancelled) return;
            if (!(await preload(item.url))) continue;
            setCurrent(item);
            if (item.kind === "ugc") report(item.id);
            await sleep(item.seconds * 1000);
          }
          if (Date.now() - started > RELOAD_AFTER_MS) location.reload();
        } catch {
          setCurrent(null);
          await sleep(RETRY_MS);
        }
      }
    }
    void loop();
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="fixed inset-0 cursor-none overflow-hidden bg-black">
      <Fallback />
      {current && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={current.key}
          src={current.url}
          alt=""
          className="player-fade absolute inset-0 size-full object-contain"
        />
      )}
    </div>
  );
}
