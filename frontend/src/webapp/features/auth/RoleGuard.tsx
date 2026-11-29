"use client";

import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect } from "react";
import { AdminEntryLoader } from "@/webapp/features/auth/AdminEntryLoader";
import {
  getHomeRouteForRole,
  useAuth,
} from "@/webapp/features/auth/AuthContext";
import type { UserRole } from "@/webapp/types/auth";

interface RoleGuardProps {
  allowedRoles: readonly UserRole[];
  children: React.ReactNode;
}

function RoleGuardInner({ allowedRoles, children }: RoleGuardProps) {
  const { user, status } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status === "loading") {
      return;
    }

    if (status === "unauthenticated" || !user) {
      if (pathname.startsWith("/admin")) {
        router.replace("/admin/acceso");
      } else {
        const nextParam = encodeURIComponent(pathname || "/");
        router.replace(`/login?next=${nextParam}`);
      }
      return;
    }

    if (!allowedRoles.includes(user.rol)) {
      router.replace(getHomeRouteForRole(user.rol));
    }
  }, [status, user, pathname, allowedRoles, router]);

  if (status === "loading") {
    return <AdminEntryLoader label="Verificando sesión..." />;
  }

  if (status === "unauthenticated" || !user) {
    return <AdminEntryLoader label="Redirigiendo al acceso..." />;
  }

  if (!allowedRoles.includes(user.rol)) {
    return <AdminEntryLoader label="Redirigiendo a tu espacio..." />;
  }

  return <>{children}</>;
}

export function RoleGuard({ allowedRoles, children }: RoleGuardProps) {
  return (
    <Suspense fallback={<AdminEntryLoader label="Cargando módulo..." />}>
      <RoleGuardInner allowedRoles={allowedRoles}>{children}</RoleGuardInner>
    </Suspense>
  );
}
