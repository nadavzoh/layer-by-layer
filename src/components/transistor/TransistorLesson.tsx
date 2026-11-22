import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Box, SquareSplitHorizontal } from 'lucide-react';
import type { MosfetSweepsData } from '../../types/chip';
import { ACCENTS, SILICON_MATERIALS, STATUS_BADGES, SURFACES } from '../../design-system';
import { classifyRegime, formatCurrentUa, interpolateIdUa, kneeVdsV, outputCurveUa } from '../../lib/mosfet';
import { ProvenanceBadge } from '../ProvenanceBadge';
import { MosfetStage, type MosfetLayers, type MosfetMasks, type MosfetView } from './MosfetStage';
import { OutputCurveSparkline } from './DeviceCharts';

export interface LessonStep {
  id: string;
  /** Short label for the quick-jump bar */
  tab: string;
  title: string;
  body: ReactNode;
  noteHead: string;
  note: ReactNode;
  layers: MosfetLayers;
  /** Bias preset applied when the step is entered (operate mode) */
  vgs?: number;
  vds?: number;
  /** Four instrument readouts for build mode */
  facts?: { label: string; value: string }[];
}

interface TransistorLessonProps {
  mode: 'build' | 'operate';
  steps: LessonStep[];
  sweeps: MosfetSweepsData;
  /** Reports live bias so the page can reuse it in its own sections */
  onBiasChange?: (bias: { vgs: number; vds: number }) => void;
}

const MASK_LABELS: { key: keyof MosfetMasks; label: string; swatch: string }[] = [
  { key: 'poly', label: 'Poly gate', swatch: SILICON_MATERIALS.poly.front },
  { key: 'oxide', label: 'Gate oxide', swatch: SILICON_MATERIALS.oxide.front },
  { key: 'channel', label: 'Channel', swatch: SILICON_MATERIALS.channel.front },
  { key: 'field', label: 'Gate field', swatch: ACCENTS.fieldArrow },
];

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
}

export function TransistorLesson({ mode, steps, sweeps, onBiasChange }: TransistorLessonProps) {
  const nfet = sweeps.nfet;
  const vdd = sweeps.vddV;
  const vth = nfet.metrics.vthV ?? 0.7;

  const [stepIdx, setStepIdx] = useState(0);
  const [view, setView] = useState<MosfetView>('iso');
  const [masks, setMasks] = useState<MosfetMasks>({ poly: true, oxide: true, channel: true, field: true });
  const [vgs, setVgs] = useState(steps[0].vgs ?? 0);
  const [vds, setVds] = useState(steps[0].vds ?? 0);

  const step = steps[stepIdx];
  const operate = mode === 'operate';

  const goTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(steps.length - 1, idx));
    setStepIdx(clamped);
    const target = steps[clamped];
    if (target.vgs !== undefined) setVgs(target.vgs);
    if (target.vds !== undefined) setVds(target.vds);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight') goTo(stepIdx + 1);
      else if (e.key === 'ArrowLeft') goTo(stepIdx - 1);
      else if (e.key === 'v' || e.key === 'V') setView((v) => (v === 'iso' ? 'section' : 'iso'));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    onBiasChange?.({ vgs, vds });
  }, [onBiasChange, vgs, vds]);

  const live = useMemo(() => {
    const curve = outputCurveUa(nfet, vgs);
    const knee = kneeVdsV(nfet.vdsAxisV, curve);
    const idUa = interpolateIdUa(nfet, vgs, vds);
    return { knee, idUa, regime: classifyRegime(vgs, vds, vth, knee) };
  }, [nfet, vgs, vds, vth]);

  const current = formatCurrentUa(live.idUa);
  const badge = STATUS_BADGES[live.regime];
  const overdrive = vgs - vth;

  return (
    <div className="mt-8 grid grid-cols-1 gap-[18px] min-[1060px]:grid-cols-[400px_minmax(0,1fr)]">
      {/* Guide panel */}
      <section aria-label="Lesson guide" className="ds-sheet flex flex-col p-6">
        <p className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
          Step {stepIdx + 1} of {steps.length}
        </p>
        <h2 className="mt-2 font-ds-display text-[26px] font-extrabold leading-[1.15] text-ds-ink">{step.title}</h2>
        <div className="mt-3 space-y-3 text-[15.5px] leading-[1.65] text-ds-ink-body">{step.body}</div>

        <div className="ds-note mt-5">
          <p className="font-ds-mono text-xs font-bold uppercase tracking-wider">{step.noteHead}</p>
          <div className="mt-1.5 leading-relaxed">{step.note}</div>
        </div>

        {operate && (
          <div className="mt-5 space-y-3">
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
              <label htmlFor="bias-vgs" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">Gate voltage, Vgs</span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{vgs.toFixed(2)} V</span>
              </label>
              <input
                id="bias-vgs"
                type="range"
                min={0}
                max={vdd}
                step={0.05}
                value={vgs}
                onChange={(e) => setVgs(Number(e.target.value))}
                className="ds-slider ds-slider-amber mt-2.5 w-full"
              />
            </div>
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
              <label htmlFor="bias-vds" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">Drain voltage, Vds</span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums text-ds-ink">{vds.toFixed(2)} V</span>
              </label>
              <input
                id="bias-vds"
                type="range"
                min={0}
                max={vdd}
                step={0.05}
                value={vds}
                onChange={(e) => setVds(Number(e.target.value))}
                className="ds-slider mt-2.5 w-full"
              />
            </div>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 pt-6">
          <button type="button" className="ds-btn" onClick={() => goTo(stepIdx - 1)} disabled={stepIdx === 0}>
            <ArrowLeft className="h-4 w-4" strokeWidth={2} />
            <span>Back</span>
          </button>
          <button
            type="button"
            className="ds-btn ds-btn-primary"
            onClick={() => goTo(stepIdx + 1)}
            disabled={stepIdx === steps.length - 1}
          >
            <span>Next step</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
      </section>

      {/* Stage panel */}
      <section
        aria-label="Transistor drafting stage"
        className="ds-sheet flex min-w-0 flex-col p-4 sm:p-5 min-[1060px]:sticky min-[1060px]:top-[90px] min-[1060px]:self-start"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="ds-segmented" role="tablist" aria-label="Drawing view">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'iso'}
              className="ds-segmented-item inline-flex items-center gap-1.5"
              onClick={() => setView('iso')}
            >
              <Box className="h-3.5 w-3.5" strokeWidth={2} />
              Isometric Cutaway
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'section'}
              className="ds-segmented-item inline-flex items-center gap-1.5"
              onClick={() => setView('section')}
            >
              <SquareSplitHorizontal className="h-3.5 w-3.5" strokeWidth={2} />
              Front Cross-Section
            </button>
          </div>
          {operate ? (
            <ProvenanceBadge
              kind="Physics Simulation"
              detail={`Drain current and the I-V curve come from ${sweeps.simulator.split(':')[0].trim()} running the real ${nfet.device} model (W ${nfet.widthUm} um, L ${nfet.lengthUm} um, typical corner). The drawing itself is a schematic illustration: channel thickness and electron dots are not to scale.`}
            />
          ) : (
            <ProvenanceBadge
              kind="Educational Model"
              detail="A schematic, not-to-scale drawing of a planar NMOS transistor. Vertical dimensions are exaggerated so the 4 nm oxide is visible; quoted sizes are from the SKY130 process."
            />
          )}
        </div>

        <div
          className="ds-draft-stage mt-3.5 overflow-hidden !p-0"
          style={{
            backgroundImage: `radial-gradient(${SURFACES.dotGrid} 1.1px, transparent 1.3px)`,
            backgroundSize: '18px 18px',
          }}
        >
          <MosfetStage
            view={view}
            layers={step.layers}
            masks={masks}
            vgs={operate ? vgs : 0}
            vds={operate ? vds : 0}
            vth={vth}
            kneeV={live.knee}
            currentShare={live.idUa / nfet.metrics.ionUa}
            showBias={operate}
            vddV={vdd}
          />
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          {(operate || step.layers.oxide) && (
            <span className="mr-1 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">Show</span>
          )}
          {MASK_LABELS.filter((m) => operate || ((m.key === 'poly' || m.key === 'oxide') && step.layers[m.key])).map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={masks[m.key]}
              className="ds-mask-toggle"
              onClick={() => setMasks((prev) => ({ ...prev, [m.key]: !prev[m.key] }))}
            >
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-[3px] border border-ds-ink-line"
                style={{ background: masks[m.key] ? m.swatch : SURFACES.sheet }}
              />
              {m.label}
            </button>
          ))}
          <span className="ml-auto hidden font-ds-mono text-xs text-ds-muted sm:inline">
            Keys: arrows step, V switches view
          </span>
        </div>

        {/* Instrument strip */}
        {operate ? (
          <div className="mt-3.5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="ds-meter">
              <div className="text-xs font-semibold text-ds-muted">Gate minus threshold</div>
              <div className="mt-1 text-[19px] font-bold text-ds-ink">
                {overdrive >= 0 ? '+' : '-'}
                {Math.abs(overdrive).toFixed(2)} V
              </div>
              <div className="mt-0.5 text-xs text-ds-muted">Vth {vth.toFixed(2)} V</div>
            </div>
            <div className="ds-meter">
              <div className="text-xs font-semibold text-ds-muted">Channel state</div>
              <div className="mt-1.5">
                <span className="ds-badge" style={{ background: badge.bg, color: badge.ink }}>
                  {badge.label}
                </span>
              </div>
              <div className="mt-1.5 text-xs text-ds-muted">
                {live.regime === 'cutoff' ? 'No channel yet' : `Knee at ${live.knee.toFixed(2)} V`}
              </div>
            </div>
            <div className={`ds-meter ${live.regime === 'cutoff' ? '' : 'ds-meter-highlight'}`}>
              <div className="text-xs font-semibold text-ds-muted">Drain current, Id</div>
              <div className="mt-1 text-[19px] font-bold text-ds-ink">
                {current.value} <span className="text-[13px] font-semibold">{current.unit}</span>
              </div>
              <div className="mt-0.5 text-xs text-ds-muted">per um of gate width</div>
            </div>
            <div className="ds-meter !px-2.5 !py-2">
              <div className="px-1.5 text-xs font-semibold text-ds-muted">Id vs Vds at this gate</div>
              <OutputCurveSparkline nfet={nfet} vgs={vgs} vds={vds} idUa={live.idUa} />
            </div>
          </div>
        ) : (
          <div className="mt-3.5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            {(step.facts ?? []).map((fact) => (
              <div key={fact.label} className="ds-meter">
                <div className="text-xs font-semibold text-ds-muted">{fact.label}</div>
                <div className="mt-1 font-ds-sans text-[14.5px] font-bold leading-snug text-ds-ink">{fact.value}</div>
              </div>
            ))}
          </div>
        )}

        {/* Step quick-jump bar */}
        <div className="mt-3.5 flex flex-wrap gap-2" role="tablist" aria-label="Lesson steps">
          {steps.map((s, idx) => {
            const active = idx === stepIdx;
            const done = idx < stepIdx;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => goTo(idx)}
                className={`inline-flex flex-1 basis-[120px] items-center gap-2 rounded-[10px] border-[1.5px] px-3 py-2 text-left font-ds-mono text-xs font-bold transition-colors ${
                  active
                    ? 'border-ds-ink-line bg-ds-ink text-white'
                    : done
                      ? 'border-ds-mint-border bg-ds-mint-tint text-ds-ink hover:border-ds-ink-line'
                      : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                }`}
              >
                <span className="tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                <span className="truncate">{s.tab}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
