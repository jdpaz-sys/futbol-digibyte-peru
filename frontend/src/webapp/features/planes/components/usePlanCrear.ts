import {
  type FormEvent,
  useCallback,
  useState,
  type RefObject,
  type Dispatch,
  type SetStateAction,
} from "react";
import { createAdminPlan } from "@/webapp/api/admin";
import {
  getDefaultThemeIdForPeriodicidad,
  type PlanPastelThemeId,
  savePlanTheme,
} from "@/webapp/features/planes/planThemeStorage";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import type { PlanPeriodicidad, PlanUnidadDuracion } from "@/webapp/types/admin";
import { useSubmitLock } from "@/webapp/hooks/useSubmitLock";
import { type FilterTab, validatePlanName, validatePlanPrice } from "./planHelpers";

interface PlanCrearOptions {
  mutationAbortRef: RefObject<AbortController | null>;
  setActiveTab: Dispatch<SetStateAction<FilterTab>>;
  showTransientBanner: (msg: string) => void;
  revalidate: () => Promise<void>;
}

export function usePlanCrear({
  mutationAbortRef,
  setActiveTab,
  showTransientBanner,
  revalidate,
}: PlanCrearOptions) {
  const acquireSubmit = useSubmitLock();
  const [createOpen, setCreateOpen] = useState(false);
  const [createNombre, setCreateNombre] = useState("");
  const [createCodigo, setCreateCodigo] = useState("");
  const [createPeriodicidad, setCreatePeriodicidad] =
    useState<PlanPeriodicidad>("MENSUAL");
  const [createUnidad, setCreateUnidad] = useState<PlanUnidadDuracion>("DIAS");
  const [createCantidad, setCreateCantidad] = useState("30");
  const [createPrecio, setCreatePrecio] = useState("79.00");
  const [createDescripcion, setCreateDescripcion] = useState("");
  const [createThemeId, setCreateThemeId] =
    useState<PlanPastelThemeId>("menta_suave");
  const [createCustomThemeTouched, setCreateCustomThemeTouched] =
    useState(false);
  const [createFieldErrors, setCreateFieldErrors] = useState<
    Record<string, string>
  >({});
  const [createGeneralError, setCreateGeneralError] = useState<string | null>(
    null
  );
  const [creating, setCreating] = useState(false);
  const openCreateDrawer = useCallback(() => {
    setCreateNombre("");
    setCreateCodigo("");
    setCreatePeriodicidad("MENSUAL");
    setCreateUnidad("DIAS");
    setCreateCantidad("30");
    setCreatePrecio("79.00");
    setCreateDescripcion("");
    setCreateThemeId("menta_suave");
    setCreateCustomThemeTouched(false);
    setCreateFieldErrors({});
    setCreateGeneralError(null);
    setCreateOpen(true);
  }, []);

  const handlePeriodicidadChange = (next: PlanPeriodicidad) => {
    setCreatePeriodicidad(next);
    if (next === "PRUEBA") {
      setCreatePrecio("0.00");
      setCreateUnidad("DIAS");
      setCreateCantidad("15");
    } else if (next === "MENSUAL") {
      if (createPrecio === "0.00") {
        setCreatePrecio("79.00");
      }
      setCreateUnidad("DIAS");
      setCreateCantidad("30");
    } else if (next === "ANUAL") {
      if (createPrecio === "0.00") {
        setCreatePrecio("790.00");
      }
      setCreateUnidad("DIAS");
      setCreateCantidad("365");
    }
    if (!createCustomThemeTouched) {
      setCreateThemeId(getDefaultThemeIdForPeriodicidad(next));
    }
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (creating) {
      return;
    }

    const fieldErrs: Record<string, string> = {};
    const cleanNombre = createNombre.trim();
    const nameError = validatePlanName(cleanNombre);
    if (nameError) {
      fieldErrs.nombre = nameError;
    }

    const cantidadNum = Number.parseInt(createCantidad, 10);
    if (
      !Number.isFinite(cantidadNum) ||
      cantidadNum < 1 ||
      cantidadNum > 1200
    ) {
      fieldErrs.cantidad_duracion = "Ingresa una cantidad entre 1 y 1200.";
    }

    const precioNum =
      createPeriodicidad === "PRUEBA" ? 0 : Number(createPrecio);
    const priceError = validatePlanPrice(precioNum);
    if (priceError) {
      fieldErrs.precio = priceError;
    }

    if (Object.keys(fieldErrs).length > 0) {
      setCreateFieldErrors(fieldErrs);
      return;
    }

    const releaseSubmit = acquireSubmit();
    if (!releaseSubmit) {
      return;
    }
    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    mutationAbortRef.current = controller;

    setCreating(true);
    setCreateFieldErrors({});
    setCreateGeneralError(null);

    try {
      const created = await createAdminPlan(
        {
          codigo: createCodigo.trim() || undefined,
          nombre: cleanNombre,
          periodicidad: createPeriodicidad,
          unidad_duracion: createUnidad,
          cantidad_duracion: cantidadNum,
          precio: precioNum,
          descripcion: createDescripcion.trim() || undefined,
          activo: true,
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      savePlanTheme(created.id, createThemeId);
      setCreateOpen(false);
      setActiveTab("activos");
      showTransientBanner(`Plan "${created.nombre}" creado correctamente.`);
      await revalidate();
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setCreateFieldErrors(err.details);
        }
        if (err.status === 409 || err.code === "PLAN_CODE_ALREADY_EXISTS") {
          setCreateFieldErrors((prev) => ({
            ...prev,
            codigo:
              "Ya existe un plan con este código. Ingresa un código distinto.",
          }));
        }
        setCreateGeneralError(err.message);
      } else {
        setCreateGeneralError("No se pudo crear el plan. Inténtalo de nuevo.");
      }
    } finally {
      releaseSubmit();
      if (!controller.signal.aborted) {
        setCreating(false);
      }
    }
  };

  return {
    createOpen,
    openCreateDrawer,
    crearPlan: {
      setCreateOpen,
      handleCreateSubmit,
      createGeneralError,
      createNombre,
      setCreateNombre,
      createFieldErrors,
      createCodigo,
      setCreateCodigo,
      createPeriodicidad,
      handlePeriodicidadChange,
      createCantidad,
      setCreateCantidad,
      createUnidad,
      setCreateUnidad,
      createPrecio,
      setCreatePrecio,
      createDescripcion,
      setCreateDescripcion,
      createThemeId,
      setCreateThemeId,
      setCreateCustomThemeTouched,
      creating,
    },
  };
}
