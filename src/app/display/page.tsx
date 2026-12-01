import { Suspense } from "react";
import { Player } from "@/components/player";

export const metadata = { title: "Display", robots: { index: false } };

/** Layar yang ditampilkan di DOOH. Sama dengan /player, dengan alamat yang lebih mudah diingat. */
export default function DisplayPage() {
  return (
    <Suspense>
      <Player />
    </Suspense>
  );
}
