"use client";

import {
  AlarmClock,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Ban,
  Building2,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  KeyRound,
  Mail,
  MapPin,
  Phone,
  Plus,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  type FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ADMIN_CACHE_KEYS,
  buildAdminComplejoDetailKey,
  buildAdminComplejosListKey,
  createAdminComplejo,
  getAdminComplejo,
  listAdminComplejos,
  listAdminPlanes,
  renovarAdminSuscripcion,
  updateAdminSuscripcionEstado,
} from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import { useSubmitLock } from "@/webapp/hooks/useSubmitLock";
import type {
  ComplejoItem,
  EstadoHistorialSuscripcion,
  EstadoSuscripcion,
  ListComplejosParams,
  Plan,
  PlanPeriodicidad,
  SuscripcionHistorialItem,
} from "@/webapp/types/admin";
import { ApiClientError, isAbortError } from "@/webapp/types/api";

type EstadoFilter = "TODOS" | EstadoSuscripcion;
type DetailOperationTab = "renovar" | "estado" | null;

interface EphemeralCreatedCredentials {
  complejoNombre: string;
  slug: string;
  duenoNombre: string;
  email: string;
  password: string;
}

const PAGE_LIMIT = 20;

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

const METODOS_PAGO_SAAS = [
  { value: "", label: "Sin especificar" },
  { value: "YAPE", label: "Yape" },
  { value: "PLIN", label: "Plin" },
  { value: "TRANSFERENCIA", label: "Transferencia bancaria" },
  { value: "EFECTIVO", label: "Efectivo" },
  { value: "TARJETA", label: "Tarjeta" },
  { value: "CORTESIA", label: "Cortesía / Prueba" },
] as const;

const FILTER_CHIPS: readonly { id: EstadoFilter; label: string }[] = [
  { id: "TODOS", label: "Todos" },
  { id: "ACTIVA", label: "Activa" },
  { id: "PRUEBA", label: "Prueba" },
  { id: "VENCIDA", label: "Vencida" },
  { id: "SUSPENDIDA", label: "Suspendida" },
];

const ESTADOS_SUSCRIPCION_OPTIONS: readonly {
  value: EstadoSuscripcion;
  label: string;
}[] = [
  { value: "ACTIVA", label: "Activa" },
  { value: "PRUEBA", label: "Prueba" },
  { value: "VENCIDA", label: "Vencida" },
  { value: "SUSPENDIDA", label: "Suspendida" },
];

const EMAIL_SIMPLE_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@.]+$/;
const SLUG_FORMAT_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function requiresPriceReason(amount: string, plan: Plan | null): boolean {
  return (
    plan !== null &&
    amount.trim() !== "" &&
    Number.isFinite(Number(amount)) &&
    Math.round(Number(amount) * 100) !== Math.round(plan.precio * 100)
  );
}

function subscriptionFieldErrors(error: ApiClientError): Record<string, string> {
  const fields = { ...error.details };
  if (error.status === 400 && !fields.observaciones && fields.motivo) {
    fields.observaciones = fields.motivo;
  }
  return fields;
}

function formatSoles(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `S/ ${safe.toLocaleString("es-PE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLima(iso: string | null | undefined): string {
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

function formatDateTimeLima(iso: string | null | undefined): string {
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

function isPastDate(iso: string | null | undefined): boolean {
  if (!iso) {
    return false;
  }
  const ts = new Date(iso).getTime();
  return Number.isFinite(ts) && ts < Date.now();
}

function isExpiringWithin7Days(complejo: ComplejoItem): boolean {
  if (
    complejo.estado_suscripcion !== "ACTIVA" &&
    complejo.estado_suscripcion !== "PRUEBA"
  ) {
    return false;
  }
  if (!complejo.suscripcion_vence_at) {
    return false;
  }
  const ts = new Date(complejo.suscripcion_vence_at).getTime();
  if (!Number.isFinite(ts)) {
    return false;
  }
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  return ts >= now && ts <= now + sevenDaysMs;
}

function getExpirationPrefix(
  estado: EstadoSuscripcion,
  venceAt: string | null
): string {
  if (!venceAt) {
    return "Vigencia:";
  }
  if (estado === "VENCIDA" || isPastDate(venceAt)) {
    return "Venció:";
  }
  return "Vence:";
}

function deriveSlugPreview(nombre: string): string {
  const normalized = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
  return normalized || "complejo-el-golazo";
}

function validatePhoneClient(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 7 || trimmed.length > 20) {
    return false;
  }
  let digits = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch >= "0" && ch <= "9") {
      digits += 1;
    } else if (ch === "+" && i === 0) {
      continue;
    } else if (ch === " " || ch === "-") {
      continue;
    } else {
      return false;
    }
  }
  return digits >= 7 && digits <= 15;
}

function generateSecurePassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "#!@*";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(12);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 100000);
    }
  }

  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < 12; i += 1) {
    chars.push(all[bytes[i] % all.length]);
  }

  return chars.join("");
}

function formatPlanOptionLabel(plan: Plan): string {
  const unidadLabel =
    plan.unidad_duracion === "MESES"
      ? plan.cantidad_duracion === 1
        ? "1 mes"
        : `${plan.cantidad_duracion} meses`
      : plan.cantidad_duracion === 1
        ? "1 día"
        : `${plan.cantidad_duracion} días`;
  return `${plan.nombre} (${plan.periodicidad}) — ${formatSoles(plan.precio)} · ${unidadLabel}`;
}

function EstadoSuscripcionBadge({
  estado,
}: {
  estado: EstadoHistorialSuscripcion;
}) {
  if (estado === "ACTIVA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#059669]">
        Activa
      </span>
    );
  }
  if (estado === "PRUEBA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#DBEAFE] px-2.5 py-1 text-xs font-bold text-[#1E40AF]">
        Prueba
      </span>
    );
  }
  if (estado === "VENCIDA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#B45309]">
        Vencida
      </span>
    );
  }
  if (estado === "SUSPENDIDA") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-[#64748B] px-2.5 py-1 text-xs font-bold text-white">
        Suspendida
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold text-[#334155]">
      Cancelada
    </span>
  );
}

function ComplejoEstadoCircleIcon({ estado }: { estado: EstadoSuscripcion }) {
  if (estado === "ACTIVA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] text-[#10B981] ring-1 ring-[#A7F3D0]/70">
        <Building2 className="h-5 w-5" />
      </div>
    );
  }
  if (estado === "PRUEBA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#BFDBFE]/80">
        <FlaskConical className="h-5 w-5" />
      </div>
    );
  }
  if (estado === "VENCIDA") {
    return (
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FFFBEB] text-[#D97706] ring-1 ring-[#FDE68A]">
        <AlertTriangle className="h-5 w-5" />
      </div>
    );
  }
  return (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569] ring-1 ring-[#E2E8F0]">
      <Ban className="h-5 w-5" />
    </div>
  );
}

function PeriodicidadTag({
  periodicidad,
}: {
  periodicidad: PlanPeriodicidad;
}) {
  if (periodicidad === "PRUEBA") {
    return (
      <span className="inline-flex items-center rounded-md bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1E40AF]">
        PRUEBA
      </span>
    );
  }
  if (periodicidad === "ANUAL") {
    return (
      <span className="inline-flex items-center rounded-md bg-[#1E40AF] px-2 py-0.5 text-[11px] font-bold text-white">
        ANUAL
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#059669]">
      MENSUAL
    </span>
  );
}

function ComplejosListSkeleton() {
  return (
    <div aria-busy="true">
      {/* Skeleton Móvil (< lg) */}
      <div className="space-y-3 lg:hidden">
        {[0, 1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex animate-pulse items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4"
          >
            <div className="h-12 w-12 shrink-0 rounded-full bg-slate-200/80" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="h-4 w-36 rounded bg-slate-200/90" />
                <div className="h-6 w-16 rounded-full bg-slate-100" />
              </div>
              <div className="h-3.5 w-28 rounded bg-slate-100" />
              <div className="h-3.5 w-32 rounded bg-slate-200/70" />
            </div>
          </div>
        ))}
      </div>

      {/* Skeleton Escritorio (>= lg) */}
      <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white lg:block">
        <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5">
          <div className="grid grid-cols-6 gap-4">
            {[0, 1, 2, 3, 4, 5].map((col) => (
              <div key={col} className="h-3.5 w-20 rounded bg-slate-200/80" />
            ))}
          </div>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="grid animate-pulse grid-cols-6 items-center gap-4 px-5 py-4"
            >
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-slate-200/80" />
                <div className="space-y-1.5">
                  <div className="h-4 w-32 rounded bg-slate-200/90" />
                  <div className="h-3 w-24 rounded bg-slate-100" />
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="h-4 w-28 rounded bg-slate-200/80" />
                <div className="h-3 w-36 rounded bg-slate-100" />
              </div>
              <div className="h-4 w-24 rounded bg-slate-200/70" />
              <div className="h-4 w-24 rounded bg-slate-200/70" />
              <div className="h-6 w-20 rounded-full bg-slate-100" />
              <div className="ml-auto h-9 w-24 rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ComplejoDetailSkeleton() {
  return (
    <div className="space-y-5 p-5" aria-busy="true">
      <div className="animate-pulse space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
        <div className="flex items-center gap-2">
          <div className="h-6 w-20 rounded-full bg-slate-200/90" />
          <div className="h-6 w-20 rounded-full bg-slate-200/70" />
        </div>
        <div className="h-4 w-48 rounded bg-slate-200/80" />
        <div className="h-4 w-36 rounded bg-slate-200/70" />
      </div>

      <div className="animate-pulse space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-white p-4">
        <div className="h-3.5 w-28 rounded bg-slate-200/80" />
        <div className="h-4 w-44 rounded bg-slate-200/90" />
        <div className="h-3.5 w-40 rounded bg-slate-100" />
      </div>

      <div className="grid animate-pulse grid-cols-2 gap-2.5">
        <div className="h-11 rounded-xl bg-slate-200/80" />
        <div className="h-11 rounded-xl bg-slate-200/80" />
      </div>

      <div className="animate-pulse space-y-3">
        <div className="h-4 w-40 rounded bg-slate-200/80" />
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="h-20 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC]"
          />
        ))}
      </div>
    </div>
  );
}

function NewComplejoQueryTrigger({
  onOpenCreate,
}: {
  onOpenCreate: () => void;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const nuevoParam = searchParams.get("nuevo");

  useEffect(() => {
    if (nuevoParam === "1") {
      onOpenCreate();
      router.replace("/admin/complejos", { scroll: false });
    }
  }, [nuevoParam, onOpenCreate, router]);

  return null;
}

export function AdminComplejosView() {
  const acquireCreateSubmit = useSubmitLock();
  const acquireDetailSubmit = useSubmitLock();
  // Filtros y paginación del listado
  const [estadoFilter, setEstadoFilter] = useState<EstadoFilter>("TODOS");
  const [porVencer7Dias, setPorVencer7Dias] = useState(false);
  const [page, setPage] = useState(1);

  // Avisos efímeros (en memoria)
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] =
    useState<EphemeralCreatedCredentials | null>(null);
  const [credentialsCopied, setCredentialsCopied] = useState(false);

  // Estado Drawer "+ Nuevo complejo"
  const [createOpen, setCreateOpen] = useState(false);
  const [createNombre, setCreateNombre] = useState("");
  const [createSlug, setCreateSlug] = useState("");
  const [createDescripcion, setCreateDescripcion] = useState("");
  const [createTelefonoContacto, setCreateTelefonoContacto] = useState("");
  const [createDepartamento, setCreateDepartamento] = useState("Lima");
  const [createProvincia, setCreateProvincia] = useState("Huaura");
  const [createDistrito, setCreateDistrito] = useState("Huacho");
  const [createPlanId, setCreatePlanId] = useState("");
  const [createMontoCobrado, setCreateMontoCobrado] = useState("");
  const [createMontoTouched, setCreateMontoTouched] = useState(false);
  const [createMetodoPago, setCreateMetodoPago] = useState("");
  const [createReferenciaPago, setCreateReferenciaPago] = useState("");
  const [createObservaciones, setCreateObservaciones] = useState("");

  // Datos del Dueño en alta atómica
  const [duenoNombre, setDuenoNombre] = useState("");
  const [duenoEmail, setDuenoEmail] = useState("");
  const [duenoTelefono, setDuenoTelefono] = useState("");
  const [duenoPassword, setDuenoPassword] = useState("");
  const [duenoConfirmPassword, setDuenoConfirmPassword] = useState("");
  const [showCreatePassword, setShowCreatePassword] = useState(false);

  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string>
  >({});
  const [createGeneralError, setCreateGeneralError] = useState<string | null>(
    null
  );
  const [creating, setCreating] = useState(false);

  // Estado Drawer Detalle y Gestión
  const [selectedComplejoId, setSelectedComplejoId] = useState<string | null>(
    null
  );
  const [activeOperation, setActiveOperation] =
    useState<DetailOperationTab>(null);
  const [detailInlineNotice, setDetailInlineNotice] = useState<string | null>(
    null
  );

  // Sub-formulario: Renovar suscripción
  const [renovarPlanId, setRenovarPlanId] = useState("");
  const [renovarMontoCobrado, setRenovarMontoCobrado] = useState("");
  const [renovarMontoTouched, setRenovarMontoTouched] = useState(false);
  const [renovarMetodoPago, setRenovarMetodoPago] = useState("");
  const [renovarReferenciaPago, setRenovarReferenciaPago] = useState("");
  const [renovarObservaciones, setRenovarObservaciones] = useState("");
  const [renovarFieldErrors, setRenovarFieldErrors] = useState<
    Record<string, string>
  >({});
  const [renovarGeneralError, setRenovarGeneralError] = useState<string | null>(
    null
  );
  const [renovando, setRenovando] = useState(false);

  // Sub-formulario: Cambiar estado
  const [nuevoEstado, setNuevoEstado] = useState<EstadoSuscripcion>("ACTIVA");
  const [cambioMotivo, setCambioMotivo] = useState("");
  const [estadoFieldErrors, setEstadoFieldErrors] = useState<
    Record<string, string>
  >({});
  const [estadoGeneralError, setEstadoGeneralError] = useState<string | null>(
    null
  );
  const [cambiandoEstado, setCambiandoEstado] = useState(false);

  // Referencias para abortar mutaciones y limpiar timers sin fugas
  const createAbortRef = useRef<AbortController | null>(null);
  const detailMutationAbortRef = useRef<AbortController | null>(null);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const createFormScrollRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    return () => {
      createAbortRef.current?.abort();
      detailMutationAbortRef.current?.abort();
      if (bannerTimerRef.current) {
        clearTimeout(bannerTimerRef.current);
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const showTransientBanner = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
    }
    bannerTimerRef.current = setTimeout(() => {
      setFeedbackBanner(null);
    }, 4000);
  }, []);

  // Parámetros memoizados para GET /api/v1/admin/complejos
  const listParams = useMemo<ListComplejosParams>(
    () => ({
      estado_suscripcion: estadoFilter === "TODOS" ? undefined : estadoFilter,
      por_vencer_dias: porVencer7Dias ? 7 : undefined,
      page,
      limit: PAGE_LIMIT,
    }),
    [estadoFilter, porVencer7Dias, page]
  );

  const listKey = useMemo(
    () => buildAdminComplejosListKey(listParams),
    [listParams]
  );

  const fetchComplejos = useCallback(
    (signal: AbortSignal) => listAdminComplejos(listParams, signal),
    [listParams]
  );

  const {
    data: listResponse,
    error: listError,
    isLoading: isListLoading,
    isValidating: isListValidating,
    revalidate: revalidateList,
  } = useSwrResource(listKey, fetchComplejos);

  // Planes activos en caché SWR (cargados bajo demanda al abrir alta o detalle)
  const fetchActivePlanes = useCallback(
    (signal: AbortSignal) => listAdminPlanes({ activo: true }, signal),
    []
  );

  const {
    data: planesActivosData,
    isLoading: isPlanesLoading,
    error: planesError,
    revalidate: revalidatePlanes,
  } = useSwrResource(ADMIN_CACHE_KEYS.planesActivos, fetchActivePlanes, {
    enabled: createOpen || Boolean(selectedComplejoId),
  });

  const planesActivos = useMemo(
    () => planesActivosData ?? [],
    [planesActivosData]
  );

  // Detalle del complejo seleccionado: GET /api/v1/admin/complejos/{id}
  const detailKey = useMemo(
    () =>
      selectedComplejoId
        ? buildAdminComplejoDetailKey(selectedComplejoId)
        : `${ADMIN_CACHE_KEYS.complejosPrefix}:detail:none`,
    [selectedComplejoId]
  );

  const fetchComplejoDetail = useCallback(
    (signal: AbortSignal) => {
      if (!selectedComplejoId) {
        return Promise.reject(
          new ApiClientError({
            status: 400,
            code: "NO_SELECTION",
            message: "Sin complejo seleccionado",
          })
        );
      }
      return getAdminComplejo(selectedComplejoId, signal);
    },
    [selectedComplejoId]
  );

  const {
    data: complejoDetail,
    error: detailError,
    isLoading: isDetailLoading,
    isValidating: isDetailValidating,
    revalidate: revalidateDetail,
  } = useSwrResource(detailKey, fetchComplejoDetail, {
    enabled: Boolean(selectedComplejoId),
  });

  // Plan seleccionado efectivo en "+ Nuevo complejo"
  const selectedCreatePlan = useMemo<Plan | null>(() => {
    if (planesActivos.length === 0) {
      return null;
    }
    if (createPlanId) {
      const found = planesActivos.find((p) => p.id === createPlanId);
      if (found) {
        return found;
      }
    }
    return planesActivos[0];
  }, [planesActivos, createPlanId]);

  const effectiveCreateMonto = useMemo(() => {
    if (createMontoTouched) {
      return createMontoCobrado;
    }
    if (!selectedCreatePlan) {
      return "0.00";
    }
    return selectedCreatePlan.periodicidad === "PRUEBA"
      ? "0.00"
      : selectedCreatePlan.precio.toFixed(2);
  }, [createMontoTouched, createMontoCobrado, selectedCreatePlan]);

  // Plan seleccionado efectivo en "Renovar suscripción"
  const selectedRenovarPlan = useMemo<Plan | null>(() => {
    if (planesActivos.length === 0) {
      return null;
    }
    if (renovarPlanId) {
      const found = planesActivos.find((p) => p.id === renovarPlanId);
      if (found) {
        return found;
      }
    }
    if (complejoDetail?.plan_actual?.id) {
      const currentActive = planesActivos.find(
        (p) => p.id === complejoDetail.plan_actual?.id
      );
      if (currentActive) {
        return currentActive;
      }
    }
    return planesActivos[0];
  }, [planesActivos, renovarPlanId, complejoDetail]);

  const effectiveRenovarMonto = useMemo(() => {
    if (renovarMontoTouched) {
      return renovarMontoCobrado;
    }
    if (!selectedRenovarPlan) {
      return "0.00";
    }
    return selectedRenovarPlan.periodicidad === "PRUEBA"
      ? "0.00"
      : selectedRenovarPlan.precio.toFixed(2);
  }, [renovarMontoTouched, renovarMontoCobrado, selectedRenovarPlan]);

  const createReasonRequired = requiresPriceReason(effectiveCreateMonto, selectedCreatePlan);
  const renovarReasonRequired = requiresPriceReason(effectiveRenovarMonto, selectedRenovarPlan);

  // Historial ordenado por fecha más reciente primero
  const sortedHistorial = useMemo<SuscripcionHistorialItem[]>(() => {
    if (!complejoDetail?.historial) {
      return [];
    }
    return [...complejoDetail.historial].sort((a, b) => {
      const tsB = new Date(b.created_at || b.inicio_at).getTime();
      const tsA = new Date(a.created_at || a.inicio_at).getTime();
      return (Number.isFinite(tsB) ? tsB : 0) - (Number.isFinite(tsA) ? tsA : 0);
    });
  }, [complejoDetail]);

  const openCreateDrawer = useCallback(() => {
    setSelectedComplejoId(null);
    setCreateNombre("");
    setCreateSlug("");
    setCreateDescripcion("");
    setCreateTelefonoContacto("");
    setCreateDepartamento("Lima");
    setCreateProvincia("Huaura");
    setCreateDistrito("Huacho");
    setCreatePlanId("");
    setCreateMontoCobrado("");
    setCreateMontoTouched(false);
    setCreateMetodoPago("");
    setCreateReferenciaPago("");
    setCreateObservaciones("");
    setDuenoNombre("");
    setDuenoEmail("");
    setDuenoTelefono("");
    setDuenoPassword("");
    setDuenoConfirmPassword("");
    setShowCreatePassword(false);
    setCreateFieldErrors({});
    setCreateGeneralError(null);
    setCreateOpen(true);
  }, []);

  const closeCreateDrawer = useCallback(() => {
    if (creating) {
      return;
    }
    createAbortRef.current?.abort();
    setCreateOpen(false);
  }, [creating]);

  const openDetailDrawer = useCallback((complejoId: string) => {
    setCreateOpen(false);
    detailMutationAbortRef.current?.abort();
    setSelectedComplejoId(complejoId);
    setActiveOperation(null);
    setDetailInlineNotice(null);
    setRenovarFieldErrors({});
    setRenovarGeneralError(null);
    setEstadoFieldErrors({});
    setEstadoGeneralError(null);
  }, []);

  const closeDetailDrawer = useCallback(() => {
    if (renovando || cambiandoEstado) {
      return;
    }
    detailMutationAbortRef.current?.abort();
    setSelectedComplejoId(null);
    setActiveOperation(null);
    setDetailInlineNotice(null);
  }, [renovando, cambiandoEstado]);

  // Cierre con tecla Escape para los drawers abiertos
  useEffect(() => {
    if (!createOpen && !selectedComplejoId) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      if (createOpen) {
        closeCreateDrawer();
      } else if (selectedComplejoId) {
        closeDetailDrawer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [createOpen, selectedComplejoId, closeCreateDrawer, closeDetailDrawer]);

  const handleSelectEstadoFilter = (next: EstadoFilter) => {
    if (next === estadoFilter && page === 1) {
      return;
    }
    setEstadoFilter(next);
    setPage(1);
  };

  const handleTogglePorVencer = () => {
    setPorVencer7Dias((prev) => !prev);
    setPage(1);
  };

  const handleClearFilters = () => {
    setEstadoFilter("TODOS");
    setPorVencer7Dias(false);
    setPage(1);
  };

  const handleGeneratePassword = () => {
    const generated = generateSecurePassword();
    setDuenoPassword(generated);
    setDuenoConfirmPassword(generated);
    setShowCreatePassword(true);
    setCreateFieldErrors((prev) => {
      if (!prev["dueno.password"] && !prev.confirmPassword) {
        return prev;
      }
      const next = { ...prev };
      delete next["dueno.password"];
      delete next.confirmPassword;
      return next;
    });
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) {
      return;
    }
    const loginOrigin =
      typeof window !== "undefined" ? `${window.location.origin}/login` : "/login";
    const text = [
      `Hola ${createdCredentials.duenoNombre}, tu complejo "${createdCredentials.complejoNombre}" ya está activo en Fútbol Digibyte Perú.`,
      `Panel Dueño: ${loginOrigin}`,
      `Correo: ${createdCredentials.email}`,
      `Contraseña inicial: ${createdCredentials.password}`,
      `Te recomendamos actualizar tu contraseña desde Cuenta al ingresar.`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(text);
      setCredentialsCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCredentialsCopied(false);
      }, 2800);
    } catch {
      showTransientBanner(
        "No se pudo acceder al portapapeles. Copia los datos directamente del recuadro."
      );
    }
  };

  const handleToggleOperation = (tab: Exclude<DetailOperationTab, null>) => {
    setDetailInlineNotice(null);
    if (activeOperation === tab) {
      setActiveOperation(null);
      return;
    }

    if (tab === "renovar") {
      setRenovarPlanId(complejoDetail?.plan_actual?.id ?? "");
      setRenovarMontoCobrado("");
      setRenovarMontoTouched(false);
      setRenovarMetodoPago("");
      setRenovarReferenciaPago("");
      setRenovarObservaciones("");
      setRenovarFieldErrors({});
      setRenovarGeneralError(null);
    } else {
      setNuevoEstado(complejoDetail?.estado_suscripcion ?? "ACTIVA");
      setCambioMotivo("");
      setEstadoFieldErrors({});
      setEstadoGeneralError(null);
    }

    setActiveOperation(tab);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const fieldErrs: Record<string, string> = {};
    const cleanNombre = createNombre.trim();
    if (cleanNombre.length < 2 || cleanNombre.length > 150) {
      fieldErrs.nombre = "El nombre del complejo debe tener entre 2 y 150 caracteres.";
    }

    const rawSlug = createSlug.trim();
    const normalizedSlug = rawSlug ? deriveSlugPreview(rawSlug) : "";
    if (
      rawSlug &&
      (normalizedSlug.length < 2 ||
        normalizedSlug.length > 120 ||
        !SLUG_FORMAT_REGEX.test(normalizedSlug))
    ) {
      fieldErrs.slug =
        "El slug debe tener entre 2 y 120 caracteres alfanuméricos separados por guiones.";
    }

    const cleanTelContacto = createTelefonoContacto.trim();
    if (cleanTelContacto && !validatePhoneClient(cleanTelContacto)) {
      fieldErrs.telefono_contacto =
        "Ingresa un teléfono de contacto válido (7 a 20 caracteres).";
    }

    const cleanDep = createDepartamento.trim() || "Lima";
    const cleanProv = createProvincia.trim() || "Huaura";
    const cleanDist = createDistrito.trim() || "Huacho";
    if (cleanDep.length > 60) {
      fieldErrs.departamento = "Máximo 60 caracteres.";
    }
    if (cleanProv.length > 60) {
      fieldErrs.provincia = "Máximo 60 caracteres.";
    }
    if (cleanDist.length > 80) {
      fieldErrs.distrito = "Máximo 80 caracteres.";
    }

    const targetPlanId = selectedCreatePlan?.id ?? "";
    if (!targetPlanId) {
      fieldErrs.plan_id = "Selecciona un plan activo para el complejo.";
    }

    const parsedMonto = Number(effectiveCreateMonto);
    if (
      effectiveCreateMonto.trim() === "" ||
      !Number.isFinite(parsedMonto) ||
      parsedMonto < 0 ||
      parsedMonto > 99999999.99
    ) {
      fieldErrs.monto_cobrado = "Ingresa un monto válido mayor o igual a 0.00.";
    } else if (createReasonRequired && !createObservaciones.trim()) {
      fieldErrs.observaciones = "Indica el motivo por el que el monto difiere del precio del plan.";
    }

    const cleanDuenoNombre = duenoNombre.trim();
    if (cleanDuenoNombre.length < 2 || cleanDuenoNombre.length > 150) {
      fieldErrs["dueno.nombre_completo"] =
        "Ingresa el nombre completo del dueño (2 a 150 caracteres).";
    }

    const cleanDuenoEmail = duenoEmail.trim().toLowerCase();
    if (!EMAIL_SIMPLE_REGEX.test(cleanDuenoEmail)) {
      fieldErrs["dueno.email"] =
        "Ingresa un correo electrónico válido para el dueño.";
    }

    const cleanDuenoTel = duenoTelefono.trim();
    if (!validatePhoneClient(cleanDuenoTel)) {
      fieldErrs["dueno.telefono"] =
        "Ingresa un celular válido para el dueño (7 a 20 caracteres).";
    }

    if (duenoPassword.length < 8 || duenoPassword.trim() === "") {
      fieldErrs["dueno.password"] =
        "La contraseña inicial debe tener al menos 8 caracteres.";
    } else if (duenoPassword.length > 128) {
      fieldErrs["dueno.password"] =
        "La contraseña no debe exceder 128 caracteres.";
    }

    if (duenoConfirmPassword !== duenoPassword) {
      fieldErrs.confirmPassword = "Las contraseñas no coinciden.";
    }

    if (Object.keys(fieldErrs).length > 0) {
      setCreateFieldErrors(fieldErrs);
      setCreateGeneralError(
        "Revisa los campos marcados antes de registrar el complejo."
      );
      createFormScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const releaseSubmit = acquireCreateSubmit();
    if (!releaseSubmit) {
      return;
    }
    const controller = new AbortController();
    createAbortRef.current = controller;

    setCreating(true);
    setCreateFieldErrors({});
    setCreateGeneralError(null);

    try {
      const plainPasswordSnapshot = duenoPassword;
      const created = await createAdminComplejo(
        {
          nombre: cleanNombre,
          slug: normalizedSlug || undefined,
          descripcion: createDescripcion.trim() || undefined,
          telefono_contacto: cleanTelContacto || undefined,
          departamento: cleanDep,
          provincia: cleanProv,
          distrito: cleanDist,
          plan_id: targetPlanId,
          monto_cobrado: Math.round(parsedMonto * 100) / 100,
          metodo_pago_saas: createMetodoPago.trim() || undefined,
          referencia_pago: createReferenciaPago.trim() || undefined,
          observaciones: createObservaciones.trim() || undefined,
          dueno: {
            email: cleanDuenoEmail,
            password: plainPasswordSnapshot,
            nombre_completo: cleanDuenoNombre,
            telefono: cleanDuenoTel,
          },
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setCreateOpen(false);
      setCredentialsCopied(false);
      setCreatedCredentials({
        complejoNombre: created.nombre,
        slug: created.slug,
        duenoNombre: created.dueno.nombre_completo,
        email: created.dueno.email,
        password: plainPasswordSnapshot,
      });

      if (estadoFilter !== "TODOS" || porVencer7Dias || page !== 1) {
        setEstadoFilter("TODOS");
        setPorVencer7Dias(false);
        setPage(1);
      } else {
        await revalidateList();
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        const mappedErrors = subscriptionFieldErrors(err);
        if (err.code === "SLUG_ALREADY_EXISTS") {
          mappedErrors.slug =
            "Este slug ya está en uso por otro complejo. Ingresa uno distinto.";
        } else if (err.code === "EMAIL_ALREADY_EXISTS") {
          mappedErrors["dueno.email"] =
            "Este correo electrónico ya está registrado en la plataforma.";
        } else if (err.code === "PLAN_NOT_FOUND") {
          mappedErrors.plan_id =
            "El plan seleccionado ya no se encuentra disponible.";
        }
        if (Object.keys(mappedErrors).length > 0) {
          setCreateFieldErrors(mappedErrors);
        }
        setCreateGeneralError(err.message);
      } else {
        setCreateGeneralError(
          "No se pudo registrar el complejo. Verifica tu conexión e inténtalo de nuevo."
        );
      }
      createFormScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      releaseSubmit();
      if (!controller.signal.aborted) {
        setCreating(false);
      }
    }
  };

  const handleRenovarSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedComplejoId) {
      return;
    }

    const fieldErrs: Record<string, string> = {};
    const targetPlanId = selectedRenovarPlan?.id ?? "";
    if (!targetPlanId) {
      fieldErrs.plan_id = "Selecciona un plan activo para renovar.";
    }

    const parsedMonto = Number(effectiveRenovarMonto);
    if (
      effectiveRenovarMonto.trim() === "" ||
      !Number.isFinite(parsedMonto) ||
      parsedMonto < 0 ||
      parsedMonto > 99999999.99
    ) {
      fieldErrs.monto_cobrado = "Ingresa un monto válido mayor o igual a 0.00.";
    } else if (renovarReasonRequired && !renovarObservaciones.trim()) {
      fieldErrs.observaciones = "Indica el motivo por el que el monto difiere del precio del plan.";
    }

    if (Object.keys(fieldErrs).length > 0) {
      setRenovarFieldErrors(fieldErrs);
      return;
    }

    const releaseSubmit = acquireDetailSubmit();
    if (!releaseSubmit) {
      return;
    }
    const controller = new AbortController();
    detailMutationAbortRef.current = controller;

    setRenovando(true);
    setRenovarFieldErrors({});
    setRenovarGeneralError(null);

    try {
      const res = await renovarAdminSuscripcion(
        selectedComplejoId,
        {
          plan_id: targetPlanId,
          monto_cobrado: Math.round(parsedMonto * 100) / 100,
          metodo_pago_saas: renovarMetodoPago.trim() || undefined,
          referencia_pago: renovarReferenciaPago.trim() || undefined,
          observaciones: renovarObservaciones.trim() || undefined,
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setActiveOperation(null);
      setDetailInlineNotice(
        `Suscripción renovada hasta ${formatDateLima(res.suscripcion_vence_at)}.`
      );
      showTransientBanner(
        `Suscripción de "${res.nombre}" renovada correctamente.`
      );
      await Promise.all([revalidateDetail(), revalidateList()]);
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        setRenovarFieldErrors(subscriptionFieldErrors(err));
        setRenovarGeneralError(err.message);
      } else {
        setRenovarGeneralError(
          "No se pudo renovar la suscripción. Revisa tu conexión."
        );
      }
    } finally {
      releaseSubmit();
      if (!controller.signal.aborted) {
        setRenovando(false);
      }
    }
  };

  const handleCambiarEstadoSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!selectedComplejoId) {
      return;
    }

    const cleanMotivo = cambioMotivo.trim();
    if (cleanMotivo.length < 3 || cleanMotivo.length > 2000) {
      setEstadoFieldErrors({
        motivo: "Ingresa un motivo u observación de al menos 3 caracteres.",
      });
      return;
    }

    const releaseSubmit = acquireDetailSubmit();
    if (!releaseSubmit) {
      return;
    }
    const controller = new AbortController();
    detailMutationAbortRef.current = controller;

    setCambiandoEstado(true);
    setEstadoFieldErrors({});
    setEstadoGeneralError(null);

    try {
      const res = await updateAdminSuscripcionEstado(
        selectedComplejoId,
        {
          estado: nuevoEstado,
          motivo: cleanMotivo,
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setActiveOperation(null);
      setCambioMotivo("");
      setDetailInlineNotice(
        `Estado actualizado a ${res.estado_suscripcion} correctamente.`
      );
      showTransientBanner(
        `Estado de "${res.nombre}" cambiado a ${res.estado_suscripcion}.`
      );
      await Promise.all([revalidateDetail(), revalidateList()]);
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setEstadoFieldErrors(err.details);
        }
        setEstadoGeneralError(err.message);
      } else {
        setEstadoGeneralError(
          "No se pudo actualizar el estado de la suscripción."
        );
      }
    } finally {
      releaseSubmit();
      if (!controller.signal.aborted) {
        setCambiandoEstado(false);
      }
    }
  };

  const items = listResponse?.items ?? [];
  const total = listResponse?.total ?? 0;
  const currentPage = listResponse?.page ?? page;
  const totalPages = listResponse?.total_pages ?? 0;
  const hasActiveFilters = estadoFilter !== "TODOS" || porVencer7Dias;

  return (
    <div className="space-y-5 lg:space-y-6">
      <Suspense fallback={null}>
        <NewComplejoQueryTrigger onOpenCreate={openCreateDrawer} />
      </Suspense>

      {/* Cabecera fiel al boceto móvil y limpia en escritorio */}
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-[28px] font-bold tracking-tight text-[#0F172A] sm:text-3xl">
            Complejos
          </h1>
          <button
            type="button"
            onClick={() => {
              void revalidateList();
            }}
            disabled={isListValidating}
            aria-label="Refrescar lista de complejos"
            title="Refrescar lista"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#64748B] transition-colors hover:text-[#0F172A] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isListValidating ? "animate-spin text-[#1E40AF]" : ""}`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={openCreateDrawer}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#059669] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Nuevo complejo</span>
        </button>
      </header>

      {/* Chips horizontales deslizables sin scrollbar tosco */}
      <div
        role="toolbar"
        aria-label="Filtrar complejos por estado de suscripción"
        className="flex items-center gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {FILTER_CHIPS.map((chip) => {
          const selected = estadoFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              aria-pressed={selected}
              onClick={() => handleSelectEstadoFilter(chip.id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm ${
                selected
                  ? "bg-[#1E40AF] text-white shadow-xs"
                  : "border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {chip.label}
            </button>
          );
        })}

        <button
          type="button"
          aria-pressed={porVencer7Dias}
          onClick={handleTogglePorVencer}
          className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors sm:text-sm ${
            porVencer7Dias
              ? "border border-[#D97706] bg-[#FFFBEB] text-[#B45309] shadow-2xs"
              : "border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
          }`}
        >
          <AlarmClock className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
          <span>Por vencer (7 días)</span>
        </button>
      </div>

      {/* Confirmación efímera en memoria tras alta 201 para compartir credenciales por WhatsApp */}
      {createdCredentials && (
        <section
          aria-label="Credenciales iniciales del dueño recién creado"
          className="rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] p-4 shadow-2xs sm:p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-white">
                <Check className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[#0F172A] sm:text-base">
                  Complejo &ldquo;{createdCredentials.complejoNombre}&rdquo; dado
                  de alta
                </h2>
                <p className="mt-0.5 text-xs text-[#065F46]">
                  Copia las credenciales del dueño ahora. Por seguridad solo se
                  muestran en este aviso temporal.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setCreatedCredentials(null)}
              aria-label="Cerrar aviso de credenciales"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#065F46] hover:bg-white/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2 rounded-xl border border-[#A7F3D0] bg-white p-3 text-xs sm:grid-cols-3">
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Dueño
              </span>
              <span className="font-semibold text-[#0F172A]">
                {createdCredentials.duenoNombre}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Correo de acceso
              </span>
              <span className="tabular-mono font-semibold text-[#0F172A]">
                {createdCredentials.email}
              </span>
            </div>
            <div>
              <span className="block text-[11px] font-medium text-[#64748B]">
                Clave inicial
              </span>
              <span className="tabular-mono font-bold text-[#1E40AF]">
                {createdCredentials.password}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                void handleCopyCredentials();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#059669]"
            >
              {credentialsCopied ? (
                <>
                  <Check className="h-4 w-4" />
                  <span>¡Credenciales copiadas para WhatsApp!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copiar credenciales para WhatsApp</span>
                </>
              )}
            </button>
            <span className="tabular-mono text-xs text-[#065F46]">
              /{createdCredentials.slug}
            </span>
          </div>
        </section>
      )}

      {/* Aviso transitorio de operaciones */}
      {feedbackBanner && (
        <output className="flex items-center gap-2.5 rounded-2xl border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-sm font-medium text-[#065F46]">
          <Check className="h-4 w-4 shrink-0 text-[#059669]" />
          <span>{feedbackBanner}</span>
        </output>
      )}

      {/* Error de red o servidor en el listado */}
      {listError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-3 text-sm text-[#DC2626]"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="font-medium">{listError.message}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void revalidateList();
            }}
            className="min-h-[44px] rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] ring-1 ring-[#FECDD3] hover:bg-slate-50"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Contenido principal: Skeletons | Vacío | Lista móvil + Tabla PC */}
      {isListLoading ? (
        <ComplejosListSkeleton />
      ) : items.length === 0 ? (
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#10B981]">
            <Building2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-[#0F172A] sm:text-lg">
            {hasActiveFilters
              ? "No se encontraron complejos con este filtro"
              : "Aún no hay complejos registrados"}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#64748B]">
            {hasActiveFilters
              ? "Prueba cambiando el estado seleccionado o limpia los filtros activos."
              : "Registra el primer complejo deportivo junto con la cuenta de su dueño y su suscripción inicial."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]"
              >
                Ver todos
              </button>
            )}
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#10B981] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#059669]"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Nuevo complejo</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* Vista MÓVIL (< lg): tarjetas blancas rounded-2xl fieles al boceto */}
          <section
            aria-label="Lista de complejos deportivos"
            className="space-y-3 lg:hidden"
          >
            {items.map((complejo) => {
              const expPrefix = getExpirationPrefix(
                complejo.estado_suscripcion,
                complejo.suscripcion_vence_at
              );
              const expSoon = isExpiringWithin7Days(complejo);

              return (
                <button
                  key={complejo.id}
                  type="button"
                  onClick={() => openDetailDrawer(complejo.id)}
                  className="flex w-full items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-left shadow-[0_1px_3px_rgba(15,23,42,0.05)] transition-all hover:border-slate-300 active:scale-[0.99]"
                >
                  <ComplejoEstadoCircleIcon
                    estado={complejo.estado_suscripcion}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2.5">
                      <h2 className="line-clamp-2 text-base font-bold leading-snug text-[#0F172A]">
                        {complejo.nombre}
                      </h2>
                      <EstadoSuscripcionBadge
                        estado={complejo.estado_suscripcion}
                      />
                    </div>

                    <p className="mt-0.5 truncate text-xs font-medium text-[#64748B]">
                      {complejo.distrito}, {complejo.provincia}
                      {complejo.plan_actual
                        ? ` · ${complejo.plan_actual.nombre}`
                        : ""}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#475569]">
                      <span>
                        {expPrefix}{" "}
                        <strong className="tabular-mono font-semibold text-[#0F172A]">
                          {formatDateLima(complejo.suscripcion_vence_at)}
                        </strong>
                      </span>
                      {expSoon && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-1.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                          <AlarmClock className="h-3 w-3" />
                          <span>Por vencer</span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Vista ESCRITORIO (>= lg): tabla limpia y aireada */}
          <section
            aria-label="Tabla de complejos deportivos"
            className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] lg:block"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold tracking-wider text-[#64748B] uppercase">
                    <th className="px-5 py-3.5">Complejo / Ubicación</th>
                    <th className="px-4 py-3.5">Dueño</th>
                    <th className="px-4 py-3.5">Plan actual</th>
                    <th className="px-4 py-3.5">Vencimiento</th>
                    <th className="px-4 py-3.5">Estado</th>
                    <th className="px-5 py-3.5 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-sm">
                  {items.map((complejo) => {
                    const expSoon = isExpiringWithin7Days(complejo);
                    const expPrefix = getExpirationPrefix(
                      complejo.estado_suscripcion,
                      complejo.suscripcion_vence_at
                    );

                    return (
                      <tr
                        key={complejo.id}
                        onClick={() => openDetailDrawer(complejo.id)}
                        className="cursor-pointer transition-colors hover:bg-[#F8FAFC]/90"
                      >
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <ComplejoEstadoCircleIcon
                              estado={complejo.estado_suscripcion}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate font-bold text-[#0F172A]">
                                  {complejo.nombre}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                    complejo.publicado
                                      ? "bg-[#ECFDF5] text-[#059669]"
                                      : "bg-slate-100 text-[#64748B]"
                                  }`}
                                >
                                  {complejo.publicado
                                    ? "Publicado"
                                    : "Borrador"}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-[#64748B]">
                                {complejo.distrito}, {complejo.provincia} ·{" "}
                                <span className="tabular-mono">
                                  /{complejo.slug}
                                </span>
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-semibold text-[#0F172A]">
                            {complejo.dueno.nombre_completo}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {complejo.dueno.email}
                          </p>
                          {complejo.dueno.telefono && (
                            <p className="tabular-mono mt-0.5 text-xs text-[#475569]">
                              {complejo.dueno.telefono}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {complejo.plan_actual ? (
                            <div>
                              <p className="font-semibold text-[#0F172A]">
                                {complejo.plan_actual.nombre}
                              </p>
                              <div className="mt-1 flex items-center gap-1.5">
                                <PeriodicidadTag
                                  periodicidad={
                                    complejo.plan_actual.periodicidad
                                  }
                                />
                                <span className="tabular-mono text-xs font-medium text-[#475569]">
                                  {formatSoles(complejo.plan_actual.precio)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-[#64748B]">
                              Sin plan asignado
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <span className="block text-[11px] font-medium text-[#64748B]">
                            {expPrefix}
                          </span>
                          <span className="tabular-mono font-semibold text-[#0F172A]">
                            {formatDateLima(complejo.suscripcion_vence_at)}
                          </span>
                          {expSoon && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-semibold text-[#D97706]">
                              <AlarmClock className="h-3 w-3" />
                              <span>Por vencer</span>
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <EstadoSuscripcionBadge
                            estado={complejo.estado_suscripcion}
                          />
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDetailDrawer(complejo.id);
                            }}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#1E40AF] transition-colors hover:border-[#1E40AF]/30 hover:bg-[#EFF6FF]"
                          >
                            <span>Gestionar</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Paginación real conectada a page y total_pages */}
          <footer className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#475569] sm:px-5">
            <div>
              Total:{" "}
              <strong className="tabular-mono font-bold text-[#0F172A]">
                {total}
              </strong>{" "}
              {total === 1 ? "complejo" : "complejos"}
              {totalPages > 1 && (
                <span>
                  {" "}
                  · Página{" "}
                  <strong className="tabular-mono text-[#0F172A]">
                    {currentPage}
                  </strong>{" "}
                  de{" "}
                  <strong className="tabular-mono text-[#0F172A]">
                    {totalPages}
                  </strong>
                </span>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1 || isListValidating}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ChevronLeft className="h-4 w-4" />
                  <span>Anterior</span>
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages || isListValidating}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Siguiente</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </footer>
        </>
      )}

      {/* =====================================================================
          DRAWER / MODAL: "+ NUEVO COMPLEJO" (ALTA ATÓMICA COMPLEJO + DUEÑO)
         ===================================================================== */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-create-complejo-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
        >
          <div
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-lg lg:rounded-t-none lg:rounded-l-2xl"
            style={{
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div>
                <h2
                  id="drawer-create-complejo-title"
                  className="text-lg font-bold text-[#0F172A]"
                >
                  Nuevo complejo
                </h2>
                <p className="text-xs text-[#64748B]">
                  Alta atómica de complejo, suscripción y cuenta del dueño
                </p>
              </div>
              <button
                type="button"
                onClick={closeCreateDrawer}
                disabled={creating}
                aria-label="Cerrar alta de complejo"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              ref={createFormScrollRef}
              onSubmit={handleCreateSubmit}
              noValidate
              className="flex-1 space-y-5 overflow-y-auto px-5 py-5"
            >
              {createGeneralError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{createGeneralError}</span>
                </div>
              )}

              {planesError && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs text-[#DC2626]"
                >
                  <span>No se pudieron cargar los planes activos.</span>
                  <button
                    type="button"
                    onClick={() => {
                      void revalidatePlanes();
                    }}
                    className="min-h-[36px] rounded-lg bg-white px-2.5 py-1 font-semibold text-[#0F172A] ring-1 ring-[#FECDD3]"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {!isPlanesLoading && !planesError && planesActivos.length === 0 && (
                <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-xs text-[#92400E]">
                  <p className="font-bold text-[#0F172A]">
                    No hay planes activos en el catálogo
                  </p>
                  <p className="mt-1 leading-relaxed">
                    Crea o activa al menos un plan SaaS antes de registrar un
                    nuevo complejo deportivo.
                  </p>
                  <Link
                    href="/admin/planes?nuevo=1"
                    className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1E40AF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                  >
                    <span>Ir a Planes</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}

              {/* SECCIÓN 1: COMPLEJO Y SUSCRIPCIÓN */}
              <section className="space-y-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-[#1E40AF]" />
                  <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase">
                    1. Complejo y Suscripción
                  </h3>
                </div>

                <div>
                  <label
                    htmlFor="create-complejo-nombre"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Nombre del complejo *
                  </label>
                  <input
                    id="create-complejo-nombre"
                    type="text"
                    required
                    maxLength={150}
                    value={createNombre}
                    onChange={(e) => setCreateNombre(e.target.value)}
                    placeholder="Ej. Complejo El Golazo"
                    className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors.nombre && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.nombre}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="create-complejo-tel"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Teléfono de contacto{" "}
                      <span className="font-normal text-[#64748B]">(opc.)</span>
                    </label>
                    <input
                      id="create-complejo-tel"
                      type="tel"
                      inputMode="tel"
                      maxLength={20}
                      value={createTelefonoContacto}
                      onChange={(e) =>
                        setCreateTelefonoContacto(e.target.value)
                      }
                      placeholder="Ej. 987 654 321"
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.telefono_contacto && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.telefono_contacto}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="create-complejo-slug"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Slug URL{" "}
                      <span className="font-normal text-[#64748B]">(opc.)</span>
                    </label>
                    <input
                      id="create-complejo-slug"
                      type="text"
                      maxLength={120}
                      value={createSlug}
                      onChange={(e) =>
                        setCreateSlug(
                          e.target.value.toLowerCase().replace(/\s+/g, "-")
                        )
                      }
                      placeholder={`Auto: ${deriveSlugPreview(createNombre)}`}
                      className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.slug && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.slug}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label
                      htmlFor="create-complejo-dep"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Depto.
                    </label>
                    <input
                      id="create-complejo-dep"
                      type="text"
                      maxLength={60}
                      value={createDepartamento}
                      onChange={(e) => setCreateDepartamento(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.departamento && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.departamento}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="create-complejo-prov"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Provincia
                    </label>
                    <input
                      id="create-complejo-prov"
                      type="text"
                      maxLength={60}
                      value={createProvincia}
                      onChange={(e) => setCreateProvincia(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.provincia && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.provincia}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="create-complejo-dist"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Distrito
                    </label>
                    <input
                      id="create-complejo-dist"
                      type="text"
                      maxLength={80}
                      value={createDistrito}
                      onChange={(e) => setCreateDistrito(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.distrito && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.distrito}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="create-complejo-desc"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Descripción breve{" "}
                    <span className="font-normal text-[#64748B]">(opc.)</span>
                  </label>
                  <input
                    id="create-complejo-desc"
                    type="text"
                    maxLength={1000}
                    value={createDescripcion}
                    onChange={(e) => setCreateDescripcion(e.target.value)}
                    placeholder="Ej. 3 canchas sintéticas FIFA con iluminación LED"
                    className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors.descripcion && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.descripcion}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-complejo-plan"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Plan activo inicial *
                  </label>
                  {isPlanesLoading ? (
                    <div className="h-12 w-full animate-pulse rounded-xl bg-slate-200/70" />
                  ) : (
                    <select
                      id="create-complejo-plan"
                      value={selectedCreatePlan?.id ?? ""}
                      disabled={planesActivos.length === 0}
                      onChange={(e) => {
                        setCreatePlanId(e.target.value);
                        setCreateMontoTouched(false);
                      }}
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none disabled:bg-slate-100 disabled:text-[#64748B]"
                    >
                      {planesActivos.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {formatPlanOptionLabel(plan)}
                        </option>
                      ))}
                    </select>
                  )}
                  {createFieldErrors.plan_id && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.plan_id}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="create-complejo-monto"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Monto cobrado (S/)
                    </label>
                    <input
                      id="create-complejo-monto"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min={0}
                      value={effectiveCreateMonto}
                      onChange={(e) => {
                        setCreateMontoTouched(true);
                        setCreateMontoCobrado(e.target.value);
                      }}
                      className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors.monto_cobrado && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.monto_cobrado}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="create-complejo-metodo"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Método de pago SaaS
                    </label>
                    <select
                      id="create-complejo-metodo"
                      value={createMetodoPago}
                      onChange={(e) => setCreateMetodoPago(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    >
                      {METODOS_PAGO_SAAS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    {createFieldErrors.metodo_pago_saas && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors.metodo_pago_saas}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="create-complejo-ref"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Referencia de pago{" "}
                    <span className="font-normal text-[#64748B]">(opc.)</span>
                  </label>
                  <input
                    id="create-complejo-ref"
                    type="text"
                    maxLength={100}
                    value={createReferenciaPago}
                    onChange={(e) => setCreateReferenciaPago(e.target.value)}
                    placeholder="Ej. Op. Yape 0842193"
                    className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors.referencia_pago && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.referencia_pago}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-complejo-obs"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Observaciones{" "}
                    <span className="font-normal text-[#64748B]">
                      {createReasonRequired ? "(indica el motivo del ajuste)" : "(opc.)"}
                    </span>
                  </label>
                  <textarea
                    id="create-complejo-obs"
                    aria-required={createReasonRequired}
                    rows={2}
                    maxLength={2000}
                    value={createObservaciones}
                    onChange={(e) => setCreateObservaciones(e.target.value)}
                    placeholder="Notas internas de afiliación o acuerdo comercial"
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors.observaciones && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.observaciones}
                    </p>
                  )}
                </div>
              </section>

              {/* SECCIÓN 2: CUENTA DEL DUEÑO */}
              <section className="space-y-3.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-[#10B981]" />
                    <h3 className="text-xs font-bold tracking-wider text-[#0F172A] uppercase">
                      2. Cuenta del Dueño
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={handleGeneratePassword}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E40AF] hover:bg-[#EFF6FF]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Generar clave segura</span>
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="create-dueno-nombre"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Nombre completo *
                  </label>
                  <input
                    id="create-dueno-nombre"
                    type="text"
                    required
                    maxLength={150}
                    value={duenoNombre}
                    onChange={(e) => setDuenoNombre(e.target.value)}
                    placeholder="Ej. Carlos Mendoza Ríos"
                    className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors["dueno.nombre_completo"] && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors["dueno.nombre_completo"]}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="create-dueno-email"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Correo electrónico *
                    </label>
                    <input
                      id="create-dueno-email"
                      type="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      required
                      maxLength={255}
                      value={duenoEmail}
                      onChange={(e) => setDuenoEmail(e.target.value)}
                      placeholder="dueno@complejo.pe"
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors["dueno.email"] && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors["dueno.email"]}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="create-dueno-telefono"
                      className="mb-1 block text-xs font-semibold text-[#475569]"
                    >
                      Teléfono WhatsApp *
                    </label>
                    <input
                      id="create-dueno-telefono"
                      type="tel"
                      inputMode="tel"
                      required
                      maxLength={20}
                      value={duenoTelefono}
                      onChange={(e) => setDuenoTelefono(e.target.value)}
                      placeholder="Ej. 998 112 233"
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    {createFieldErrors["dueno.telefono"] && (
                      <p className="mt-1 text-xs font-medium text-[#DC2626]">
                        {createFieldErrors["dueno.telefono"]}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="create-dueno-password"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Contraseña inicial *{" "}
                    <span className="font-normal text-[#64748B]">
                      (mín. 8 caracteres)
                    </span>
                  </label>
                  <div className="relative flex items-center">
                    <input
                      id="create-dueno-password"
                      type={showCreatePassword ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={duenoPassword}
                      onChange={(e) => setDuenoPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white pr-12 pl-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCreatePassword((v) => !v)}
                      aria-label={
                        showCreatePassword
                          ? "Ocultar contraseña"
                          : "Mostrar contraseña"
                      }
                      className="absolute right-1 flex h-11 w-11 items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A]"
                    >
                      {showCreatePassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {createFieldErrors["dueno.password"] && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors["dueno.password"]}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="create-dueno-confirm-password"
                    className="mb-1 block text-xs font-semibold text-[#475569]"
                  >
                    Confirmar contraseña *
                  </label>
                  <input
                    id="create-dueno-confirm-password"
                    type={showCreatePassword ? "text" : "password"}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={duenoConfirmPassword}
                    onChange={(e) => setDuenoConfirmPassword(e.target.value)}
                    placeholder="Repite la contraseña inicial"
                    className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                  {createFieldErrors.confirmPassword && (
                    <p className="mt-1 text-xs font-medium text-[#DC2626]">
                      {createFieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
              </section>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={closeCreateDrawer}
                  disabled={creating}
                  className="min-h-[48px] flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm font-semibold text-[#475569] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creating || planesActivos.length === 0}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-white hover:bg-[#059669] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creating ? "Registrando..." : "Crear complejo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          DRAWER / MODAL: DETALLE Y GESTIÓN DEL COMPLEJO (GET /admin/complejos/{id})
         ===================================================================== */}
      {selectedComplejoId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-detail-complejo-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 backdrop-blur-[1px] lg:items-stretch lg:justify-end"
        >
          <div
            className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl lg:h-full lg:max-h-none lg:max-w-xl lg:rounded-t-none lg:rounded-l-2xl"
            style={{
              paddingBottom: "env(safe-area-inset-bottom, 0px)",
            }}
          >
            {/* Cabecera fija del Drawer */}
            <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
              <div className="min-w-0">
                <h2
                  id="drawer-detail-complejo-title"
                  className="truncate text-lg font-bold text-[#0F172A]"
                >
                  {complejoDetail?.nombre ?? "Detalle del complejo"}
                </h2>
                {complejoDetail?.slug && (
                  <p className="tabular-mono truncate text-xs text-[#64748B]">
                    /{complejoDetail.slug}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    void revalidateDetail();
                  }}
                  disabled={isDetailValidating}
                  aria-label="Refrescar detalle"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-4 w-4 ${isDetailValidating ? "animate-spin text-[#1E40AF]" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={closeDetailDrawer}
                  disabled={renovando || cambiandoEstado}
                  aria-label="Cerrar detalle"
                  className="flex h-11 w-11 items-center justify-center rounded-full text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A] disabled:opacity-50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Cuerpo scrollable del Drawer */}
            <div className="flex-1 overflow-y-auto">
              {isDetailLoading && !complejoDetail ? (
                <ComplejoDetailSkeleton />
              ) : detailError && !complejoDetail ? (
                <div className="p-5">
                  <div
                    role="alert"
                    className="space-y-3 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-4 text-sm text-[#DC2626]"
                  >
                    <div className="flex items-center gap-2 font-semibold">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{detailError.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void revalidateDetail();
                      }}
                      className="min-h-[44px] rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] ring-1 ring-[#FECDD3]"
                    >
                      Reintentar carga
                    </button>
                  </div>
                </div>
              ) : complejoDetail ? (
                <div className="space-y-5 p-5">
                  {detailInlineNotice && (
                    <output className="flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#065F46]">
                      <Check className="h-4 w-4 shrink-0 text-[#059669]" />
                      <span>{detailInlineNotice}</span>
                    </output>
                  )}

                  {/* Resumen de estado, publicación, ubicación y vigencia */}
                  <section className="space-y-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <EstadoSuscripcionBadge
                          estado={complejoDetail.estado_suscripcion}
                        />
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold ${
                            complejoDetail.publicado
                              ? "bg-[#ECFDF5] text-[#059669] ring-1 ring-[#A7F3D0]"
                              : "bg-white text-[#475569] ring-1 ring-[#E2E8F0]"
                          }`}
                        >
                          {complejoDetail.publicado ? "Publicado" : "Borrador"}
                        </span>
                      </div>

                      {complejoDetail.plan_actual && (
                        <PeriodicidadTag
                          periodicidad={complejoDetail.plan_actual.periodicidad}
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 pt-1 text-xs sm:grid-cols-2">
                      <div className="flex items-start gap-2 text-[#475569]">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
                        <div>
                          <span className="block text-[11px] text-[#64748B]">
                            Ubicación
                          </span>
                          <span className="font-semibold text-[#0F172A]">
                            {complejoDetail.distrito}, {complejoDetail.provincia}
                            , {complejoDetail.departamento}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-start gap-2 text-[#475569]">
                        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#64748B]" />
                        <div>
                          <span className="block text-[11px] text-[#64748B]">
                            {getExpirationPrefix(
                              complejoDetail.estado_suscripcion,
                              complejoDetail.suscripcion_vence_at
                            )}
                          </span>
                          <span className="tabular-mono font-bold text-[#0F172A]">
                            {formatDateLima(
                              complejoDetail.suscripcion_vence_at
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {complejoDetail.plan_actual && (
                      <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-2.5 text-xs">
                        <span className="text-[#64748B]">Plan vigente</span>
                        <span className="font-semibold text-[#0F172A]">
                          {complejoDetail.plan_actual.nombre} ·{" "}
                          <span className="tabular-mono">
                            {formatSoles(complejoDetail.plan_actual.precio)}
                          </span>
                        </span>
                      </div>
                    )}

                    {complejoDetail.descripcion && (
                      <p className="border-t border-[#E2E8F0] pt-2.5 text-xs leading-relaxed text-[#475569]">
                        {complejoDetail.descripcion}
                      </p>
                    )}
                  </section>

                  {/* Bloque de datos del Dueño */}
                  <section className="rounded-2xl border border-[#E2E8F0] bg-white p-4">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold tracking-wider text-[#64748B] uppercase">
                        Cuenta del Dueño
                      </span>
                      {!complejoDetail.dueno.activo && (
                        <span className="rounded-md bg-[#FFF1F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                          Usuario inactivo
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-[#0F172A]">
                      {complejoDetail.dueno.nombre_completo}
                    </p>

                    <div className="mt-2 space-y-1.5 text-xs text-[#475569]">
                      <div className="flex items-center gap-2">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        <span className="truncate">
                          {complejoDetail.dueno.email}
                        </span>
                      </div>
                      {(complejoDetail.dueno.telefono ||
                        complejoDetail.telefono_contacto) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          {complejoDetail.dueno.telefono && (
                            <span className="inline-flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                              <span className="tabular-mono font-medium text-[#0F172A]">
                                {complejoDetail.dueno.telefono}
                              </span>
                            </span>
                          )}
                          {complejoDetail.telefono_contacto &&
                            complejoDetail.telefono_contacto !==
                              complejoDetail.dueno.telefono && (
                              <span className="tabular-mono text-[#64748B]">
                                · Sede: {complejoDetail.telefono_contacto}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Botones de acciones operativas colapsables dentro del mismo drawer */}
                  <section className="space-y-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        aria-expanded={activeOperation === "renovar"}
                        onClick={() => handleToggleOperation("renovar")}
                        className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
                          activeOperation === "renovar"
                            ? "border-[#10B981] bg-[#10B981] text-white shadow-xs"
                            : "border-[#E2E8F0] bg-[#ECFDF5]/60 text-[#065F46] hover:bg-[#ECFDF5]"
                        }`}
                      >
                        <RefreshCw className="h-4 w-4 shrink-0" />
                        <span>Renovar suscripción</span>
                      </button>

                      <button
                        type="button"
                        aria-expanded={activeOperation === "estado"}
                        onClick={() => handleToggleOperation("estado")}
                        className={`inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors sm:text-sm ${
                          activeOperation === "estado"
                            ? "border-[#1E40AF] bg-[#1E40AF] text-white shadow-xs"
                            : "border-[#E2E8F0] bg-[#F8FAFC] text-[#1E40AF] hover:bg-[#EFF6FF]"
                        }`}
                      >
                        <SlidersHorizontal className="h-4 w-4 shrink-0" />
                        <span>Cambiar estado</span>
                      </button>
                    </div>

                    {/* Acción 1: Renovar suscripción */}
                    {activeOperation === "renovar" && (
                      <form
                        onSubmit={handleRenovarSubmit}
                        noValidate
                        className="space-y-3.5 rounded-2xl border border-[#A7F3D0] bg-[#F8FAFC] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-[#0F172A]">
                            Renovar o asignar plan SaaS
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveOperation(null)}
                            className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                          >
                            Cerrar
                          </button>
                        </div>

                        {renovarGeneralError && (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
                          >
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{renovarGeneralError}</span>
                          </div>
                        )}

                        {!isPlanesLoading && planesActivos.length === 0 ? (
                          <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                            <p className="font-semibold">
                              No hay planes activos disponibles.
                            </p>
                            <Link
                              href="/admin/planes"
                              className="mt-2 inline-flex min-h-[40px] items-center gap-1 font-bold text-[#1E40AF] underline"
                            >
                              Ir a gestionar planes
                            </Link>
                          </div>
                        ) : (
                          <>
                            <div>
                              <label
                                htmlFor="renovar-plan-id"
                                className="mb-1 block text-xs font-semibold text-[#475569]"
                              >
                                Plan a renovar *
                              </label>
                              <select
                                id="renovar-plan-id"
                                value={selectedRenovarPlan?.id ?? ""}
                                onChange={(e) => {
                                  setRenovarPlanId(e.target.value);
                                  setRenovarMontoTouched(false);
                                }}
                                className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                              >
                                {planesActivos.map((plan) => (
                                  <option key={plan.id} value={plan.id}>
                                    {formatPlanOptionLabel(plan)}
                                  </option>
                                ))}
                              </select>
                              {renovarFieldErrors.plan_id && (
                                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                                  {renovarFieldErrors.plan_id}
                                </p>
                              )}
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div>
                                <label
                                  htmlFor="renovar-monto"
                                  className="mb-1 block text-xs font-semibold text-[#475569]"
                                >
                                  Monto cobrado (S/)
                                </label>
                                <input
                                  id="renovar-monto"
                                  type="number"
                                  inputMode="decimal"
                                  step="0.01"
                                  min={0}
                                  value={effectiveRenovarMonto}
                                  onChange={(e) => {
                                    setRenovarMontoTouched(true);
                                    setRenovarMontoCobrado(e.target.value);
                                  }}
                                  className="tabular-mono min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                                />
                                {renovarFieldErrors.monto_cobrado && (
                                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                                    {renovarFieldErrors.monto_cobrado}
                                  </p>
                                )}
                              </div>

                              <div>
                                <label
                                  htmlFor="renovar-metodo"
                                  className="mb-1 block text-xs font-semibold text-[#475569]"
                                >
                                  Método de pago
                                </label>
                                <select
                                  id="renovar-metodo"
                                  value={renovarMetodoPago}
                                  onChange={(e) =>
                                    setRenovarMetodoPago(e.target.value)
                                  }
                                  className="min-h-[48px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                                >
                                  {METODOS_PAGO_SAAS.map((opt) => (
                                    <option key={opt.value} value={opt.value}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                {renovarFieldErrors.metodo_pago_saas && (
                                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                                    {renovarFieldErrors.metodo_pago_saas}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div>
                              <label
                                htmlFor="renovar-ref"
                                className="mb-1 block text-xs font-semibold text-[#475569]"
                              >
                                Referencia de pago{" "}
                                <span className="font-normal text-[#64748B]">
                                  (opc.)
                                </span>
                              </label>
                              <input
                                id="renovar-ref"
                                type="text"
                                maxLength={100}
                                value={renovarReferenciaPago}
                                onChange={(e) =>
                                  setRenovarReferenciaPago(e.target.value)
                                }
                                placeholder="N° operación / comprobante"
                                className="min-h-[46px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                              />
                              {renovarFieldErrors.referencia_pago && (
                                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                                  {renovarFieldErrors.referencia_pago}
                                </p>
                              )}
                            </div>

                            <div>
                              <label
                                htmlFor="renovar-obs"
                                className="mb-1 block text-xs font-semibold text-[#475569]"
                              >
                                Observaciones{" "}
                                <span className="font-normal text-[#64748B]">
                                  {renovarReasonRequired ? "(indica el motivo del ajuste)" : "(opc.)"}
                                </span>
                              </label>
                              <textarea
                                id="renovar-obs"
                                aria-required={renovarReasonRequired}
                                rows={2}
                                maxLength={2000}
                                value={renovarObservaciones}
                                onChange={(e) =>
                                  setRenovarObservaciones(e.target.value)
                                }
                                placeholder="Detalle comercial de la renovación"
                                className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                              />
                              {renovarFieldErrors.observaciones && (
                                <p className="mt-1 text-xs font-medium text-[#DC2626]">
                                  {renovarFieldErrors.observaciones}
                                </p>
                              )}
                            </div>

                            <button
                              type="submit"
                              disabled={renovando}
                              className="min-h-[48px] w-full rounded-xl bg-[#10B981] px-4 text-sm font-semibold text-white hover:bg-[#059669] disabled:opacity-60"
                            >
                              {renovando
                                ? "Registrando renovación..."
                                : "Confirmar renovación"}
                            </button>
                          </>
                        )}
                      </form>
                    )}

                    {/* Acción 2: Cambiar estado (RN-02) */}
                    {activeOperation === "estado" && (
                      <form
                        onSubmit={handleCambiarEstadoSubmit}
                        noValidate
                        className="space-y-3.5 rounded-2xl border border-[#BFDBFE] bg-[#F8FAFC] p-4"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-[#0F172A]">
                            Cambiar estado de suscripción
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveOperation(null)}
                            className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                          >
                            Cerrar
                          </button>
                        </div>

                        {estadoGeneralError && (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] p-3 text-xs font-medium text-[#DC2626]"
                          >
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>{estadoGeneralError}</span>
                          </div>
                        )}

                        <div>
                          <span className="mb-1.5 block text-xs font-semibold text-[#475569]">
                            Nuevo estado *
                          </span>
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                            {ESTADOS_SUSCRIPCION_OPTIONS.map((opt) => {
                              const selected = nuevoEstado === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() => setNuevoEstado(opt.value)}
                                  className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                                    selected
                                      ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                                      : "border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0F172A]"
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                          {estadoFieldErrors.estado && (
                            <p className="mt-1 text-xs font-medium text-[#DC2626]">
                              {estadoFieldErrors.estado}
                            </p>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor="cambio-estado-motivo"
                            className="mb-1 block text-xs font-semibold text-[#475569]"
                          >
                            Motivo u observación *{" "}
                            <span className="font-normal text-[#64748B]">
                              (mín. 3 caracteres)
                            </span>
                          </label>
                          <textarea
                            id="cambio-estado-motivo"
                            required
                            minLength={3}
                            maxLength={2000}
                            rows={2}
                            value={cambioMotivo}
                            onChange={(e) => setCambioMotivo(e.target.value)}
                            placeholder="Ej. Suspensión preventiva por falta de pago mensual"
                            className="w-full rounded-xl border border-[#E2E8F0] bg-white p-3 text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                          />
                          {estadoFieldErrors.motivo && (
                            <p className="mt-1 text-xs font-medium text-[#DC2626]">
                              {estadoFieldErrors.motivo}
                            </p>
                          )}
                        </div>

                        <div className="flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs leading-relaxed text-[#92400E]">
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                          <span>
                            <strong>RN-02:</strong> Marcar como Vencida o
                            Suspendida bloquea reservas nuevas en el portal
                            público, pero mantiene operativas las reservas ya
                            confirmadas.
                          </span>
                        </div>

                        <button
                          type="submit"
                          disabled={cambiandoEstado}
                          className="min-h-[48px] w-full rounded-xl bg-[#1E40AF] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                        >
                          {cambiandoEstado
                            ? "Aplicando cambio..."
                            : "Guardar nuevo estado"}
                        </button>
                      </form>
                    )}
                  </section>

                  {/* Historial de suscripciones (Línea de tiempo) */}
                  <section className="space-y-3 pt-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <History className="h-4 w-4 text-[#475569]" />
                        <h3 className="text-sm font-bold text-[#0F172A]">
                          Historial de suscripciones
                        </h3>
                      </div>
                      <span className="tabular-mono rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-xs font-semibold text-[#475569] ring-1 ring-[#E2E8F0]">
                        {sortedHistorial.length}
                      </span>
                    </div>

                    {sortedHistorial.length === 0 ? (
                      <p className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center text-xs text-[#64748B]">
                        Sin movimientos registrados en el historial.
                      </p>
                    ) : (
                      <ol className="relative ml-2 space-y-3.5 border-l-2 border-[#E2E8F0] pl-4">
                        {sortedHistorial.map((evento, idx) => (
                          <li
                            key={evento.id}
                            className="relative rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/80 p-3.5"
                          >
                            <span
                              aria-hidden="true"
                              className={`absolute top-4 -left-[23px] h-3 w-3 rounded-full border-2 border-white ${
                                idx === 0 ? "bg-[#1E40AF]" : "bg-[#64748B]"
                              }`}
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-[#0F172A]">
                                  {evento.plan_nombre}
                                </span>
                                <PeriodicidadTag
                                  periodicidad={evento.periodicidad}
                                />
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="tabular-mono text-sm font-bold text-[#0F172A]">
                                  {formatSoles(evento.monto_cobrado)}
                                </span>
                                <EstadoSuscripcionBadge
                                  estado={evento.estado}
                                />
                              </div>
                            </div>

                            <p className="tabular-mono mt-2 text-xs font-medium text-[#334155]">
                              {formatDateLima(evento.inicio_at)} →{" "}
                              {formatDateLima(evento.fin_at)}
                            </p>

                            {(evento.metodo_pago_saas ||
                              evento.referencia_pago) && (
                              <p className="mt-1 text-xs text-[#475569]">
                                {evento.metodo_pago_saas && (
                                  <span className="font-semibold">
                                    {evento.metodo_pago_saas}
                                  </span>
                                )}
                                {evento.metodo_pago_saas &&
                                  evento.referencia_pago &&
                                  " · "}
                                {evento.referencia_pago && (
                                  <span className="tabular-mono">
                                    Ref: {evento.referencia_pago}
                                  </span>
                                )}
                              </p>
                            )}

                            {evento.observaciones && (
                              <p className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs leading-relaxed text-[#475569] ring-1 ring-[#E2E8F0]">
                                {evento.observaciones}
                              </p>
                            )}

                            <p className="mt-2 text-[11px] text-[#64748B]">
                              Registrado{" "}
                              <span className="tabular-mono">
                                {formatDateTimeLima(evento.created_at)}
                              </span>
                              {evento.registrado_por_nombre
                                ? ` por ${evento.registrado_por_nombre}`
                                : ""}
                            </p>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
