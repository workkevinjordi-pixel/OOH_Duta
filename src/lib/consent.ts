/** Teks consent berversi (plan bagian 7). Ubah teks = naikkan versi. */
export const CONSENT_VERSION = "2026-12-v1";

export function consentTexts(retentionDays: number) {
  return {
    display: `Saya setuju foto saya diproses dan ditampilkan di billboard digital Grand Rivera pada periode campaign. Foto saya akan dihapus dari server paling lambat ${retentionDays} hari setelah ditayangkan dan tidak digunakan untuk keperluan lain.`,
    interested:
      "Saya tertarik dengan properti Grand Rivera dan bersedia dihubungi melalui WhatsApp.",
    age: "Saya berusia 17 tahun ke atas dan foto yang saya unggah adalah foto saya sendiri.",
  } as const;
}
