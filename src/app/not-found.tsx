import Link from "next/link";

export default function NotFound() {
  return (
    <div className="m-auto text-center">
      <h1 className="text-2xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-black/70">Cek lagi link yang kamu buka.</p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-2xl bg-[#0f3d3e] px-6 py-3 font-semibold text-white"
      >
        Ke halaman awal
      </Link>
    </div>
  );
}
