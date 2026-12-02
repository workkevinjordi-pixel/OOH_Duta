import { Suspense } from "react";
import { Player } from "@/components/player";

const STAGE: [number, number] = [768, 384];

export const metadata = { title: "Display 2:1", robots: { index: false } };

/** Sama dengan /display, tetapi layar berbentuk 2:1 768x384 piksel. Di jendela lain diberi pita hitam. */
export default function Display21Page() {
  return (
    <Suspense>
      <Player stage={STAGE} layout="21" />
    </Suspense>
  );
}
