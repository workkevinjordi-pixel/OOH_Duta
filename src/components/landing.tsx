"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card } from "./ui";
import { captureCtx, track } from "@/lib/client/session";

const STEPS = [
  ["1", "Isi data", "Nama dan nomor WhatsApp kamu."],
  ["2", "Upload foto", "Foto wajah lurus ke depan, satu orang saja."],
  ["3", "Tunggu tayang", "Kami cek dulu, lalu kabari lewat WhatsApp."],
];

export function Landing() {
  const search = useSearchParams();
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    captureCtx(search);
    track("landing_view");
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("config"))))
      .then((c: { open: boolean }) => setOpen(c.open))
      .catch(() => setOpen(true));
  }, [search]);

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="pt-6">
        <p className="text-sm font-semibold tracking-wide text-[#0f3d3e]/70">GRAND RIVERA</p>
        <h1 className="mt-2 text-4xl leading-tight font-bold">Liat dirimu di depan rumah impian</h1>
        <p className="mt-3 text-[#14201f]/70">
          Foto kamu bisa tayang di billboard digital kami, dan kamu bisa bagikan hasilnya ke Story.
        </p>
      </header>

      <Card>
        <ol className="space-y-4">
          {STEPS.map(([n, t, d]) => (
            <li key={n} className="flex gap-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#0f3d3e] text-sm font-bold text-white">
                {n}
              </span>
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-[#14201f]/70">{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-auto">
        {open === false ? (
          <Card>
            <p className="text-center font-semibold">Antrian lagi penuh, coba lagi minggu depan.</p>
          </Card>
        ) : (
          <Link
            href="/daftar"
            className="block w-full rounded-2xl bg-[#0f3d3e] px-5 py-4 text-center text-base font-semibold text-white"
          >
            Mulai
          </Link>
        )}
      </div>
    </div>
  );
}
