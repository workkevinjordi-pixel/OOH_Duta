"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Card, GhostButton, Spinner } from "./ui";
import { consentTexts } from "@/lib/consent";
import { getCtx, getSessionId, track } from "@/lib/client/session";
import { validatePhoto, type PhotoCheck } from "@/lib/client/validate-photo";
import { normalizeWaNumber } from "@/lib/phone";

type Gender = "male" | "female";

export function SignupFlow() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [config, setConfig] = useState<{ open: boolean; retentionDays: number } | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);
  const [cDisplay, setCDisplay] = useState(false);
  const [cInterested, setCInterested] = useState(false);
  const [cAge, setCAge] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const started = useRef(false);

  const [checking, setChecking] = useState(false);
  const [photo, setPhoto] = useState<Extract<PhotoCheck, { ok: true }> | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("config"))))
      .then(setConfig)
      .catch(() => setConfig({ open: true, retentionDays: 7 }));
  }, []);

  const markStart = () => {
    if (!started.current) {
      started.current = true;
      track("form_start");
    }
  };

  if (!config)
    return (
      <div className="m-auto">
        <Spinner />
      </div>
    );
  if (!config.open) {
    return (
      <Card>
        <p className="text-center font-semibold">Antrian lagi penuh, coba lagi minggu depan.</p>
      </Card>
    );
  }
  const texts = consentTexts(config.retentionDays);

  const submitStep1 = (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (name.trim().length < 2) err.name = "Isi nama kamu dulu ya.";
    if (!normalizeWaNumber(phone)) err.phone = "Nomor WhatsApp belum valid. Contoh: 08123456789";
    if (!gender) err.gender = "Pilih salah satu dulu.";
    if (!cDisplay) err.display = "Persetujuan ini wajib supaya foto bisa tayang.";
    if (!cAge) err.age = "Persetujuan ini wajib.";
    setErrors(err);
    if (Object.keys(err).length) return;
    track("form_submit");
    setStep(2);
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setChecking(true);
    setPhotoError(null);
    setPhoto(null);
    const r = await validatePhoto(file);
    setChecking(false);
    if (!r.ok) {
      setPhotoError(r.reason);
      track("photo_validation_fail", { reason: r.code });
      return;
    }
    setPhoto(r);
  };

  const send = async () => {
    if (!photo || !gender) return;
    setSending(true);
    setSendError(null);
    const ctx = getCtx();
    const fd = new FormData();
    fd.set("name", name.trim());
    fd.set("phone", phone);
    fd.set("gender", gender);
    fd.set("interested", String(cInterested));
    fd.set("consent_display", "true");
    fd.set("consent_age", "true");
    fd.set("property", ctx.property);
    if (ctx.location) fd.set("location", ctx.location);
    fd.set("utm", JSON.stringify(ctx.utm));
    fd.set("session_id", getSessionId());
    fd.set("photo", new File([photo.blob], "foto.jpg", { type: "image/jpeg" }));
    try {
      const res = await fetch("/api/submissions", { method: "POST", body: fd });
      const body = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !body.token) {
        setSendError(body.error ?? "Ada kendala saat mengirim. Coba lagi ya.");
        setSending(false);
        return;
      }
      router.push(`/s/${body.token}`);
    } catch {
      setSendError("Koneksi bermasalah. Cek internet kamu lalu coba lagi.");
      setSending(false);
    }
  };

  const field =
    "w-full rounded-2xl border border-black/10 bg-white px-4 py-3.5 text-base outline-none focus:border-[#0f3d3e]";
  const errCls = "mt-1 text-sm text-red-700";

  if (step === 1) {
    return (
      <form
        onSubmit={submitStep1}
        onChange={markStart}
        className="flex flex-1 flex-col gap-5"
        noValidate
      >
        <h1 className="pt-4 text-2xl font-bold">Isi data kamu dulu</h1>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Nama</span>
          <input
            className={field}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
          />
          {errors.name && <p className={errCls}>{errors.name}</p>}
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Nomor WhatsApp</span>
          <input
            className={field}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="tel"
            placeholder="08123456789"
          />
          {errors.phone && <p className={errCls}>{errors.phone}</p>}
        </label>

        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Mau tampil sebagai</legend>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["male", "Pria"],
                ["female", "Wanita"],
              ] as const
            ).map(([v, l]) => (
              <button
                type="button"
                key={v}
                aria-pressed={gender === v}
                onClick={() => setGender(v)}
                className={`rounded-2xl border px-4 py-3.5 font-semibold ${gender === v ? "border-[#0f3d3e] bg-[#0f3d3e] text-white" : "border-black/10 bg-white"}`}
              >
                {l}
              </button>
            ))}
          </div>
          {errors.gender && <p className={errCls}>{errors.gender}</p>}
        </fieldset>

        <div className="space-y-3 text-sm">
          <label className="flex gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0"
              checked={cDisplay}
              onChange={(e) => setCDisplay(e.target.checked)}
            />
            <span>{texts.display}</span>
          </label>
          {errors.display && <p className={errCls}>{errors.display}</p>}
          <label className="flex gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0"
              checked={cInterested}
              onChange={(e) => setCInterested(e.target.checked)}
            />
            <span>{texts.interested}</span>
          </label>
          <label className="flex gap-3">
            <input
              type="checkbox"
              className="mt-1 size-5 shrink-0"
              checked={cAge}
              onChange={(e) => setCAge(e.target.checked)}
            />
            <span>{texts.age}</span>
          </label>
          {errors.age && <p className={errCls}>{errors.age}</p>}
        </div>

        <div className="mt-auto pt-2">
          <Button type="submit">Lanjut</Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <h1 className="pt-4 text-2xl font-bold">Upload foto kamu</h1>
      <Card>
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>Wajah lurus ke depan</li>
          <li>Cahaya dari depan, jangan membelakangi lampu</li>
          <li>Satu orang saja</li>
          <li>Tanpa filter</li>
        </ul>
      </Card>

      {checking && (
        <div className="py-6 text-center">
          <Spinner />
          <p className="mt-3 text-sm">Lagi mengecek foto kamu...</p>
        </div>
      )}

      {photoError && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {photoError}
        </p>
      )}

      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.previewUrl}
          alt="Foto kamu"
          className="mx-auto max-h-80 rounded-2xl object-contain"
        />
      )}

      {!sending && (
        <div className="grid grid-cols-2 gap-3">
          <label className="cursor-pointer">
            <input
              type="file"
              accept="image/jpeg,image/png"
              capture="user"
              className="sr-only"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <span className="block rounded-2xl border border-[#0f3d3e]/30 bg-white px-4 py-3.5 text-center font-semibold text-[#0f3d3e]">
              Ambil foto
            </span>
          </label>
          <label className="cursor-pointer">
            <input
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              onChange={(e) => onFile(e.target.files?.[0])}
            />
            <span className="block rounded-2xl border border-[#0f3d3e]/30 bg-white px-4 py-3.5 text-center font-semibold text-[#0f3d3e]">
              Dari galeri
            </span>
          </label>
        </div>
      )}

      {sendError && (
        <p role="alert" className="rounded-2xl bg-red-50 p-4 text-sm text-red-800">
          {sendError}
        </p>
      )}

      <div className="mt-auto space-y-3 pt-2">
        <Button disabled={!photo || sending} onClick={send}>
          {sending ? "Mengirim..." : "Kirim foto"}
        </Button>
        <GhostButton disabled={sending} onClick={() => setStep(1)}>
          Kembali
        </GhostButton>
        <p className="text-center text-xs text-black/50">
          <Link href="/" className="underline">
            Ke halaman awal
          </Link>
        </p>
      </div>
    </div>
  );
}
