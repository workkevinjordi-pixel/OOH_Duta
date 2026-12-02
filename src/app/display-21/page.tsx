import { Suspense } from "react";
import { Player } from "@/components/player";

/** Area gambar utama 768x384 di tengah layar 2:1. Resolusi layar bisa diganti lewat ?screen=WxH. */
const AREA: [number, number] = [768, 384];
const SCREEN: [number, number] = [1536, 768];

export const metadata = { title: "Display 2:1", robots: { index: false } };

/** Sama dengan /display, tetapi untuk layar 2:1: gambar utama 768x384 piksel di tengah, sisanya hitam. */
export default function Display21Page() {
  return (
    <Suspense>
      <Player screen={SCREEN} area={AREA} layout="21" />
    </Suspense>
  );
}
