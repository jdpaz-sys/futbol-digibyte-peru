"use client";

import { ArrowUpRight, LogIn, LogOut } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SITE_CONFIG } from "@/shared/site-config";
import {
  isNavItemActive,
  type NavItemConfig,
} from "@/webapp/components/BottomNav";
import { useAuth } from "@/webapp/features/auth/AuthContext";

interface SidebarProps {
  items: readonly NavItemConfig[];
  pathname: string;
}

function getRoleBadgeLabel(rol: string | undefined): string {
  if (rol === "SUPER_ADMIN") {
    return "Super Admin";
  }
  if (rol === "DUENO") {
    return "Panel Dueño";
  }
  if (rol === "RECEPCIONISTA") {
    return "Recepcionista";
  }
  if (rol === "JUGADOR") {
    return "Jugador";
  }
  return "Acceso Invitado";
}

function getInitials(name: string | undefined): string {
  if (!name) {
    return "FD";
  }
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "FD";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Sidebar({ items, pathname }: SidebarProps) {
  const { user, isAuthenticated, signOut } = useAuth();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  const handleLogout = async () => {
    if (signingOut) {
      return;
    }
    setSigningOut(true);
    const wasAdmin = user?.rol === "SUPER_ADMIN";
    try {
      await signOut();
      router.replace(wasAdmin ? "/admin/acceso" : "/login");
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <aside
      aria-label="Navegación lateral escritorio"
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex"
    >
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC]">
          <Image
            src={SITE_CONFIG.media.logo}
            alt={SITE_CONFIG.shortName}
            width={28}
            height={28}
            className="h-7 w-7 object-contain"
          />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#0F172A]">
            {SITE_CONFIG.name}
          </p>
          <span className="inline-flex items-center rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
            {getRoleBadgeLabel(user?.rol)}
          </span>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {items.map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                active
                  ? "bg-[#1E40AF] text-white shadow-xs"
                  : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              }`}
            >
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  active ? "text-white" : "text-[#64748B]"
                }`}
                strokeWidth={active ? 2.2 : 1.9}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-3">
          <Link
            href="/"
            className="flex min-h-[44px] items-center justify-between rounded-xl px-3.5 py-2 text-xs font-medium text-[#64748B] transition-colors hover:bg-[#F8FAFC] hover:text-[#0F172A]"
          >
            <span>Sitio principal</span>
            <ArrowUpRight className="h-4 w-4 shrink-0" />
          </Link>
        </div>
      </nav>

      <div className="border-t border-slate-200 p-3.5">
        {isAuthenticated && user ? (
          <div className="space-y-2.5">
            <Link
              href="/cuenta"
              className="flex min-h-[48px] items-center gap-3 rounded-xl p-2 transition-colors hover:bg-[#F8FAFC]"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-xs font-bold text-[#059669] ring-1 ring-[#A7F3D0]">
                {getInitials(user.nombre_completo)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[#0F172A]">
                  {user.nombre_completo}
                </p>
                <p className="truncate text-xs text-[#64748B]">{user.email}</p>
              </div>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#475569] transition-colors hover:border-[#FECDD3] hover:bg-[#FFF1F2] hover:text-[#DC2626] disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              <span>{signingOut ? "Cerrando sesión..." : "Cerrar sesión"}</span>
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
          >
            <LogIn className="h-4 w-4" />
            <span>Iniciar sesión</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
