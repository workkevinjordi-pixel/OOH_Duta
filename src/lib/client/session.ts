"use client";

const SID = "gr-session-id";
const CTX = "gr-ctx";

export interface Ctx {
  property: string;
  location: string;
  utm: Record<string, string>;
}

export function getSessionId(): string {
  let id = sessionStorage.getItem(SID);
  if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem(SID, id);
  }
  return id;
}

/** Baca p, loc, dan utm_* dari URL dan simpan di session (plan bagian 8). Tanpa parameter, pakai yang tersimpan. */
export function captureCtx(search: URLSearchParams): Ctx {
  const stored = getCtx();
  const utm: Record<string, string> = { ...stored.utm };
  search.forEach((v, k) => {
    if (k.startsWith("utm_")) utm[k] = v.slice(0, 100);
  });
  const ctx: Ctx = {
    property: search.get("p") || stored.property,
    location: search.get("loc") || stored.location,
    utm,
  };
  sessionStorage.setItem(CTX, JSON.stringify(ctx));
  return ctx;
}

export function getCtx(): Ctx {
  try {
    const raw = sessionStorage.getItem(CTX);
    if (raw) return JSON.parse(raw) as Ctx;
  } catch {}
  return { property: "grand-rivera", location: "", utm: {} };
}

export function track(name: string, props: Record<string, unknown> = {}, token?: string): void {
  const ctx = getCtx();
  void fetch("/api/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      session_id: getSessionId(),
      token,
      props: { ...props, loc: ctx.location, ...ctx.utm },
    }),
    keepalive: true,
  }).catch(() => {});
}
