import { AlarmClock } from "lucide-react";
import { type EstadoFilter, FILTER_CHIPS } from "./complejoHelpers";

interface ComplejosFiltrosProps {
  estadoFilter: EstadoFilter;
  handleSelectEstadoFilter: (next: EstadoFilter) => void;
  porVencer7Dias: boolean;
  handleTogglePorVencer: () => void;
}

export function ComplejosFiltros({
  estadoFilter,
  handleSelectEstadoFilter,
  porVencer7Dias,
  handleTogglePorVencer,
}: ComplejosFiltrosProps) {
  return (
    <>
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

    </>
  );
}
