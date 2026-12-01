"use client";

import {
  Building2,
  CalendarCheck2,
  CalendarClock,
  Compass,
  LayoutGrid,
  type LucideIcon,
  Tag,
  User,
  UserCog,
} from "lucide-react";
import Link from "next/link";
import type { UserRole } from "@/webapp/types/auth";

export interface NavItemConfig {
  label: string;
  href: string;
  icon: LucideIcon;
  exact?: boolean;
}

export function resolveNavItems(
  rol: UserRole | null,
  isAuthenticated: boolean
): NavItemConfig[] {
  if (rol === "SUPER_ADMIN") {
    return [
      { label: "Resumen", href: "/admin", icon: LayoutGrid, exact: true },
      { label: "Complejos", href: "/admin/complejos", icon: Building2 },
      { label: "Planes", href: "/admin/planes", icon: Tag },
      { label: "Cuenta", href: "/cuenta", icon: UserCog },
    ];
  }

  if (rol === "DUENO") {
    return [
      { label: "Inicio", href: "/dueno", icon: CalendarClock },
      { label: "Cuenta", href: "/cuenta", icon: UserCog },
    ];
  }

  if (rol === "RECEPCIONISTA") {
    return [{ label: "Cuenta", href: "/cuenta", icon: UserCog }];
  }

  return [
    { label: "Explorar", href: "/explorar", icon: Compass },
    { label: "Reservas", href: "/mis-reservas", icon: CalendarCheck2 },
    {
      label: "Cuenta",
      href: isAuthenticated ? "/cuenta" : "/login",
      icon: User,
    },
  ];
}

export function isNavItemActive(
  pathname: string,
  item: NavItemConfig
): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

interface BottomNavProps {
  items: readonly NavItemConfig[];
  pathname: string;
}

export function BottomNav({ items, pathname }: BottomNavProps) {
  return (
    <nav
      aria-label="Navegación principal móvil"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/98 backdrop-blur-sm lg:hidden"
      style={{
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <ul
        className="mx-auto grid h-16 max-w-lg items-stretch px-2"
        style={{
          gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => {
          const active = isNavItemActive(pathname, item);
          const Icon = item.icon;
          return (
            <li key={item.href} className="flex">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[44px] w-full flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? "text-[#1E40AF]"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-0.5 w-8 rounded-b-full bg-[#1E40AF]"
                  />
                )}
                <Icon
                  className="h-5 w-5 shrink-0"
                  strokeWidth={active ? 2.4 : 1.9}
                />
                <span className="truncate leading-none">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
