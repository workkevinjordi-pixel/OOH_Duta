import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Liat dirimu di depan rumah impian | Grand Rivera",
  description: "Foto kamu bisa tayang di billboard digital Grand Rivera.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f3d3e" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full bg-[#f6f3ec] text-[#14201f]">
        <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
          {children}
        </main>
      </body>
    </html>
  );
}
