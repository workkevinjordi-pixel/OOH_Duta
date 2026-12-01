import { Suspense } from "react";
import { Player } from "@/components/player";

export const metadata = { title: "Player", robots: { index: false } };

export default function PlayerPage() {
  return (
    <Suspense>
      <Player />
    </Suspense>
  );
}
