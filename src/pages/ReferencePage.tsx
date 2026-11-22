import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Cpu, ShieldCheck } from 'lucide-react';
import type { ManifestData } from '../types/chip';
import { OVERVIEW_ONLY_DISCIPLINES } from '../data/curriculum';

interface ReferencePageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
}

/** Lookup material that every topic leans on: the specimens and the neighboring disciplines. */
export function ReferencePage({ manifest, activeSpecimenId, onChangeSpecimen }: ReferencePageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  return (
    <main className="mx-auto max-w-[1420px] px-5 pb-24 pt-8">
      <Link to="/" className="ds-btn ds-btn-compact no-underline">
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
        <span>Course Map</span>
      </Link>

      <header className="mt-8 max-w-3xl">
        <h1 className="font-ds-display text-4xl font-extrabold tracking-tight text-ds-ink sm:text-[42px] sm:leading-[1.12]">
          Reference
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.65] text-ds-ink-body">
          The designs every lab measures, and the engineering disciplines that sit next to the course without
          a topic of their own. Term definitions live in the Glossary, which opens from the top bar on any page.
        </p>
      </header>

      <section className="mt-12" aria-labelledby="specimens-heading">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <h2 id="specimens-heading" className="font-ds-display text-[28px] font-extrabold text-ds-ink">
              Three Real SKY130 Silicon Specimens
            </h2>
            <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
              Every interactive lab draws from three real digital circuits compiled through the identical
              SkyWater{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">
                sky130_fd_sc_hd
              </code>{' '}
              flow, from a {manifest.specimens[0]?.metrics.cellCount ?? 35}-cell pipeline where every single
              gate is readable up to a full 32-bit processor core. Selecting a row makes that specimen the
              active one in every lab.
            </p>
          </div>
          <Link to="/explorer" className="ds-btn ds-btn-compact no-underline">
            <span>Explore all three in 2D &amp; 3D</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>

        <div className="ds-sheet mt-6 overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                <th className="px-5 py-3.5">Specimen Tier</th>
                <th className="px-4 py-3.5">Design</th>
                <th className="px-4 py-3.5 text-right">Std Cells</th>
                <th className="px-4 py-3.5 text-right">Die Size (um)</th>
                <th className="px-4 py-3.5 text-right">Clock Period</th>
                <th className="px-4 py-3.5 text-right">Setup Slack</th>
                <th className="px-4 py-3.5 text-right">Worst IR Drop</th>
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {manifest.specimens.map((sp) => (
                <tr
                  key={sp.id}
                  onClick={() => onChangeSpecimen(sp.id)}
                  className={`cursor-pointer transition-colors ${
                    sp.id === activeSpecimen.id ? 'bg-ds-mint-tint' : 'hover:bg-ds-draft'
                  }`}
                >
                  <td className="px-5 py-4 font-bold text-ds-ink">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 text-ds-mint-deep" strokeWidth={2} />
                      <span>{sp.tier}</span>
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <div className="font-bold text-ds-ink">{sp.name}</div>
                    <div className="text-xs text-ds-muted">{sp.tagline}</div>
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono font-semibold tabular-nums text-ds-ink">
                    {sp.metrics.cellCount.toLocaleString()}
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.dieWidthUm.toFixed(0)} x {sp.metrics.dieHeightUm.toFixed(0)}
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.clockPeriodNs.toFixed(2)} ns
                  </td>
                  <td
                    className={`px-4 py-4 text-right font-ds-mono font-bold tabular-nums ${
                      sp.metrics.wnsSetupNs >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                    }`}
                  >
                    {sp.metrics.wnsSetupNs >= 0 ? '+' : ''}
                    {sp.metrics.wnsSetupNs.toFixed(3)} ns
                  </td>
                  <td className="px-4 py-4 text-right font-ds-mono tabular-nums text-ds-muted">
                    {sp.metrics.irDropWorstMv.toFixed(2)} mV
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-14" aria-labelledby="disciplines-heading">
        <div className="max-w-3xl">
          <h2 id="disciplines-heading" className="font-ds-display text-[28px] font-extrabold text-ds-ink">
            Surrounding Disciplines
          </h2>
          <p className="prose-measure mt-2 text-[15.5px] text-ds-ink-body">
            Three neighboring engineering disciplines sit right beside signoff and directly shape its inputs,
            constraints, and test modes.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {OVERVIEW_ONLY_DISCIPLINES.map((disc) => (
            <div key={disc.id} className="ds-sheet p-5">
              <div className="flex items-center gap-2 text-ds-ink">
                <ShieldCheck className="h-4 w-4 shrink-0 text-ds-mint-deep" strokeWidth={2} />
                <h3 className="font-ds-display text-[19px] font-bold leading-snug">{disc.title}</h3>
              </div>
              <p className="mt-1.5 font-ds-mono text-xs font-semibold text-ds-muted">Sits at: {disc.sitsAt}</p>
              <p className="mt-3 text-[14.5px] leading-relaxed text-ds-ink">{disc.question}</p>
              <p className="mt-2.5 text-[14px] leading-relaxed text-ds-muted">
                <span className="font-semibold text-ds-ink">How it touches signoff:</span>{' '}
                {disc.signoffTouchpoint}
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
