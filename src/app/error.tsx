"use client";

import { Button } from "@/components/ui";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="m-auto w-full text-center">
      <h1 className="text-2xl font-bold">Ada kendala di sisi kami</h1>
      <p className="mt-3 text-black/70">
        Coba muat ulang. Kalau masih sama, tunggu sebentar lalu coba lagi.
      </p>
      <div className="mt-6">
        <Button onClick={() => retry()}>Coba lagi</Button>
      </div>
    </div>
  );
}
