import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import {
  ADMIN_CACHE_KEYS,
  buildAdminComplejoDetailKey,
  getAdminComplejo,
  renovarAdminSuscripcion,
  updateAdminSuscripcionEstado,
} from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import { useSubmitLock } from "@/webapp/hooks/useSubmitLock";
import type { EstadoSuscripcion, Plan } from "@/webapp/types/admin";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import { formatDateLima, toCentimos } from "@/webapp/lib/peruFormat";
import {
  type DetailOperationTab,
  defaultSubscriptionAmount,
  requiresPriceReason,
  subscriptionFieldErrors,
  validateSubscriptionAmount,
} from "./complejoHelpers";

interface ComplejoDetalleOptions {
  selectedComplejoId: string | null;
  planesActivos: Plan[];
  setCreateOpen: Dispatch<SetStateAction<boolean>>;
  setSelectedComplejoId: Dispatch<SetStateAction<string | null>>;
  showTransientBanner: (msg: string) => void;
  revalidateList: () => Promise<void>;
}

export function useComplejoDetalle({
  selectedComplejoId,
  planesActivos,
  setCreateOpen,
  setSelectedComplejoId,
  showTransientBanner,
  revalidateList,
}: ComplejoDetalleOptions) {
  // Renovación y cambio de estado se excluyen entre sí.
  const acquireDetailSubmit = useSubmitLock();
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
  const detailMutationAbortRef = useRef<AbortController | null>(null);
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
    return defaultSubscriptionAmount(selectedRenovarPlan);
  }, [renovarMontoTouched, renovarMontoCobrado, selectedRenovarPlan]);

  const renovarReasonRequired = requiresPriceReason(effectiveRenovarMonto, selectedRenovarPlan);
  useEffect(() => () => detailMutationAbortRef.current?.abort(), []);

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
  }, [setCreateOpen, setSelectedComplejoId]);

  const closeDetailDrawer = useCallback(() => {
    if (renovando || cambiandoEstado) {
      return;
    }
    detailMutationAbortRef.current?.abort();
    setSelectedComplejoId(null);
    setActiveOperation(null);
    setDetailInlineNotice(null);
  }, [renovando, cambiandoEstado, setSelectedComplejoId]);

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

    const parsedMonto = validateSubscriptionAmount(
      fieldErrs,
      effectiveRenovarMonto,
      renovarReasonRequired,
      renovarObservaciones
    );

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
          monto_cobrado: toCentimos(parsedMonto) / 100,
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

  return {
    activeOperation,
    complejoDetail,
    openDetailDrawer,
    closeDetailDrawer,
    handleToggleOperation,
    renovacion: {
      handleRenovarSubmit,
      setActiveOperation,
      renovarGeneralError,
      selectedRenovarPlan,
      setRenovarPlanId,
      setRenovarMontoTouched,
      renovarFieldErrors,
      effectiveRenovarMonto,
      setRenovarMontoCobrado,
      renovarMetodoPago,
      setRenovarMetodoPago,
      renovarReferenciaPago,
      setRenovarReferenciaPago,
      renovarReasonRequired,
      renovarObservaciones,
      setRenovarObservaciones,
      renovando,
    },
    cambioEstado: {
      handleCambiarEstadoSubmit,
      setActiveOperation,
      estadoGeneralError,
      nuevoEstado,
      setNuevoEstado,
      estadoFieldErrors,
      cambioMotivo,
      setCambioMotivo,
      cambiandoEstado,
    },
    detalleDrawer: {
      revalidateDetail,
      isDetailValidating,
      renovando,
      cambiandoEstado,
      isDetailLoading,
      detailError,
      detailInlineNotice,
    },
  };
}
