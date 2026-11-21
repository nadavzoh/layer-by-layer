import type { ReactNode } from 'react';
import type { ProvenanceKind } from '../types/chip';
import { ProvenanceBadge } from './ProvenanceBadge';

interface LabFrameProps {
  title: string;
  subtitle?: string;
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
      className={`my-10 overflow-hidden rounded-lg border ${
        dark
          ? 'border-[#253047] bg-[#0B0F17] text-[#E2E8F0] shadow-[0_12px_36px_rgba(9,13,22,0.22)]'
          : 'border-[#DFDCD4] bg-white text-[#17191C] shadow-[0_6px_24px_rgba(23,25,28,0.04)]'
      } ${className}`}
    >
      <header
        className={`flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5 ${
          dark ? 'border-[#1E293B] bg-[#0F1521]' : 'border-[#EAE7DF] bg-[#FAF9F6]'
        }`}
      >
        <div className="min-w-0">
          <h3
            className={`font-serif text-[18px] font-semibold leading-snug tracking-tight ${
              dark ? 'text-[#F8FAFC]' : 'text-[#17191C]'
            }`}
          >
            {title}
          </h3>
          {subtitle && (
            <p className={`mt-0.5 text-[13px] ${dark ? 'text-[#94A3B8]' : 'text-[#525866]'}`}>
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
