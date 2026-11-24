import type { ReactNode } from 'react';
import type { ProvenanceKind } from '../types/chip';
import { ProvenanceBadge } from './ProvenanceBadge';

interface LabFrameProps {
  title: ReactNode;
  subtitle?: ReactNode;
  provenance: ProvenanceKind;
  provenanceDetail: string;
  dark?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function LabFrame({
  title,
  subtitle,
  provenance,
  provenanceDetail,
  dark = false,
  headerRight,
  children,
  className = '',
}: LabFrameProps) {
  return (
    <section
      className={`my-10 overflow-hidden rounded-[18px] border-[1.5px] border-ds-ink-line shadow-ds-sheet ${
        dark
          ? 'bg-ds-scope-bg text-[#E2E8F0]'
          : 'bg-ds-sheet text-ds-ink'
      } ${className}`}
    >
      <header
        className={`flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] px-5 py-4 ${
          dark
            ? 'border-ds-scope-border bg-ds-scope-panel'
            : 'border-ds-line bg-ds-draft'
        }`}
      >
        <div className="min-w-0">
          <h2
            className={`font-ds-display text-[19px] font-bold leading-snug tracking-tight ${
              dark ? 'text-[#F8FAFC]' : 'text-ds-ink'
            }`}
          >
            {title}
          </h2>
          {subtitle && (
            <p className={`mt-1 text-[13.5px] ${dark ? 'text-[#B8C4D8]' : 'text-ds-muted'}`}>
              {subtitle}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {headerRight}
          <ProvenanceBadge kind={provenance} detail={provenanceDetail} dark={dark} />
        </div>
      </header>

      <div>{children}</div>
    </section>
  );
}
