"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { BottomNav, resolveNavItems } from "@/webapp/components/BottomNav";
import { Sidebar } from "@/webapp/components/Sidebar";
import { useAuth } from "@/webapp/features/auth/AuthContext";

const CHROMELESS_PATHS = new Set(["/admin/acceso", "/login", "/registro"]);

function isChromelessRoute(pathname: string): boolean {
  return CHROMELESS_PATHS.has(pathname);
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, status, isAuthenticated } = useAuth();

  if (isChromelessRoute(pathname)) {
    return (
      <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]">{children}</div>
    );
  }

  // En rutas /admin/* ocultamos navegación de invitado mientras hidrata o redirige RoleGuard
  const isAdminPathWithoutAdminSession =
    pathname.startsWith("/admin") &&
    (status !== "authenticated" || user?.rol !== "SUPER_ADMIN");

  if (isAdminPathWithoutAdminSession) {
    return (
      <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]">{children}</div>
    );
  }

  const navItems = resolveNavItems(user?.rol ?? null, isAuthenticated);

  return (
    <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]">
      <Sidebar items={navItems} pathname={pathname} />
      <div
        className="min-h-dvh lg:pl-64"
        style={{
          paddingBottom: "calc(76px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-4 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
      <BottomNav items={navItems} pathname={pathname} />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#F8FAFC] text-[#0F172A]">{children}</div>
      }
    >
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
