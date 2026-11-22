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
      className={`inline-flex items-center gap-1 rounded-[10px] border-[1.5px] p-1 ${
        dark
          ? 'border-ds-scope-border bg-ds-scope-bg'
          : 'border-ds-ink-line bg-ds-draft'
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
            className={`rounded-[7px] px-3 py-2 text-left font-ds-mono text-xs font-bold leading-none transition-colors ${
              active
                ? dark
                  ? 'bg-ds-mint text-ds-ink'
                  : 'bg-ds-ink text-white'
                : dark
                  ? 'text-[#B8C4D8] hover:text-white'
                  : 'text-ds-muted hover:text-ds-ink'
            }`}
          >
            <span>{sp.tier}</span>
            {!compact && (
              <span
                className={`ml-1.5 font-ds-mono text-xs font-medium tabular-nums ${
                  active
                    ? dark
                      ? 'text-ds-ink-body'
                      : 'text-[#D6E2DA]'
                    : dark
                      ? 'text-[#9BA8BE]'
                      : 'text-ds-muted'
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
