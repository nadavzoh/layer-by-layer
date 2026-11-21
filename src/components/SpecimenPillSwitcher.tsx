import type { SpecimenEntry } from '../types/chip';

interface SpecimenPillSwitcherProps {
  specimens: SpecimenEntry[];
  activeId: string;
  onChange: (id: string) => void;
  dark?: boolean;
  compact?: boolean;
}

export function SpecimenPillSwitcher({
  specimens,
  activeId,
  onChange,
  dark = false,
  compact = false,
}: SpecimenPillSwitcherProps) {
  return (
    <div
      role="tablist"
      aria-label="Select SKY130 chip specimen"
      className={`inline-flex items-center rounded-md border p-0.5 ${
        dark
          ? 'border-[#253149] bg-[#0B101A]'
          : 'border-[#DFDCD4] bg-[#F3F1EC]'
      }`}
    >
      {specimens.map((sp) => {
        const active = sp.id === activeId;
        return (
          <button
            key={sp.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(sp.id)}
            className={`rounded px-2.5 py-1 text-left text-xs transition-colors ${
              active
                ? dark
                  ? 'bg-[#1D5BFF] text-white font-medium shadow-xs'
                  : 'bg-white text-[#17191C] font-medium shadow-xs'
                : dark
                  ? 'text-[#94A3B8] hover:text-[#E2E8F0]'
                  : 'text-[#525866] hover:text-[#17191C]'
            }`}
          >
            <span>{sp.tier}</span>
            {!compact && (
              <span
                className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                  active
                    ? dark
                      ? 'text-[#DBEAFE]'
                      : 'text-[#525866]'
                    : dark
                      ? 'text-[#64748B]'
                      : 'text-[#757C8A]'
                }`}
              >
                {sp.metrics.cellCount.toLocaleString()} cells
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
