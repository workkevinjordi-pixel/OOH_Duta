"use client";

import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { newPickState, pickNext } from "@/lib/player/pick";
import type { QrSlot } from "@/lib/player/qr-slot";
import { PLAYER_DEFAULTS, type PlayItem } from "@/lib/player/sequence";

interface Playlist {
  ads: { url: string; seconds: number; qr?: QrSlot }[];
  ugc: { id: string; url: string; fresh?: boolean }[];
  config: { ugcSlotsPerLoop: number; ugcSlotSeconds: number };
}

const RETRY_MS = 10_000;
const IDLE_POLL_MS = 3_000;
const RELOAD_AFTER_MS = 4 * 60 * 60 * 1000;
const PRELOAD_TIMEOUT_MS = 5_000;
const CROSSFADE_MS = 700;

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

/** Layar cadangan statis. Hanya tampil saat tidak ada slide sama sekali, jadi layar tidak pernah kosong atau error. */
function Fallback() {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0f3d3e] text-center text-white">
      <p className="text-[4cqw] font-semibold tracking-widest opacity-70">GRAND RIVERA</p>
      <p className="mt-[1.5cqw] px-[6cqw] text-[6cqw] leading-tight font-bold">
        Liat dirimu di depan rumah impian
      </p>
      <p className="mt-[2cqw] text-[2.4cqw] opacity-80">Scan QR di sekitar sini untuk ikut</p>
    </div>
  );
}

/**
 * Posisi potongan vertikal saat gambar 16:9 memenuhi layar 2:1. Di template Grand Rivera (1600x900) logo
 * mulai y=45 dan kotak teks berakhir y=800, jadi potongan 800 px mulai y=23 menyisakan jarak yang sama.
 */
const FILL_Y = "23%";

/**
 * Satu slide layar penuh. Gambar ditampilkan utuh (tidak dipotong), dan sisa layar di kiri-kanan atau
 * atas-bawah diisi salinan gambar yang sama dibuat buram, jadi tidak ada pita hitam atau berwarna.
 */
function Slide({
  item,
  qr,
  leaving,
  fill = false,
}: {
  item: PlayItem;
  qr: string | null;
  leaving: boolean;
  /** Penuhi layar dengan memotong gambar (layar 2:1), bukan menampilkan utuh dengan sisi buram */
  fill?: boolean;
}) {
  const slot = item.kind === "ad" ? item.qr : undefined;
  // Rasio gambar asli, supaya QR sudut foto selalu berada di dalam gambar, bukan di atas area buram
  const [ratio, setRatio] = useState(16 / 9);
  const boxStyle = (r: number): CSSProperties =>
    fill
      ? {
          position: "absolute",
          aspectRatio: String(r),
          width: `max(100cqw, calc(100cqh * ${r}))`,
          left: "50%",
          top: FILL_Y,
          transform: `translate(-50%, -${FILL_Y})`,
        }
      : { aspectRatio: String(r), width: `min(100cqw, calc(100cqh * ${r}))` };
  const cornerQr = qr && item.kind !== "ad" && (
    <div
      className={`absolute bottom-[3%] ${item.qrSide === "right" ? "right-[2%]" : "left-[2%]"} w-[13%] rounded-[8%] bg-white p-[1%] text-center shadow-2xl`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="QR untuk ikut" className="w-full" />
      <p className="mt-[2%] text-[1.1cqw] leading-tight font-bold text-[#0f3d3e]">
        Scan, foto, tayang di sini
      </p>
    </div>
  );
  return (
    <div className={`absolute inset-0 ${leaving ? "player-fadeout" : "player-fade"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.url}
        alt=""
        aria-hidden
        className="absolute inset-0 size-full scale-125 object-cover blur-3xl brightness-75"
      />
      {slot ? (
        // Iklan dengan slot QR: gambar dan QR berbagi kotak berukuran rasio gambar, jadi QR selalu pas di slotnya
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative" style={boxStyle(slot.w / slot.h)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.url} alt="" className="absolute inset-0 size-full" />
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="QR untuk ikut"
                className="absolute bg-white"
                style={{
                  left: `${(slot.x / slot.w) * 100}%`,
                  top: `${(slot.y / slot.h) * 100}%`,
                  width: `${(slot.size / slot.w) * 100}%`,
                  height: `${(slot.size / slot.h) * 100}%`,
                }}
              />
            )}
          </div>
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative" style={boxStyle(ratio)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.url}
              alt=""
              className="absolute inset-0 size-full"
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w && h) setRatio(w / h);
              }}
            />
            {!fill && cornerQr}
          </div>
          {fill && cornerQr}
        </div>
      )}
    </div>
  );
}

const parseSize = (v: string | null): [number, number] | undefined => {
  const m = /^(\d{3,5})x(\d{3,5})$/.exec(v ?? "");
  return m ? [Number(m[1]), Number(m[2])] : undefined;
};

/**
 * `screen` = resolusi layar fisik (px). Kanvas dibuat seukuran itu lalu diskalakan agar muat di jendela.
 * Gambar memenuhi seluruh kanvas. `?screen=WxH` mengganti resolusi, `?area=WxH` mengecilkan gambar utama
 * ke tengah kanvas dengan sisa hitam. Tanpa `screen`, gambar mengisi seluruh jendela.
 */
export function Player({
  screen: screenProp,
  layout,
}: { screen?: [number, number]; layout?: "21" } = {}) {
  const params = useSearchParams();
  const screen = screenProp && (parseSize(params.get("screen")) ?? screenProp);
  const [sw, baseH] = screen ?? [0, 0];
  const [{ scale, sh }, setFit] = useState({ scale: 1, sh: baseH });
  const area = screen && (parseSize(params.get("area")) ?? [sw, sh]);
  useEffect(() => {
    if (!sw) return;
    const fit = () => {
      // Jendela yang hampir serasio (selisih sampai 5%) diisi penuh, supaya tidak ada garis hitam tipis
      const windowH = (sw * innerHeight) / innerWidth;
      const near = Math.abs(windowH / baseH - 1) <= 0.05;
      setFit({
        scale: near ? innerWidth / sw : Math.min(innerWidth / sw, innerHeight / baseH),
        sh: near ? windowH : baseH,
      });
    };
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [sw, baseH]);
  const token = params.get("token") ?? "";
  const code = params.get("code") ?? "cfd";
  const [current, setCurrent] = useState<PlayItem | null>(null);
  const [previous, setPrevious] = useState<PlayItem | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const currentRef = useRef<PlayItem | null>(null);

  // QR ke short link kampanye. Dipakai di slot iklan dan sebagai QR kecil di slide foto
  useEffect(() => {
    QRCode.toDataURL(`${location.origin}/r/${code}?m=qr`, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
    })
      .then(setQr)
      .catch(() => {});
  }, [code]);

  // Tidak ada scrollbar di layar display
  useEffect(() => {
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = prev;
      document.body.style.overflow = "";
    };
  }, []);

  // Layar penuh: tekan F atau klik dua kali. Browser mewajibkan aksi pengguna untuk ini.
  useEffect(() => {
    const toggle = () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen?.().catch(() => {});
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "f") toggle();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("dblclick", toggle);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("dblclick", toggle);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const started = Date.now();
    let lastGood: Playlist | null = null;
    const state = newPickState();
    let fadeTimer: ReturnType<typeof setTimeout> | undefined;

    const show = (next: PlayItem | null) => {
      const old = currentRef.current;
      currentRef.current = next;
      setPrevious(old);
      setCurrent(next);
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => setPrevious(null), CROSSFADE_MS);
    };

    const report = (id: string) =>
      void fetch("/api/player/aired", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, id }),
        keepalive: true,
      }).catch(() => {});

    const fetchList = async (): Promise<Playlist | null> => {
      try {
        const res = await fetch(
          `/api/player/playlist?token=${encodeURIComponent(token)}${layout ? `&layout=${layout}` : ""}`,
          {
            cache: "no-store",
          },
        );
        if (res.ok) return (lastGood = (await res.json()) as Playlist);
      } catch {
        // jaringan putus: pakai iklan terakhir yang berhasil diambil
      }
      // Foto dari daftar lama tidak dipakai lagi karena URL bertandatangannya bisa sudah kedaluwarsa
      return lastGood ? { ...lastGood, ugc: [] } : null;
    };

    async function loop() {
      while (!cancelled) {
        try {
          const data = await fetchList();
          const cfg = {
            ugcSlotsPerLoop: data?.config?.ugcSlotsPerLoop ?? PLAYER_DEFAULTS.ugcSlotsPerLoop,
            ugcSlotSeconds: data?.config?.ugcSlotSeconds ?? PLAYER_DEFAULTS.ugcSlotSeconds,
          };
          const item = data ? pickNext(state, data, cfg) : null;

          if (!item) {
            show(null);
            await sleep(IDLE_POLL_MS);
            continue;
          }
          if (!(await preload(item.url))) {
            await sleep(1000);
            continue;
          }
          show(item);
          // Hanya foto yang baru pertama tayang yang dilaporkan. Tayang ulang tidak mengubah status.
          if (item.kind === "ugc" && item.fresh) report(item.id);
          await sleep(item.seconds * 1000);
          if (Date.now() - started > RELOAD_AFTER_MS) location.reload();
        } catch {
          show(null);
          await sleep(RETRY_MS);
        }
      }
    }
    void loop();
    return () => {
      cancelled = true;
      clearTimeout(fadeTimer);
    };
  }, [token, layout]);

  return (
    <div className="fixed inset-0 flex cursor-none items-center justify-center overflow-hidden bg-black">
      <div
        className="flex items-center justify-center bg-black"
        style={
          screen
            ? { width: sw, height: sh, flexShrink: 0, transform: `scale(${scale})` }
            : { width: "100%", height: "100%" }
        }
      >
        <div
          className="relative overflow-hidden bg-black"
          style={{
            containerType: "size",
            ...(area
              ? { width: area[0], height: area[1], flexShrink: 0 }
              : { width: "100%", height: "100%" }),
          }}
        >
          {!current && !previous && <Fallback />}
          {previous && (
            <Slide key={`prev-${previous.key}`} item={previous} qr={qr} leaving fill={!!screen} />
          )}
          {current && (
            <Slide key={current.key} item={current} qr={qr} leaving={false} fill={!!screen} />
          )}
        </div>
      </div>
    </div>
  );
}
