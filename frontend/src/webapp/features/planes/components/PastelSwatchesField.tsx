import { Check } from "lucide-react";
import { getThemeById, PLAN_PASTEL_THEMES, type PlanPastelThemeId } from "@/webapp/features/planes/planThemeStorage";

export function PastelSwatchesField({
  value,
  onChange,
}: {
  value: PlanPastelThemeId;
  onChange: (next: PlanPastelThemeId) => void;
}) {
  const selectedTheme = getThemeById(value);

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-[#475569]">
          Color pastel de tarjeta
        </span>
        <span className="text-xs font-medium text-[#334155]">
          {selectedTheme.name}
        </span>
      </div>
      <div className="grid grid-cols-9 gap-2">
        {PLAN_PASTEL_THEMES.map((theme) => {
          const selected = theme.id === value;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => onChange(theme.id)}
              title={theme.name}
              aria-label={`Color ${theme.name}`}
              aria-pressed={selected}
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-transform active:scale-95 ${
                selected ? "scale-105 ring-2 ring-[#1E40AF] ring-offset-1" : ""
              }`}
              style={{
                backgroundColor: theme.bg,
                borderColor: selected ? "#1E40AF" : theme.border,
              }}
            >
              {selected && <Check className="h-4 w-4 text-[#0F172A]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
