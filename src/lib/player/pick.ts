import type { AdItem, PlayItem, UgcItem } from "./sequence";

export interface PickState {
  adIndex: number;
  /** Berapa foto pengunjung berturut-turut yang sudah tayang sejak iklan terakhir */
  ugcStreak: number;
  /** id foto yang sudah ditampilkan di sesi ini, supaya tidak tayang dobel sebelum status `aired` tercatat */
  shown: Set<string>;
}

export const newPickState = (): PickState => ({ adIndex: 0, ugcStreak: 0, shown: new Set() });

/**
 * Pilih item berikutnya setiap kali layar berganti, supaya foto yang baru disetujui moderator
 * langsung masuk giliran tayang tanpa menunggu satu putaran selesai.
 * Setelah `ugcSlotsPerLoop` foto berturut-turut, satu iklan reguler disisipkan (kalau ada).
 */
export function pickNext(
  state: PickState,
  data: { ads: AdItem[]; ugc: UgcItem[] },
  cfg: { ugcSlotsPerLoop: number; ugcSlotSeconds: number },
): PlayItem | null {
  const fresh = data.ugc.filter((u) => !state.shown.has(u.id));
  const wantUgc =
    fresh.length > 0 && (state.ugcStreak < cfg.ugcSlotsPerLoop || data.ads.length === 0);

  if (wantUgc) {
    const u = fresh[0];
    state.shown.add(u.id);
    state.ugcStreak += 1;
    return { kind: "ugc", key: `ugc-${u.id}`, id: u.id, url: u.url, seconds: cfg.ugcSlotSeconds };
  }
  if (data.ads.length > 0) {
    const a = data.ads[state.adIndex % data.ads.length];
    state.adIndex += 1;
    state.ugcStreak = 0;
    return {
      kind: "ad",
      key: `ad-${a.url}`,
      url: a.url,
      seconds: a.seconds,
      qr: a.qr,
    };
  }
  return null;
}
