import type { Metadata } from "next";
import { RoleGuard } from "@/webapp/features/auth/RoleGuard";
import { AdminPlanesView } from "@/webapp/features/planes/AdminPlanesView";

export const metadata: Metadata = {
  title: "Planes de Suscripción",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminPlanesPage() {
  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN"]}>
      <AdminPlanesView />
    </RoleGuard>
  );
}
