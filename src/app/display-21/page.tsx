import { Suspense } from "react";
import { Player } from "@/components/player";

export const metadata = { title: "Display 2:1", robots: { index: false } };

/** Sama dengan /display, tetapi layar berbentuk 2:1 (mis. 1920x960). Di jendela lain diberi pita hitam. */
export default function Display21Page() {
  return (
    <Suspense>
      <Player ratio={2} layout="21" />
    </Suspense>
  );
}
