"use client";

import { AlertCircle, Check, Plus, RefreshCw } from "lucide-react";
import { NuevoQueryTrigger } from "./NuevoQueryTrigger";
import { useTransientBanner } from "@/webapp/hooks/useTransientBanner";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ADMIN_CACHE_KEYS,
  buildAdminComplejosListKey,
  listAdminComplejos,
  listAdminPlanes,
} from "@/webapp/api/admin";
import { useSwrResource } from "@/webapp/api/useSwrResource";
import type { ListComplejosParams } from "@/webapp/types/admin";
import {
  type EstadoFilter,
  type EphemeralCreatedCredentials,
  PAGE_LIMIT,
} from "./complejos/complejoHelpers";
import { ComplejoAltaDrawer } from "./complejos/ComplejoAltaDrawer";
import { SuscripcionAcciones } from "./complejos/SuscripcionAcciones";
import { SuscripcionHistorial } from "./complejos/SuscripcionHistorial";
import { ComplejoDetalleDrawer } from "./complejos/ComplejoDetalleDrawer";
import { ComplejosListado } from "./complejos/ComplejosListado";
import { ComplejosFiltros } from "./complejos/ComplejosFiltros";
import { CredencialesAlta } from "./complejos/CredencialesAlta";
import { useComplejoAlta } from "./complejos/useComplejoAlta";
import { useComplejoDetalle } from "./complejos/useComplejoDetalle";

export function AdminComplejosView() {
  const [estadoFilter, setEstadoFilter] = useState<EstadoFilter>("TODOS");
  const [porVencer7Dias, setPorVencer7Dias] = useState(false);
  const [page, setPage] = useState(1);

  const { feedbackBanner, showTransientBanner } = useTransientBanner(4000);
  const [createdCredentials, setCreatedCredentials] =
    useState<EphemeralCreatedCredentials | null>(null);
  const [credentialsCopied, setCredentialsCopied] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedComplejoId, setSelectedComplejoId] = useState<string | null>(
    null
  );
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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

  const {
    creating,
    openCreateDrawer,
    closeCreateDrawer,
    complejoFields,
    duenoFields,
    altaDrawer,
  } = useComplejoAlta({
    planesActivos,
    setSelectedComplejoId,
    setCreateOpen,
    onCreated: async (credentials) => {
      setCredentialsCopied(false);
      setCreatedCredentials(credentials);
      if (estadoFilter !== "TODOS" || porVencer7Dias || page !== 1) {
        setEstadoFilter("TODOS");
        setPorVencer7Dias(false);
        setPage(1);
      } else {
        await revalidateList();
      }
    },
  });
  const {
    activeOperation,
    complejoDetail,
    openDetailDrawer,
    closeDetailDrawer,
    handleToggleOperation,
    renovacion,
    cambioEstado,
    detalleDrawer,
  } = useComplejoDetalle({
    selectedComplejoId,
    planesActivos,
    setCreateOpen,
    setSelectedComplejoId,
    showTransientBanner,
    revalidateList,
  });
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

  const items = listResponse?.items ?? [];
  const total = listResponse?.total ?? 0;
  const currentPage = listResponse?.page ?? page;
  const totalPages = listResponse?.total_pages ?? 0;
  const hasActiveFilters = estadoFilter !== "TODOS" || porVencer7Dias;

  return (
    <div className="space-y-5 lg:space-y-6">
      <Suspense fallback={null}>
        <NuevoQueryTrigger path="/admin/complejos" onOpenCreate={openCreateDrawer} />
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

      <ComplejosFiltros
        estadoFilter={estadoFilter}
        handleSelectEstadoFilter={handleSelectEstadoFilter}
        porVencer7Dias={porVencer7Dias}
        handleTogglePorVencer={handleTogglePorVencer}
      />
      <CredencialesAlta
        createdCredentials={createdCredentials}
        setCreatedCredentials={setCreatedCredentials}
        handleCopyCredentials={handleCopyCredentials}
        credentialsCopied={credentialsCopied}
      />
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

      <ComplejosListado
        isListLoading={isListLoading}
        items={items}
        hasActiveFilters={hasActiveFilters}
        handleClearFilters={handleClearFilters}
        openCreateDrawer={openCreateDrawer}
        openDetailDrawer={openDetailDrawer}
        total={total}
        totalPages={totalPages}
        currentPage={currentPage}
        isListValidating={isListValidating}
        setPage={setPage}
      />
      {createOpen && (
        <ComplejoAltaDrawer
          {...altaDrawer}
          complejoFields={complejoFields}
          duenoFields={duenoFields}
          closeCreateDrawer={closeCreateDrawer}
          creating={creating}
          isPlanesLoading={isPlanesLoading}
          planesError={planesError}
          revalidatePlanes={revalidatePlanes}
          planesActivos={planesActivos}
        />
      )}
      {selectedComplejoId && (
        <ComplejoDetalleDrawer
          {...detalleDrawer}
          complejoDetail={complejoDetail}
          closeDetailDrawer={closeDetailDrawer}
          acciones={
            <SuscripcionAcciones
              activeOperation={activeOperation}
              handleToggleOperation={handleToggleOperation}
              renovacion={renovacion}
              cambioEstado={cambioEstado}
              isPlanesLoading={isPlanesLoading}
              planesActivos={planesActivos}
            />
          }
          historial={<SuscripcionHistorial historial={complejoDetail?.historial} />}
        />
      )}
    </div>
  );
}
