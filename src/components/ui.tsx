import type { ComponentProps, ReactNode } from "react";

export function Button({ className = "", ...p }: ComponentProps<"button">) {
  return (
    <button
      {...p}
      className={`w-full rounded-2xl bg-[#0f3d3e] px-5 py-4 text-base font-semibold text-white transition active:scale-[0.99] disabled:opacity-50 ${className}`}
    />
  );
}

export function GhostButton({ className = "", ...p }: ComponentProps<"button">) {
  return (
    <button
      {...p}
      className={`w-full rounded-2xl border border-[#0f3d3e]/30 bg-white px-5 py-4 text-base font-semibold text-[#0f3d3e] transition active:scale-[0.99] disabled:opacity-50 ${className}`}
    />
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">{children}</div>;
}

export function Spinner() {
  return (
    <div
      role="status"
      aria-label="Memuat"
      className="mx-auto size-10 animate-spin rounded-full border-4 border-[#0f3d3e]/20 border-t-[#0f3d3e]"
    />
  );
}
