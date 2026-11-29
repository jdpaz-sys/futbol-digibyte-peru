import type { Metadata } from "next";
import { AdminComplejosPlaceholderView } from "@/webapp/features/admin/AdminComplejosPlaceholderView";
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
      <AdminComplejosPlaceholderView />
    </RoleGuard>
  );
}
