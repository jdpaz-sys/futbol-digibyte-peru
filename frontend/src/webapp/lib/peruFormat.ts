const MESES_CORTOS_ES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const;

export function formatSoles(amount: number, nonFiniteFallback = amount): string {
  const safe = Number.isFinite(amount) ? amount : nonFiniteFallback;
  return `S/ ${safe.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateLima(iso: string | null | undefined): string {
  if (!iso) {
    return "Sin vencimiento";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "Sin vencimiento";
  }
  const parts = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "numeric",
    year: "numeric",
  }).formatToParts(date);

  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const monthNum = Number(parts.find((p) => p.type === "month")?.value ?? "1");
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const monthLabel = MESES_CORTOS_ES[monthNum - 1] ?? "";
  return `${day} ${monthLabel} ${year}`.trim();
}

export function formatDateTimeLima(iso: string | null | undefined): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const datePart = formatDateLima(iso);
  const timePart = new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${datePart} · ${timePart}`;
}

export function toCentimos(amount: number): number {
  return Math.round(amount * 100);
}
