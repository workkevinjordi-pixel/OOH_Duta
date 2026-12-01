import { Suspense } from "react";
import { AdminApp } from "@/components/admin/admin-app";

export const metadata = { title: "Admin", robots: { index: false } };

export default function AdminPage() {
  return (
    <Suspense>
      <AdminApp />
    </Suspense>
  );
}
