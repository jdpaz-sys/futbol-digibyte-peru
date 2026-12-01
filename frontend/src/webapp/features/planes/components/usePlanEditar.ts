import { toCentimos } from "@/webapp/lib/peruFormat";
import { validatePlanName, validatePlanPrice } from "./planHelpers";
import { type FormEvent, useState, type RefObject } from "react";
import { updateAdminPlan } from "@/webapp/api/admin";
import { type PlanPastelThemeId, resolvePlanTheme, savePlanTheme } from "@/webapp/features/planes/planThemeStorage";
import { ApiClientError, isAbortError } from "@/webapp/types/api";
import type { Plan, UpdatePlanRequest } from "@/webapp/types/admin";
import { useSubmitLock } from "@/webapp/hooks/useSubmitLock";

interface PlanEditarOptions {
  themeOverrides: Record<string, PlanPastelThemeId>;
  showTransientBanner: (msg: string) => void;
  mutationAbortRef: RefObject<AbortController | null>;
  revalidate: () => Promise<void>;
}

export function usePlanEditar({
  themeOverrides,
  showTransientBanner,
  mutationAbortRef,
  revalidate,
}: PlanEditarOptions) {
  const acquireSubmit = useSubmitLock();
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null);
  const [editNombre, setEditNombre] = useState("");
  const [editPrecio, setEditPrecio] = useState("0.00");
  const [editDescripcion, setEditDescripcion] = useState("");
  const [editActivo, setEditActivo] = useState(true);
  const [editThemeId, setEditThemeId] =
    useState<PlanPastelThemeId>("blanco_nube");
  const [editFieldErrors, setEditFieldErrors] = useState<
    Record<string, string>
  >({});
  const [editGeneralError, setEditGeneralError] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const openEditDrawer = (plan: Plan) => {
    const resolvedTheme = resolvePlanTheme(
      plan.id,
      plan.periodicidad,
      themeOverrides
    );
    setEditingPlan(plan);
    setEditNombre(plan.nombre);
    setEditPrecio(
      plan.periodicidad === "PRUEBA" ? "0.00" : plan.precio.toFixed(2)
    );
    setEditDescripcion(plan.descripcion ?? "");
    setEditActivo(plan.activo);
    setEditThemeId(resolvedTheme.id);
    setEditFieldErrors({});
    setEditGeneralError(null);
  };
  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingPlan || updating) {
      return;
    }

    const fieldErrs: Record<string, string> = {};
    const cleanNombre = editNombre.trim();
    const nameError = validatePlanName(cleanNombre);
    if (nameError) {
      fieldErrs.nombre = nameError;
    }

    const parsedPrecio =
      editingPlan.periodicidad === "PRUEBA" ? 0 : Number(editPrecio);
    const priceError = validatePlanPrice(parsedPrecio);
    if (priceError) {
      fieldErrs.precio = priceError;
    }

    if (Object.keys(fieldErrs).length > 0) {
      setEditFieldErrors(fieldErrs);
      return;
    }

    const roundedPrecio = toCentimos(parsedPrecio) / 100;
    const cleanDesc = editDescripcion.trim();
    const prevDesc = (editingPlan.descripcion ?? "").trim();

    const patchPayload: UpdatePlanRequest = {};
    if (cleanNombre !== editingPlan.nombre) {
      patchPayload.nombre = cleanNombre;
    }
    if (
      editingPlan.periodicidad !== "PRUEBA" &&
      Math.abs(roundedPrecio - editingPlan.precio) > 0.001
    ) {
      patchPayload.precio = roundedPrecio;
    }
    if (cleanDesc !== prevDesc) {
      patchPayload.descripcion = cleanDesc;
    }
    if (editActivo !== editingPlan.activo) {
      patchPayload.activo = editActivo;
    }

    // Siempre persiste el color pastel localmente por plan.id
    savePlanTheme(editingPlan.id, editThemeId);

    if (Object.keys(patchPayload).length === 0) {
      setEditingPlan(null);
      showTransientBanner("Personalización de tarjeta guardada.");
      return;
    }

    const releaseSubmit = acquireSubmit();
    if (!releaseSubmit) {
      return;
    }
    mutationAbortRef.current?.abort();
    const controller = new AbortController();
    mutationAbortRef.current = controller;

    setUpdating(true);
    setEditFieldErrors({});
    setEditGeneralError(null);

    try {
      const updated = await updateAdminPlan(
        editingPlan.id,
        patchPayload,
        controller.signal
      );

      if (controller.signal.aborted) {
        return;
      }

      setEditingPlan(null);
      showTransientBanner(`Plan "${updated.nombre}" actualizado.`);
      await revalidate();
    } catch (err: unknown) {
      if (controller.signal.aborted || isAbortError(err)) {
        return;
      }
      if (err instanceof ApiClientError) {
        if (Object.keys(err.details).length > 0) {
          setEditFieldErrors(err.details);
        }
        setEditGeneralError(err.message);
      } else {
        setEditGeneralError(
          "No se pudo actualizar el plan. Revisa tu conexión."
        );
      }
    } finally {
      releaseSubmit();
      if (!controller.signal.aborted) {
        setUpdating(false);
      }
    }
  };

  return {
    editingPlan,
    openEditDrawer,
    editarPlan: {
      setEditingPlan,
      handleEditSubmit,
      editGeneralError,
      editNombre,
      setEditNombre,
      editFieldErrors,
      editPrecio,
      setEditPrecio,
      editDescripcion,
      setEditDescripcion,
      setEditActivo,
      editActivo,
      editThemeId,
      setEditThemeId,
      updating,
    },
  };
}
