import type { AdItem, PlayItem, UgcItem } from "./sequence";

export interface PickState {
  adIndex: number;
  /** Berapa foto yang sudah tayang sejak iklan terakhir */
  ugcStreak: number;
  /** Foto yang sudah tayang di putaran ini (direset tiap iklan) */
  loopShown: Set<string>;
  /** Slide berikutnya wajib iklan: saat layar baru dibuka, atau setelah iklan dengan `chain` */
  startWithAd: boolean;
}

export const newPickState = (): PickState => ({
  adIndex: 0,
  ugcStreak: 0,
  loopShown: new Set(),
  startWithAd: true,
});

/**
 * Slideshow OOH: iklan, lalu foto pengunjung yang siap (maksimal `ugcSlotsPerLoop` per putaran),
 * lalu iklan lagi, dan seterusnya. Foto baru yang disetujui masuk di putaran berikutnya paling lambat
 * setelah satu iklan selesai. Tanpa iklan, foto diputar terus bergantian.
 */
export function pickNext(
  state: PickState,
  data: { ads: AdItem[]; ugc: UgcItem[] },
  cfg: { ugcSlotsPerLoop: number; ugcSlotSeconds: number },
): PlayItem | null {
  const hasAds = data.ads.length > 0;
  let candidates = data.ugc.filter((u) => !state.loopShown.has(u.id));

  // Tanpa iklan: semua foto sudah tayang, mulai lagi dari awal
  if (!hasAds && candidates.length === 0 && data.ugc.length > 0) {
    state.loopShown.clear();
    state.ugcStreak = 0;
    candidates = data.ugc;
  }

  const wantUgc =
    candidates.length > 0 &&
    !(state.startWithAd && hasAds) &&
    (!hasAds || state.ugcStreak < cfg.ugcSlotsPerLoop);

  if (wantUgc) {
    const u = candidates[0];
    state.loopShown.add(u.id);
    state.ugcStreak += 1;
    return {
      kind: "ugc",
      key: `ugc-${u.id}`,
      id: u.id,
      url: u.url,
      seconds: cfg.ugcSlotSeconds,
      fresh: u.fresh ?? true,
      ...(u.qrSide ? { qrSide: u.qrSide } : {}),
    };
  }
  if (hasAds) {
    const a = data.ads[state.adIndex % data.ads.length];
    state.adIndex += 1;
    state.ugcStreak = 0;
    state.loopShown.clear();
    state.startWithAd = a.chain === true;
    return { kind: "ad", key: `ad-${a.url}`, url: a.url, seconds: a.seconds, qr: a.qr };
  }
  return null;
}
