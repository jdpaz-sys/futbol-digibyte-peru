export type PlanPeriodicidad = "PRUEBA" | "MENSUAL" | "ANUAL";

export type PlanUnidadDuracion = "DIAS" | "MESES";

export type EstadoSuscripcion =
  | "PRUEBA"
  | "ACTIVA"
  | "VENCIDA"
  | "SUSPENDIDA";

export type EstadoHistorialSuscripcion = EstadoSuscripcion | "CANCELADA";

export interface Plan {
  id: string;
  codigo: string;
  nombre: string;
  periodicidad: PlanPeriodicidad;
  unidad_duracion: PlanUnidadDuracion;
  cantidad_duracion: number;
  precio: number;
  descripcion: string | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreatePlanRequest {
  codigo?: string;
  nombre: string;
  periodicidad: PlanPeriodicidad;
  unidad_duracion: PlanUnidadDuracion;
  cantidad_duracion: number;
  precio: number;
  descripcion?: string;
  activo?: boolean;
}

export interface UpdatePlanRequest {
  nombre?: string;
  precio?: number;
  descripcion?: string;
  activo?: boolean;
}

export interface ComplejosMetricas {
  total: number;
  prueba: number;
  activa: number;
  vencida: number;
  suspendida: number;
  por_vencer_7_dias: number;
}

export interface IngresosMetricas {
  total: number;
  mes_actual: number;
  moneda: string;
}

export interface ReservasMetricas {
  total: number;
  confirmadas: number;
  completadas: number;
  confirmadas_completadas: number;
}

export interface MetricasGlobalesResponse {
  complejos: ComplejosMetricas;
  ingresos_suscripciones: IngresosMetricas;
  reservas: ReservasMetricas;
  generado_at: string;
}

export interface CreateDuenoInput {
  email: string;
  password: string;
  nombre_completo: string;
  telefono: string;
}

export interface CreateComplejoRequest {
  nombre: string;
  slug?: string;
  descripcion?: string;
  telefono_contacto?: string;
  departamento?: string;
  provincia?: string;
  distrito?: string;
  plan_id: string;
  monto_cobrado?: number;
  metodo_pago_saas?: string;
  referencia_pago?: string;
  observaciones?: string;
  dueno: CreateDuenoInput;
}

export interface DuenoResumen {
  id: string;
  email: string;
  nombre_completo: string;
  telefono: string | null;
  activo: boolean;
}

export interface PlanVigenteResumen {
  id: string;
  codigo: string;
  nombre: string;
  periodicidad: PlanPeriodicidad;
  precio: number;
}

export interface ComplejoItem {
  id: string;
  slug: string;
  nombre: string;
  descripcion: string | null;
  telefono_contacto: string | null;
  departamento: string;
  provincia: string;
  distrito: string;
  publicado: boolean;
  estado_suscripcion: EstadoSuscripcion;
  suscripcion_vence_at: string | null;
  dueno: DuenoResumen;
  plan_actual: PlanVigenteResumen | null;
  created_at: string;
  updated_at: string;
}

export interface SuscripcionHistorialItem {
  id: string;
  complejo_id: string;
  plan_id: string;
  plan_nombre: string;
  periodicidad: PlanPeriodicidad;
  monto_cobrado: number;
  metodo_pago_saas: string | null;
  referencia_pago: string | null;
  estado: EstadoHistorialSuscripcion;
  inicio_at: string;
  fin_at: string;
  registrado_por: string;
  registrado_por_nombre?: string | null;
  observaciones: string | null;
  created_at: string;
}

export interface ComplejoDetalleResponse extends ComplejoItem {
  historial: SuscripcionHistorialItem[];
}

export interface OperacionSuscripcionResponse extends ComplejoItem {
  evento_historial: SuscripcionHistorialItem;
}

export interface ListComplejosParams {
  estado_suscripcion?: EstadoSuscripcion;
  por_vencer_dias?: number;
  page?: number;
  limit?: number;
}

export interface ComplejosListResponse {
  items: ComplejoItem[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface RenovarSuscripcionRequest {
  plan_id: string;
  monto_cobrado?: number;
  metodo_pago_saas?: string;
  referencia_pago?: string;
  observaciones?: string;
}

export interface CambiarEstadoSuscripcionRequest {
  estado: EstadoSuscripcion;
  motivo?: string;
  observaciones?: string;
}
