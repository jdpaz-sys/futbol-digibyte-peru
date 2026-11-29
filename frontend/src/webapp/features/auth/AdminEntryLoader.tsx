"use client";

import Image from "next/image";
import { SITE_CONFIG } from "@/shared/site-config";

interface AdminEntryLoaderProps {
  label?: string;
}

export function AdminEntryLoader({
  label = "Cargando espacio seguro...",
}: AdminEntryLoaderProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F8FAFC] px-6"
    >
      <div className="fixed inset-x-0 top-0 h-1 overflow-hidden bg-[#E2E8F0]">
        <div
          className="fdp-gpu-loader-bar h-full w-1/2 rounded-full"
          style={{
            backgroundImage: "linear-gradient(90deg, #1E40AF 0%, #10B981 100%)",
          }}
        />
      </div>

      <div className="flex flex-col items-center gap-3.5">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_10px_rgba(15,23,42,0.05)]">
          <Image
            src={SITE_CONFIG.media.logo}
            alt={SITE_CONFIG.shortName}
            width={36}
            height={36}
            priority
            className="h-9 w-9 object-contain"
          />
        </div>
        <p className="text-sm font-medium text-[#475569]">{label}</p>
      </div>
    </div>
  );
}
