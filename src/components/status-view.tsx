"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, GhostButton, Spinner } from "./ui";
import { track } from "@/lib/client/session";

interface Status {
  name: string;
  status: string;
  rejected: boolean;
  failed: boolean;
  estimateMinutes: number | null;
}

const PROCESSING = ["submitted", "processing", "generated"];
const FINAL = ["approved", "queued", "aired"];

export function StatusView({ token }: { token: string }) {
  const [s, setS] = useState<Status | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/submissions/${token}`, { cache: "no-store" });
        if (res.status === 404) return setNotFound(true);
        const body = (await res.json()) as Status;
        if (stop) return;
        setS(body);
        const terminal = ["rejected", "failed", "media_deleted", "aired"].includes(body.status);
        if (!terminal) timer = setTimeout(tick, PROCESSING.includes(body.status) ? 3000 : 10000);
      } catch {
        if (!stop) timer = setTimeout(tick, 5000);
      }
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [token]);

  if (notFound) {
    return (
      <Message title="Link tidak ditemukan">
        <p>Cek lagi link yang kamu terima lewat WhatsApp.</p>
      </Message>
    );
  }
  if (!s)
    return (
      <div className="m-auto">
        <Spinner />
      </div>
    );

  if (PROCESSING.includes(s.status)) {
    return (
      <div className="m-auto text-center">
        <Spinner />
        <h1 className="mt-6 text-2xl font-bold">Lagi kami proses</h1>
        <p className="mt-2 text-black/70">Sekitar 30 detik. Jangan tutup halaman ini ya.</p>
      </div>
    );
  }

  if (s.status === "pending_review") {
    return (
      <div className="flex flex-col gap-5 pt-4">
        <h1 className="text-2xl font-bold">Hasilnya udah jadi, {s.name}!</h1>
        <Preview token={token} />
        <Card>
          <p className="text-sm">
            Foto kamu lagi dicek tim kami sebelum tayang. Kami kabari lewat WhatsApp sebelum muncul
            di billboard.
          </p>
          {s.estimateMinutes !== null && (
            <p className="mt-2 text-sm font-semibold">
              Perkiraan tayang sekitar {s.estimateMinutes} menit lagi.
            </p>
          )}
        </Card>
        <p className="text-center text-xs text-black/50">
          Simpan link halaman ini untuk membukanya lagi.
        </p>
      </div>
    );
  }

  if (FINAL.includes(s.status))
    return <Final token={token} name={s.name} aired={s.status === "aired"} />;

  if (s.rejected) {
    return (
      <Message title="Fotonya belum bisa tayang">
        <p>
          Foto kamu belum memenuhi syarat tayang, misalnya kurang jelas atau wajah kurang terlihat.
          Yuk coba lagi dengan foto baru.
        </p>
        <Link
          href="/daftar"
          className="mt-5 block w-full rounded-2xl bg-[#0f3d3e] px-5 py-4 text-center font-semibold text-white"
        >
          Coba lagi
        </Link>
      </Message>
    );
  }

  if (s.failed) {
    return (
      <Message title="Ada kendala saat memproses">
        <p>
          Fotonya belum bisa kami proses. Coba lagi dengan foto yang wajahnya lebih jelas dan
          menghadap depan.
        </p>
        <Link
          href="/daftar"
          className="mt-5 block w-full rounded-2xl bg-[#0f3d3e] px-5 py-4 text-center font-semibold text-white"
        >
          Coba lagi
        </Link>
      </Message>
    );
  }

  return (
    <Message title="Foto sudah dihapus">
      <p>Sesuai janji kami, fotomu sudah dihapus dari server. Terima kasih sudah ikut!</p>
    </Message>
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="m-auto text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="mt-3 text-black/70">{children}</div>
    </div>
  );
}

function Preview({ token }: { token: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/api/submissions/${token}/image?kind=story`}
      alt="Hasil foto kamu (preview)"
      className="mx-auto max-h-[60dvh] rounded-2xl object-contain shadow"
    />
  );
}

function Final({ token, name, aired }: { token: string; name: string; aired: boolean }) {
  const url = `/api/submissions/${token}/image?kind=story`;
  const [busy, setBusy] = useState(false);

  const share = useCallback(async () => {
    track("share_click", {}, token);
    setBusy(true);
    try {
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], "grand-rivera.jpg", { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          text: "Liat aku di depan rumah impian Grand Rivera!",
        });
      } else {
        download(blob);
      }
    } catch {
      // user menutup dialog share, tidak perlu pesan
    } finally {
      setBusy(false);
    }
  }, [token, url]);

  const save = async () => {
    track("download_click", {}, token);
    download(await (await fetch(url)).blob());
  };

  return (
    <div className="flex flex-col gap-5 pt-4">
      <h1 className="text-2xl font-bold">
        {aired ? `Kamu udah tayang, ${name}!` : `Foto kamu disetujui, ${name}!`}
      </h1>
      <Preview token={token} />
      <div className="space-y-3">
        <Button onClick={share} disabled={busy}>
          Bagikan
        </Button>
        <GhostButton onClick={save}>Simpan ke galeri</GhostButton>
      </div>
      <p className="text-center text-sm text-black/60">Simpan lalu upload ke Story kamu.</p>
    </div>
  );
}

function download(blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "grand-rivera.jpg";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
