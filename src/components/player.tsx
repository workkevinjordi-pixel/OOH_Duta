"use client";

import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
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
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const code = params.get("code") ?? "cfd";
  const [current, setCurrent] = useState<PlayItem | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  // QR ke short link kampanye, selalu tampil di layar kecuali iklan reguler (iklan client bisa punya QR sendiri)
  useEffect(() => {
    QRCode.toDataURL(`${location.origin}/r/${code}?m=qr`, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
    })
      .then(setQr)
      .catch(() => {});
  }, [code]);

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
      {current && current.kind === "ad" && current.qr ? (
        // Iklan dengan slot QR: gambar dan QR berbagi kotak berukuran rasio gambar, jadi QR selalu pas di slotnya
        <div
          key={current.key}
          className="player-fade absolute inset-0 flex items-center justify-center"
        >
          <div
            className="relative"
            style={{
              aspectRatio: `${current.qr.w} / ${current.qr.h}`,
              width: `min(100vw, calc(100vh * ${current.qr.w / current.qr.h}))`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={current.url} alt="" className="absolute inset-0 size-full" />
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="QR untuk ikut"
                className="absolute bg-white"
                style={{
                  left: `${(current.qr.x / current.qr.w) * 100}%`,
                  top: `${(current.qr.y / current.qr.h) * 100}%`,
                  width: `${(current.qr.size / current.qr.w) * 100}%`,
                  height: `${(current.qr.size / current.qr.h) * 100}%`,
                }}
              />
            )}
          </div>
        </div>
      ) : (
        current && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={current.key}
            src={current.url}
            alt=""
            className="player-fade absolute inset-0 size-full object-contain"
          />
        )
      )}
      {qr && !(current?.kind === "ad") && (
        <div className="absolute bottom-[3vh] left-[2vw] w-[13vw] rounded-[1vw] bg-white p-[0.8vw] text-center shadow-2xl">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR untuk ikut" className="w-full" />
          <p className="mt-[0.3vw] text-[1.1vw] leading-tight font-bold text-[#0f3d3e]">
            Scan, foto, tayang di sini
          </p>
        </div>
      )}
    </div>
  );
}
