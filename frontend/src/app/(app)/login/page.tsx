import type { Metadata } from "next";
import { PublicLoginPlaceholderView } from "@/webapp/features/auth/PublicLoginPlaceholderView";

export const metadata: Metadata = {
  title: "Iniciar Sesión",
  description:
    "Ingreso para jugadores y dueños de complejos deportivos afiliados.",
};

export default function LoginPage() {
  return <PublicLoginPlaceholderView />;
}
