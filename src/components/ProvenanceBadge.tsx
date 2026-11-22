import { useState } from 'react';
import { Cpu, FlaskConical, Compass } from 'lucide-react';
import type { ProvenanceKind } from '../types/chip';

interface ProvenanceBadgeProps {
  kind: ProvenanceKind;
  detail: string;
  dark?: boolean;
}

const STYLES: Record<
  ProvenanceKind,
  {
    light: string;
    dark: string;
    dot: string;
  }
> = {
  'Flow Output': {
    light: 'bg-ds-mint text-ds-ink border-ds-ink-line',
    dark: 'bg-[#123322] text-[#C6E6AB] border-[#3F7A4D]',
    dot: 'bg-ds-mint-deep',
  },
  'Physics Simulation': {
    light: 'bg-ds-sky text-ds-sky-ink border-ds-ink-line',
    dark: 'bg-[#13294B] text-[#BCE0FD] border-[#3B6EA8]',
    dot: 'bg-ds-sky-ink',
  },
  'Educational Model': {
    light: 'bg-ds-amber text-ds-ink border-ds-ink-line',
    dark: 'bg-[#36260A] text-[#FAD885] border-[#8A611C]',
    dot: 'bg-ds-amber-deep',
  },
};

export function ProvenanceBadge({ kind, detail, dark = false }: ProvenanceBadgeProps) {
  const [open, setOpen] = useState(false);
  const st = STYLES[kind];

  const Icon =
    kind === 'Flow Output' ? Cpu : kind === 'Physics Simulation' ? FlaskConical : Compass;

  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`${kind}: ${detail}`}
        className={`inline-flex items-center gap-1.5 rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold leading-none tracking-tight transition-colors ${
          dark ? st.dark : st.light
        }`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
        <span>{kind}</span>
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute right-0 top-full z-40 mt-2 w-72 rounded-[12px] border-[1.5px] p-3.5 text-left text-xs leading-relaxed shadow-ds-sheet ${
            dark
              ? 'border-ds-scope-border bg-ds-scope-panel text-[#F8FAFC]'
              : 'border-ds-ink-line bg-ds-sheet text-ds-ink'
          }`}
        >
          <div className="mb-1.5 flex items-center gap-2 font-ds-mono text-xs font-bold">
            <span className={`inline-block h-2.5 w-2.5 rounded-full border border-ds-ink-line ${st.dot}`} />
            <span>{kind}</span>
          </div>
          <p className={dark ? 'text-[#B8C4D8]' : 'text-ds-muted'}>{detail}</p>
        </div>
      )}
    </div>
  );
}
