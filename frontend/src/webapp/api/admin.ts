import { invalidateCache, setCachedData } from "@/webapp/api/cache";
import { apiRequest, toFiniteNumber } from "@/webapp/api/client";
import type {
  CambiarEstadoSuscripcionRequest,
  ComplejoDetalleResponse,
  ComplejosListResponse,
  CreateComplejoRequest,
  CreatePlanRequest,
  ListComplejosParams,
  MetricasGlobalesResponse,
  OperacionSuscripcionResponse,
  Plan,
  RenovarSuscripcionRequest,
  UpdatePlanRequest,
} from "@/webapp/types/admin";

export const ADMIN_CACHE_KEYS = {
  metricas: "admin:metricas",
  planesPrefix: "admin:planes",
  planesAll: "admin:planes:all",
  complejosPrefix: "admin:complejos",
} as const;

function normalizePlan(raw: Plan): Plan {
  return {
    ...raw,
    cantidad_duracion: toFiniteNumber(raw.cantidad_duracion, 1),
    precio: toFiniteNumber(raw.precio, 0),
    descripcion: raw.descripcion ?? null,
    activo: Boolean(raw.activo),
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

  if (input.descripcion !== undefined) {
    payload.descripcion = input.descripcion.trim();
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

// ---------- Helpers tipados listos para Fase 4B.2 (Complejos B2B) ----------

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

  return {
    items: Array.isArray(res?.items) ? res.items : [],
    total: toFiniteNumber(res?.total, 0),
    page: toFiniteNumber(res?.page, 1),
    limit: toFiniteNumber(res?.limit, 20),
    total_pages: toFiniteNumber(res?.total_pages, 0),
  };
}

export async function getAdminComplejoDetail(
  complejoId: string,
  signal?: AbortSignal
): Promise<ComplejoDetalleResponse> {
  return apiRequest<ComplejoDetalleResponse>(
    `/admin/complejos/${encodeURIComponent(complejoId)}`,
    {
      method: "GET",
      auth: true,
      signal,
    }
  );
}

export async function createAdminComplejo(
  input: CreateComplejoRequest,
  signal?: AbortSignal
): Promise<ComplejoDetalleResponse> {
  const payload: Record<string, unknown> = {
    nombre: input.nombre.trim(),
    slug: input.slug?.trim() ?? "",
    departamento: input.departamento?.trim() ?? "",
    provincia: input.provincia?.trim() ?? "",
    distrito: input.distrito?.trim() ?? "",
    plan_id: input.plan_id.trim(),
    dueno: {
      email: input.dueno.email.trim(),
      password: input.dueno.password,
      nombre_completo: input.dueno.nombre_completo.trim(),
      telefono: input.dueno.telefono.trim(),
    },
  };

  if (input.descripcion !== undefined) {
    payload.descripcion = input.descripcion.trim();
  }
  if (input.telefono_contacto !== undefined) {
    payload.telefono_contacto = input.telefono_contacto.trim();
  }
  if (input.monto_cobrado !== undefined) {
    payload.monto_cobrado =
      Math.round(toFiniteNumber(input.monto_cobrado, 0) * 100) / 100;
  }
  if (input.metodo_pago_saas !== undefined) {
    payload.metodo_pago_saas = input.metodo_pago_saas.trim();
  }
  if (input.referencia_pago !== undefined) {
    payload.referencia_pago = input.referencia_pago.trim();
  }
  if (input.observaciones !== undefined) {
    payload.observaciones = input.observaciones.trim();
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

  invalidateCache(ADMIN_CACHE_KEYS.complejosPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
  return created;
}

export async function renovarAdminSuscripcion(
  complejoId: string,
  input: RenovarSuscripcionRequest,
  signal?: AbortSignal
): Promise<OperacionSuscripcionResponse> {
  const payload: Record<string, unknown> = {
    plan_id: input.plan_id.trim(),
  };
  if (input.monto_cobrado !== undefined) {
    payload.monto_cobrado =
      Math.round(toFiniteNumber(input.monto_cobrado, 0) * 100) / 100;
  }
  if (input.metodo_pago_saas !== undefined) {
    payload.metodo_pago_saas = input.metodo_pago_saas.trim();
  }
  if (input.referencia_pago !== undefined) {
    payload.referencia_pago = input.referencia_pago.trim();
  }
  if (input.observaciones !== undefined) {
    payload.observaciones = input.observaciones.trim();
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

  invalidateCache(ADMIN_CACHE_KEYS.complejosPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
  return res;
}

export async function cambiarEstadoAdminSuscripcion(
  complejoId: string,
  input: CambiarEstadoSuscripcionRequest,
  signal?: AbortSignal
): Promise<OperacionSuscripcionResponse> {
  const payload: Record<string, unknown> = {
    estado: input.estado,
  };
  if (input.motivo !== undefined) {
    payload.motivo = input.motivo.trim();
  }
  if (input.observaciones !== undefined) {
    payload.observaciones = input.observaciones.trim();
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

  invalidateCache(ADMIN_CACHE_KEYS.complejosPrefix);
  invalidateCache(ADMIN_CACHE_KEYS.metricas);
  return res;
}
