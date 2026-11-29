import type { Viewport } from "next";
import { AppShell } from "@/webapp/components/AppShell";
import { AuthProvider } from "@/webapp/features/auth/AuthContext";

export const viewport: Viewport = {
  themeColor: "#F8FAFC",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function WebAppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div className="webapp-root min-h-dvh bg-[#F8FAFC] text-[#0F172A]">
      <AuthProvider>
        <AppShell>{children}</AppShell>
      </AuthProvider>
    </div>
  );
}
