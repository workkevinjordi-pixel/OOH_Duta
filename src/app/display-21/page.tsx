import { Suspense } from "react";
import { Player } from "@/components/player";

const SCREEN: [number, number] = [1536, 768];

export const metadata = { title: "Display 2:1", robots: { index: false } };

/** Sama dengan /display, tetapi untuk layar 2:1. Gambar 2:1 memenuhi seluruh layar. */
export default function Display21Page() {
  return (
    <Suspense>
      <Player screen={SCREEN} layout="21" />
    </Suspense>
  );
}
