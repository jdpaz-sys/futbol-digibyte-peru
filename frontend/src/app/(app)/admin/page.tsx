import type { Metadata } from "next";
import { AdminResumenView } from "@/webapp/features/admin/AdminResumenView";
import { RoleGuard } from "@/webapp/features/auth/RoleGuard";

export const metadata: Metadata = {
  title: "Resumen Administrativo",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminResumenPage() {
  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AdminResumenView />
    </RoleGuard>
  );
}
