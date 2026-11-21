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
    light: 'bg-[#ECFDF3] text-[#14532D] border-[#BBF7D0]',
    dark: 'bg-[#0F291E] text-[#86EFAC] border-[#1F4D36]',
    dot: 'bg-[#15803D]',
  },
  'Physics Simulation': {
    light: 'bg-[#EDF2FF] text-[#1E3A8A] border-[#BFDBFE]',
    dark: 'bg-[#112244] text-[#93C5FD] border-[#25447A]',
    dot: 'bg-[#1D5BFF]',
  },
  'Educational Model': {
    light: 'bg-[#FFFBEB] text-[#78350F] border-[#FDE68A]',
    dark: 'bg-[#2E220D] text-[#FCD34D] border-[#573E14]',
    dot: 'bg-[#B45309]',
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
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium tracking-tight transition-colors ${
          dark ? st.dark : st.light
        }`}
      >
        <Icon className="h-3 w-3 shrink-0" strokeWidth={1.7} />
        <span>{kind}</span>
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute right-0 top-full z-40 mt-2 w-72 rounded-md border p-3 text-left text-xs leading-relaxed shadow-lg ${
            dark
              ? 'border-[#2B3954] bg-[#0F172A] text-[#E2E8F0]'
              : 'border-[#DDD8CE] bg-white text-[#17191C]'
          }`}
        >
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            <span className={`inline-block h-2 w-2 rounded-full ${st.dot}`} />
            <span>{kind}</span>
          </div>
          <p className={dark ? 'text-[#CBD5E1]' : 'text-[#525866]'}>{detail}</p>
        </div>
      )}
    </div>
  );
}
