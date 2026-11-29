import { invalidateCache, setCachedData } from "@/webapp/api/cache";
import { apiRequest, toFiniteNumber } from "@/webapp/api/client";
import type {
  CambiarEstadoSuscripcionRequest,
  ComplejoDetalleResponse,
  ComplejoItem,
  ComplejosListResponse,
  CreateComplejoRequest,
  CreatePlanRequest,
  EstadoHistorialSuscripcion,
  EstadoSuscripcion,
  ListComplejosParams,
  MetricasGlobalesResponse,
  OperacionSuscripcionResponse,
  Plan,
  RenovarSuscripcionRequest,
  SuscripcionHistorialItem,
  UpdatePlanRequest,
} from "@/webapp/types/admin";

export const ADMIN_CACHE_KEYS = {
  metricas: "admin:metricas",
  planesPrefix: "admin:planes",
  planesAll: "admin:planes:all",
  planesActivos: "admin:planes:true",
  complejosPrefix: "admin:complejos",
} as const;

export function buildAdminComplejosListKey(
  params: ListComplejosParams = {}
): string {
  const estado = params.estado_suscripcion ?? "ALL";
  const porVencer =
    params.por_vencer_dias !== undefined ? String(params.por_vencer_dias) : "0";
  const page = params.page !== undefined ? String(params.page) : "1";
  const limit = params.limit !== undefined ? String(params.limit) : "20";
  return `${ADMIN_CACHE_KEYS.complejosPrefix}:list:${estado}:${porVencer}:${page}:${limit}`;
}

export function buildAdminComplejoDetailKey(complejoId: string): string {
  return `${ADMIN_CACHE_KEYS.complejosPrefix}:detail:${complejoId}`;
}

function normalizeEstadoSuscripcion(value: unknown): EstadoSuscripcion {
  if (
    value === "PRUEBA" ||
    value === "ACTIVA" ||
    value === "VENCIDA" ||
    value === "SUSPENDIDA"
  ) {
    return value;
  }
  return "PRUEBA";
}

function normalizeEstadoHistorial(value: unknown): EstadoHistorialSuscripcion {
  if (value === "CANCELADA") {
    return "CANCELADA";
  }
  return normalizeEstadoSuscripcion(value);
}

function normalizePlan(raw: Plan): Plan {
  return {
    ...raw,
    cantidad_duracion: toFiniteNumber(raw.cantidad_duracion, 1),
    precio: toFiniteNumber(raw.precio, 0),
    descripcion: raw.descripcion ?? null,
    activo: Boolean(raw.activo),
  };
}

function normalizeComplejoItem(raw: ComplejoItem): ComplejoItem {
  return {
    id: raw.id ?? "",
    slug: raw.slug ?? "",
    nombre: raw.nombre ?? "",
    descripcion: raw.descripcion ?? null,
    telefono_contacto: raw.telefono_contacto ?? null,
    departamento: raw.departamento || "Lima",
    provincia: raw.provincia || "Huaura",
    distrito: raw.distrito || "Huacho",
    publicado: Boolean(raw.publicado),
    estado_suscripcion: normalizeEstadoSuscripcion(raw.estado_suscripcion),
    suscripcion_vence_at: raw.suscripcion_vence_at ?? null,
    dueno: {
      id: raw.dueno?.id ?? "",
      email: raw.dueno?.email ?? "",
      nombre_completo: raw.dueno?.nombre_completo ?? "",
      telefono: raw.dueno?.telefono ?? null,
      activo: raw.dueno?.activo ?? true,
    },
    plan_actual: raw.plan_actual
      ? {
          id: raw.plan_actual.id ?? "",
          codigo: raw.plan_actual.codigo ?? "",
          nombre: raw.plan_actual.nombre ?? "",
          periodicidad: raw.plan_actual.periodicidad ?? "MENSUAL",
          precio: toFiniteNumber(raw.plan_actual.precio, 0),
        }
      : null,
    created_at: raw.created_at ?? "",
    updated_at: raw.updated_at ?? "",
  };
}

function normalizeHistorialItem(
  raw: SuscripcionHistorialItem
): SuscripcionHistorialItem {
  return {
    id: raw.id ?? "",
    complejo_id: raw.complejo_id ?? "",
    plan_id: raw.plan_id ?? "",
    plan_nombre: raw.plan_nombre ?? "",
    periodicidad: raw.periodicidad ?? "MENSUAL",
    monto_cobrado: toFiniteNumber(raw.monto_cobrado, 0),
    metodo_pago_saas: raw.metodo_pago_saas ?? null,
    referencia_pago: raw.referencia_pago ?? null,
    estado: normalizeEstadoHistorial(raw.estado),
    inicio_at: raw.inicio_at ?? "",
    fin_at: raw.fin_at ?? "",
    registrado_por: raw.registrado_por ?? "",
    registrado_por_nombre: raw.registrado_por_nombre ?? null,
    observaciones: raw.observaciones ?? null,
    created_at: raw.created_at ?? "",
  };
}

function normalizeComplejoDetalle(
  raw: ComplejoDetalleResponse
): ComplejoDetalleResponse {
  return {
    ...normalizeComplejoItem(raw),
    historial: Array.isArray(raw.historial)
      ? raw.historial.map(normalizeHistorialItem)
      : [],
  };
}

function normalizeOperacionSuscripcion(
  raw: OperacionSuscripcionResponse
): OperacionSuscripcionResponse {
  return {
    ...normalizeComplejoItem(raw),
    evento_historial: normalizeHistorialItem(raw.evento_historial),
  };
}

function normalizeMetricas(
  raw: Partial<MetricasGlobalesResponse> | null | undefined
): MetricasGlobalesResponse {
  return {
    complejos: {
      total: toFiniteNumber(raw?.complejos?.total, 0),
      prueba: toFiniteNumber(raw?.complejos?.prueba, 0),
      activa: toFiniteNumber(raw?.complejos?.activa, 0),
      vencida: toFiniteNumber(raw?.complejos?.vencida, 0),
      suspendida: toFiniteNumber(raw?.complejos?.suspendida, 0),
      por_vencer_7_dias: toFiniteNumber(raw?.complejos?.por_vencer_7_dias, 0),
    },
    ingresos_suscripciones: {
      total: toFiniteNumber(raw?.ingresos_suscripciones?.total, 0),
      mes_actual: toFiniteNumber(raw?.ingresos_suscripciones?.mes_actual, 0),
      moneda: raw?.ingresos_suscripciones?.moneda || "PEN",
    },
    reservas: {
      total: toFiniteNumber(raw?.reservas?.total, 0),
      confirmadas: toFiniteNumber(raw?.reservas?.confirmadas, 0),
      completadas: toFiniteNumber(raw?.reservas?.completadas, 0),
      confirmadas_completadas: toFiniteNumber(
        raw?.reservas?.confirmadas_completadas,
        0
      ),
    },
    generado_at: raw?.generado_at || new Date().toISOString(),
  };
}

function invalidateComplejoAndMetricasCache(complejoId?: string): void {
  if (complejoId) {
    invalidateCache(buildAdminComplejoDetailKey(complejoId));
  }
  invalidateCache(ADMIN_CACHE_KEYS.complejosPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
}

export async function getAdminMetricas(
  signal?: AbortSignal
): Promise<MetricasGlobalesResponse> {
  const raw = await apiRequest<MetricasGlobalesResponse>("/admin/metricas", {
    method: "GET",
    auth: true,
    signal,
  });
  const normalized = normalizeMetricas(raw);
  setCachedData(ADMIN_CACHE_KEYS.metricas, normalized);
  return normalized;
}

export async function listAdminPlanes(
  params?: { activo?: boolean },
  signal?: AbortSignal
): Promise<Plan[]> {
  const query =
    params?.activo !== undefined ? `?activo=${String(params.activo)}` : "";
  const raw = await apiRequest<Plan[] | null>(`/admin/planes${query}`, {
    method: "GET",
    auth: true,
    signal,
  });
  const items = Array.isArray(raw) ? raw.map(normalizePlan) : [];
  const cacheKey =
    params?.activo === undefined
      ? ADMIN_CACHE_KEYS.planesAll
      : `${ADMIN_CACHE_KEYS.planesPrefix}:${String(params.activo)}`;
  setCachedData(cacheKey, items);
  return items;
}

export async function createAdminPlan(
  input: CreatePlanRequest,
  signal?: AbortSignal
): Promise<Plan> {
  const periodicidad = input.periodicidad;
  const precio =
    periodicidad === "PRUEBA"
      ? 0
      : Math.round(toFiniteNumber(input.precio, 0) * 100) / 100;

  // Serialización estricta compatible con DisallowUnknownFields() en Go (nunca incluye color_pastel)
  const payload: Record<string, unknown> = {
    codigo: input.codigo ? input.codigo.trim().toUpperCase() : "",
    nombre: input.nombre.trim(),
    periodicidad,
    unidad_duracion: input.unidad_duracion,
    cantidad_duracion: Math.trunc(toFiniteNumber(input.cantidad_duracion, 1)),
    precio,
  };

  const cleanDesc = input.descripcion?.trim();
  if (cleanDesc) {
    payload.descripcion = cleanDesc;
  }
  if (input.activo !== undefined) {
    payload.activo = Boolean(input.activo);
  }

  const created = await apiRequest<Plan>("/admin/planes", {
    method: "POST",
    body: payload,
    auth: true,
    signal,
  });

  invalidateCache(ADMIN_CACHE_KEYS.planesPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
  return normalizePlan(created);
}

export async function updateAdminPlan(
  planId: string,
  input: UpdatePlanRequest,
  signal?: AbortSignal
): Promise<Plan> {
  // Serialización estricta compatible con DisallowUnknownFields() en Go (nunca incluye color_pastel)
  const payload: Record<string, unknown> = {};
  if (input.nombre !== undefined) {
    payload.nombre = input.nombre.trim();
  }
  if (input.precio !== undefined) {
    payload.precio = Math.round(toFiniteNumber(input.precio, 0) * 100) / 100;
  }
  if (input.descripcion !== undefined) {
    payload.descripcion = input.descripcion.trim();
  }
  if (input.activo !== undefined) {
    payload.activo = Boolean(input.activo);
  }

  const updated = await apiRequest<Plan>(
    `/admin/planes/${encodeURIComponent(planId)}`,
    {
      method: "PATCH",
      body: payload,
      auth: true,
      signal,
    }
  );

  invalidateCache(ADMIN_CACHE_KEYS.planesPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
  return normalizePlan(updated);
}

// ---------- Endpoints de Complejos B2B y Suscripciones (Fase 4B.2) ----------

export async function listAdminComplejos(
  params: ListComplejosParams = {},
  signal?: AbortSignal
): Promise<ComplejosListResponse> {
  const search = new URLSearchParams();
  if (params.estado_suscripcion) {
    search.set("estado_suscripcion", params.estado_suscripcion);
  }
  if (params.por_vencer_dias !== undefined) {
    search.set("por_vencer_dias", String(params.por_vencer_dias));
  }
  if (params.page !== undefined) {
    search.set("page", String(params.page));
  }
  if (params.limit !== undefined) {
    search.set("limit", String(params.limit));
  }
  const qs = search.toString();
  const path = qs ? `/admin/complejos?${qs}` : "/admin/complejos";

  const res = await apiRequest<ComplejosListResponse>(path, {
    method: "GET",
    auth: true,
    signal,
  });

  const normalized: ComplejosListResponse = {
    items: Array.isArray(res?.items) ? res.items.map(normalizeComplejoItem) : [],
    total: toFiniteNumber(res?.total, 0),
    page: toFiniteNumber(res?.page, 1),
    limit: toFiniteNumber(res?.limit, 20),
    total_pages: toFiniteNumber(res?.total_pages, 0),
  };

  setCachedData(buildAdminComplejosListKey(params), normalized);
  return normalized;
}

export async function getAdminComplejo(
  complejoId: string,
  signal?: AbortSignal
): Promise<ComplejoDetalleResponse> {
  const raw = await apiRequest<ComplejoDetalleResponse>(
    `/admin/complejos/${encodeURIComponent(complejoId)}`,
    {
      method: "GET",
      auth: true,
      signal,
    }
  );
  const normalized = normalizeComplejoDetalle(raw);
  setCachedData(buildAdminComplejoDetailKey(complejoId), normalized);
  return normalized;
}

export const getAdminComplejoDetail = getAdminComplejo;

export async function createAdminComplejo(
  input: CreateComplejoRequest,
  signal?: AbortSignal
): Promise<ComplejoDetalleResponse> {
  // Serialización 1:1 con suscripciones.CreateComplejoRequest (DisallowUnknownFields)
  const payload: Record<string, unknown> = {
    nombre: input.nombre.trim(),
    plan_id: input.plan_id.trim(),
    dueno: {
      email: input.dueno.email.trim().toLowerCase(),
      password: input.dueno.password,
      nombre_completo: input.dueno.nombre_completo.trim(),
      telefono: input.dueno.telefono.trim(),
    },
  };

  const cleanSlug = input.slug?.trim();
  if (cleanSlug) {
    payload.slug = cleanSlug;
  }
  const cleanDescripcion = input.descripcion?.trim();
  if (cleanDescripcion) {
    payload.descripcion = cleanDescripcion;
  }
  const cleanTelefonoContacto = input.telefono_contacto?.trim();
  if (cleanTelefonoContacto) {
    payload.telefono_contacto = cleanTelefonoContacto;
  }
  const cleanDepartamento = input.departamento?.trim();
  if (cleanDepartamento) {
    payload.departamento = cleanDepartamento;
  }
  const cleanProvincia = input.provincia?.trim();
  if (cleanProvincia) {
    payload.provincia = cleanProvincia;
  }
  const cleanDistrito = input.distrito?.trim();
  if (cleanDistrito) {
    payload.distrito = cleanDistrito;
  }
  if (
    input.monto_cobrado !== undefined &&
    Number.isFinite(input.monto_cobrado)
  ) {
    payload.monto_cobrado =
      Math.round(toFiniteNumber(input.monto_cobrado, 0) * 100) / 100;
  }
  const cleanMetodoPago = input.metodo_pago_saas?.trim();
  if (cleanMetodoPago) {
    payload.metodo_pago_saas = cleanMetodoPago;
  }
  const cleanReferenciaPago = input.referencia_pago?.trim();
  if (cleanReferenciaPago) {
    payload.referencia_pago = cleanReferenciaPago;
  }
  const cleanObservaciones = input.observaciones?.trim();
  if (cleanObservaciones) {
    payload.observaciones = cleanObservaciones;
  }

  const created = await apiRequest<ComplejoDetalleResponse>(
    "/admin/complejos",
    {
      method: "POST",
      body: payload,
      auth: true,
      signal,
    }
  );

  const normalized = normalizeComplejoDetalle(created);
  invalidateComplejoAndMetricasCache(normalized.id);
  setCachedData(buildAdminComplejoDetailKey(normalized.id), normalized);
  return normalized;
}

export async function renovarAdminSuscripcion(
  complejoId: string,
  input: RenovarSuscripcionRequest,
  signal?: AbortSignal
): Promise<OperacionSuscripcionResponse> {
  // Serialización 1:1 con suscripciones.RenovarSuscripcionRequest (DisallowUnknownFields)
  const payload: Record<string, unknown> = {
    plan_id: input.plan_id.trim(),
  };
  if (
    input.monto_cobrado !== undefined &&
    Number.isFinite(input.monto_cobrado)
  ) {
    payload.monto_cobrado =
      Math.round(toFiniteNumber(input.monto_cobrado, 0) * 100) / 100;
  }
  const cleanMetodoPago = input.metodo_pago_saas?.trim();
  if (cleanMetodoPago) {
    payload.metodo_pago_saas = cleanMetodoPago;
  }
  const cleanReferenciaPago = input.referencia_pago?.trim();
  if (cleanReferenciaPago) {
    payload.referencia_pago = cleanReferenciaPago;
  }
  const cleanObservaciones = input.observaciones?.trim();
  if (cleanObservaciones) {
    payload.observaciones = cleanObservaciones;
  }

  const res = await apiRequest<OperacionSuscripcionResponse>(
    `/admin/complejos/${encodeURIComponent(complejoId)}/suscripciones/renovar`,
    {
      method: "POST",
      body: payload,
      auth: true,
      signal,
    }
  );

  const normalized = normalizeOperacionSuscripcion(res);
  invalidateComplejoAndMetricasCache(complejoId);
  return normalized;
}

export async function updateAdminSuscripcionEstado(
  complejoId: string,
  input: CambiarEstadoSuscripcionRequest,
  signal?: AbortSignal
): Promise<OperacionSuscripcionResponse> {
  // Serialización 1:1 con suscripciones.CambiarEstadoSuscripcionRequest (DisallowUnknownFields)
  const payload: Record<string, unknown> = {
    estado: input.estado,
  };
  const cleanMotivo = input.motivo?.trim();
  if (cleanMotivo) {
    payload.motivo = cleanMotivo;
  }
  const cleanObservaciones = input.observaciones?.trim();
  if (cleanObservaciones) {
    payload.observaciones = cleanObservaciones;
  }

  const res = await apiRequest<OperacionSuscripcionResponse>(
    `/admin/complejos/${encodeURIComponent(complejoId)}/suscripcion/estado`,
    {
      method: "PATCH",
      body: payload,
      auth: true,
      signal,
    }
  );

  const normalized = normalizeOperacionSuscripcion(res);
  invalidateComplejoAndMetricasCache(complejoId);
  return normalized;
}

export const cambiarEstadoAdminSuscripcion = updateAdminSuscripcionEstado;
