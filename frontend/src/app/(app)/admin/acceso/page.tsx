import type { Metadata } from "next";
import { AdminAccesoView } from "@/webapp/features/admin/AdminAccesoView";

export const metadata: Metadata = {
  title: "Acceso administrativo",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminAccesoPage() {
  return <AdminAccesoView />;
}
