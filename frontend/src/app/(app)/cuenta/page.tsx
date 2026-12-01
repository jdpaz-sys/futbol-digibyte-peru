import type { Metadata } from "next";
import { RoleGuard } from "@/webapp/features/auth/RoleGuard";
import { CuentaView } from "@/webapp/features/cuenta/CuentaView";

export const metadata: Metadata = {
  title: "Mi Cuenta",
  robots: {
    index: false,
    follow: false,
  },
};

export default function CuentaPage() {
  return (
    <RoleGuard allowedRoles={["SUPER_ADMIN", "DUENO", "RECEPCIONISTA", "JUGADOR"]}>
      <CuentaView />
    </RoleGuard>
  );
}
