import type { Metadata } from "next";
import { AdminComplejosView } from "@/webapp/features/admin/AdminComplejosView";
import { RoleGuard } from "@/webapp/features/auth/RoleGuard";

export const metadata: Metadata = {
  title: "Complejos Afiliados",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminComplejosPage() {
  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AdminComplejosView />
    </RoleGuard>
  );
}
