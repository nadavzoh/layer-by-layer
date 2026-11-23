import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ManifestData, ParasiticsData, SpiceSweepsData } from '../types/chip';
import { loadParasitics, loadSpiceSweeps } from '../data/loader';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { ACCENTS, INK, SURFACES } from '../design-system';

interface NoiseChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const NOISE_QUESTIONS: CheckQuestion[] = [
  {
    id: 'noise-q1',
    prompt:
      "A victim net and a strongly coupled neighbor aggressor wire switch in the EXACT SAME direction (both rising 0 -> 1.8 V) at the same moment. What happens to the victim net's propagation delay?",
    options: [
      { id: 'a', label: 'The victim slows down dramatically (delay pushout), hurting setup time.' },
      {
        id: 'b',
        label: 'The victim speeds up (negative delta-delay), which can unexpectedly trigger a Hold violation on a fast path.',
      },
      { id: 'c', label: 'Same-direction switching causes zero timing change; only opposite switching matters.' },
    ],
    correctId: 'b',
    explanation:
      'Because both wires rise together, the voltage difference across the coupling capacitor stays near zero, so the victim driver no longer has to charge that coupling capacitance. The net speeds up, which helps setup but eats into hold margin.',
  },
  {
    id: 'noise-q2',
    prompt:
      'Signal-integrity signoff flags a 720 mV crosstalk glitch on a quiet victim net driven by a tiny 1x buffer running parallel to a wide clock bus. Which combination of physical fixes directly reduces the glitch peak?',
    options: [
      {
        id: 'a',
        label: 'Upsize the victim driver (stronger transistor holds the wire tighter to ground) and widen the metal spacing or insert a grounded shield wire between them.',
      },
      { id: 'b', label: "Slow down the chip's main clock frequency by 20%." },
      { id: 'c', label: 'Shrink the victim wire width so it has higher resistance.' },
    ],
    correctId: 'a',
    explanation:
      'Glitch amplitude depends on the impedance ratio between the coupling capacitance injection and the victim driver holding the line steady. Stronger victim drivers lower hold-down impedance, while wider spacing or grounded shielding directly shrinks coupling capacitance C_c.',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'noise-q1': 'crosstalk',
  'noise-q2': 'crosstalk',
};

const GLITCH_LIMIT_MV = 630;

export function NoiseChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  pageSlug,
  completedChapters,
  onChapterCompleted,
}: NoiseChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [spice, setSpice] = useState<SpiceSweepsData | null>(null);
  const [parasitics, setParasitics] = useState<ParasiticsData | null>(null);

  const [mode, setMode] = useState<'glitch' | 'opposite' | 'same'>('glitch');
  const [driverId, setDriverId] = useState<'weak' | 'medium' | 'strong'>('weak');
  const [couplingRatio, setCouplingRatio] = useState<number>(0.6);
  const [selectedNetIdx, setSelectedNetIdx] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setSelectedNetIdx(0);
    Promise.all([loadSpiceSweeps(), loadParasitics(activeSpecimen.id)]).then(([s, p]) => {
      if (!cancelled) {
        setSpice(s);
        setParasitics(p);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const activeCase = useMemo(() => {
    if (!spice) return null;
    return (
      spice.crosstalk.cases.find(
        (c) => c.driverId === driverId && Math.abs(c.couplingRatio - couplingRatio) < 0.01
      ) ?? spice.crosstalk.cases[0]
    );
  }, [couplingRatio, driverId, spice]);

  const featuredNet = parasitics?.featuredNets[selectedNetIdx] ?? parasitics?.featuredNets[0] ?? null;

  const { topic, page, isFirst } = findTopicPage('noise', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = NOISE_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Because modern chip wires are packed side-by-side at sub-micron pitch, a large fraction of every
            wire&apos;s capacitance connects not to ground, but directly to neighboring signal wires. When a fast{' '}
            <strong className="text-ds-ink">aggressor</strong> wire switches, its electric field injects charge
            into its <strong className="text-ds-ink">victim</strong> neighbor, creating either a voltage{' '}
            <strong className="text-ds-ink">glitch</strong> on a quiet line or a{' '}
            <strong className="text-ds-ink">crosstalk delta-delay</strong> on a switching line.
          </p>
        ) : undefined
      }
    >

      {/* Section 1: Real ngspice Aggressor-Victim Crosstalk Lab */}
      {page.slug === 'crosstalk' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              The lab below replays precomputed <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">ngspice-36</code> waveforms
              (modeling a 450 um parallel SKY130 <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met2</code> bus at 1.8 V).
              First trigger a <strong className="text-ds-ink">Static Victim Glitch</strong> with a weak 1x driver
              at 75% coupling - watch the spike cross the 630 mV receiver noise budget, then repair it by upsizing
              the victim driver or widening spacing. Next switch to <strong className="text-ds-ink">Opposite</strong>{' '}
              and <strong className="text-ds-ink">Same-Direction</strong> switching to compare the shifted victim
              edge against the dashed quiet baseline.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              When the neighbor swings the opposite way, the voltage across the coupling capacitor changes by
              twice the supply, so the victim&apos;s driver has to move twice the charge: the coupling capacitance
              counts double. When both wires swing together, it hardly counts at all.
            </p>
          </div>

          <LabFrame
            title="Aggressor-Victim Crosstalk Oscilloscope"
            subtitle="Real ngspice coupled 6-segment distributed RC interconnect waveforms across coupling ratios and driver strengths."
            provenance="Physics Simulation"
            provenanceDetail={`Simulated offline via ${spice?.simulator ?? 'ngspice-36'} on coupled 450 um SKY130 met2 lines (C_total = 110 fF, R_wire = 550 Ohm, VDD = 1.8 V). Receiver glitch margin shown at 35% VDD (630 mV).`}
          >
            {!spice || !activeCase ? (
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">
                Loading ngspice crosstalk sweeps...
              </div>
            ) : (
              <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[370px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
                <div className="space-y-5 bg-ds-draft p-5">
                  <div>
                    <div className="mb-2 font-ds-mono text-xs font-bold uppercase text-ds-muted">
                      Aggressor Switching Scenario
                    </div>
                    <div className="space-y-2">
                      {[
                        { id: 'glitch', title: 'Static Victim Glitch', sub: 'Victim quiet (0V), aggressor rises' },
                        {
                          id: 'opposite',
                          title: 'Opposite Switching (Setup Pushout)',
                          sub: 'Victim rises while aggressor falls (coupling counts double)',
                        },
                        {
                          id: 'same',
                          title: 'Same-Direction (Hold Speedup)',
                          sub: 'Both rise together (effective cap drops)',
                        },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMode(opt.id as 'glitch' | 'opposite' | 'same')}
                          className={`block w-full rounded-[11px] border-[1.5px] px-3.5 py-2.5 text-left transition-colors ${
                            mode === opt.id
                              ? 'border-ds-ink-line bg-ds-mint shadow-ds-chip'
                              : 'border-ds-line bg-ds-sheet hover:border-ds-ink-line'
                          }`}
                        >
                          <div className="font-ds-mono text-xs font-bold text-ds-ink">{opt.title}</div>
                          <div className="mt-0.5 text-xs text-ds-muted">{opt.sub}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-baseline justify-between text-xs">
                      <span className="font-ds-mono font-bold uppercase text-ds-muted">Coupling Share</span>
                      <span className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                        {Math.round(couplingRatio * 100)}% ({activeCase.cCouplingFf.toFixed(1)} fF)
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {spice.crosstalk.couplingRatios.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setCouplingRatio(r)}
                          className={`rounded-[8px] border-[1.5px] py-2 font-ds-mono text-xs font-bold tabular-nums ${
                            Math.abs(couplingRatio - r) < 0.01
                              ? 'border-ds-ink-line bg-ds-ink text-white'
                              : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                          }`}
                        >
                          {Math.round(r * 100)}%
                        </button>
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-ds-muted">
                      Higher coupling models tighter metal spacing or longer parallel run length.
                    </p>
                  </div>

                  <div>
                    <div className="mb-2 font-ds-mono text-xs font-bold uppercase text-ds-muted">
                      Victim Driver Strength
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {spice.crosstalk.victimDrivers.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDriverId(d.id)}
                          className={`rounded-[9px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold ${
                            driverId === d.id
                              ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                              : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                          }`}
                        >
                          {d.id === 'weak' ? '1x Weak' : d.id === 'medium' ? '2x Med' : '4x Strong'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                    <div className="mb-2 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                      Cross-Section Coupling Model
                    </div>
                    <svg viewBox="0 0 300 94" className="block w-full">
                      <rect x={0} y={76} width={300} height={16} rx={3} fill="#DCE5DE" stroke={SURFACES.inkLine} strokeWidth="1.2" />
                      <text x={150} y={88} textAnchor="middle" fill={INK.primary} fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                        Silicon Ground Plane
                      </text>
                      {(() => {
                        const gap = Math.round(92 - couplingRatio * 68);
                        const ax = 150 - gap * 0.5 - 54;
                        const vx = 150 + gap * 0.5;
                        return (
                          <>
                            <rect x={ax} y={24} width={54} height={26} rx={5} fill={ACCENTS.rose} stroke={SURFACES.inkLine} strokeWidth="1.6" />
                            <text x={ax + 27} y={41} textAnchor="middle" fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                              Agg
                            </text>
                            <rect x={vx} y={24} width={54} height={26} rx={5} fill={ACCENTS.sky} stroke={SURFACES.inkLine} strokeWidth="1.6" />
                            <text x={vx + 27} y={41} textAnchor="middle" fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                              Vic
                            </text>
                            <line x1={ax + 54} y1={37} x2={145} y2={37} stroke={ACCENTS.fieldArrow} strokeWidth="1.8" />
                            <line x1={145} y1={28} x2={145} y2={46} stroke={ACCENTS.fieldArrow} strokeWidth="2.2" />
                            <line x1={155} y1={28} x2={155} y2={46} stroke={ACCENTS.fieldArrow} strokeWidth="2.2" />
                            <line x1={155} y1={37} x2={vx} y2={37} stroke={ACCENTS.fieldArrow} strokeWidth="1.8" />
                            <text
                              x={150}
                              y={16}
                              textAnchor="middle"
                              fill={ACCENTS.amberDeep}
                              fontSize="11.5"
                              fontWeight="700"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              C_c = {activeCase.cCouplingFf.toFixed(0)} fF
                            </text>
                            <line x1={vx + 27} y1={50} x2={vx + 27} y2={76} stroke={SURFACES.inkLine} strokeDasharray="3 2" strokeWidth="1.4" />
                            <text x={vx + 34} y={68} fill={INK.muted} fontSize="11" fontFamily="JetBrains Mono, monospace">
                              {activeCase.cGroundFf.toFixed(0)}fF
                            </text>
                          </>
                        );
                      })()}
                    </svg>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-5 p-6">
                  {(() => {
                    const glitchFail = mode === 'glitch' && activeCase.glitchPeakMv > GLITCH_LIMIT_MV;
                    const delayImpact =
                      mode === 'opposite'
                        ? activeCase.oppositeDeltaPs
                        : mode === 'same'
                          ? activeCase.sameDeltaPs
                          : 0;
                    return (
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div
                          className={`ds-meter ${
                            glitchFail ? 'border-ds-ink-line bg-ds-rose' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-ds-muted">
                            <span className="font-semibold">Peak Glitch</span>
                            {mode === 'glitch' && (
                              <span className="inline-flex items-center gap-1 font-bold text-ds-ink">
                                {glitchFail ? (
                                  <AlertTriangle className="h-3.5 w-3.5 text-[#991B1B]" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-ds-mint-deep" />
                                )}
                                {glitchFail ? 'FAIL' : 'SAFE'}
                              </span>
                            )}
                          </div>
                          <div
                            className={`mt-1 text-2xl font-bold ${
                              glitchFail ? 'text-[#991B1B]' : 'text-ds-ink'
                            }`}
                          >
                            {activeCase.glitchPeakMv.toFixed(0)} mV
                          </div>
                          <div className="mt-0.5 text-xs text-ds-muted">
                            Limit: {GLITCH_LIMIT_MV} mV (35% VDD)
                          </div>
                        </div>

                        <div className="ds-meter">
                          <div className="text-xs font-semibold text-ds-muted">Opposite (Setup)</div>
                          <div className="mt-1 text-2xl font-bold text-ds-amber-deep">
                            +{activeCase.oppositeDeltaPs.toFixed(1)} ps
                          </div>
                          <div className="mt-0.5 text-xs text-ds-muted">
                            Delay pushout vs quiet
                          </div>
                        </div>

                        <div className="ds-meter ds-meter-highlight">
                          <div className="text-xs font-semibold text-ds-muted">Same Dir (Hold)</div>
                          <div className="mt-1 text-2xl font-bold text-ds-sky-ink">
                            {activeCase.sameDeltaPs.toFixed(1)} ps
                          </div>
                          <div className="mt-0.5 text-xs text-ds-muted">
                            {mode === 'glitch'
                              ? 'Speedup on fast paths'
                              : `Delta: ${delayImpact >= 0 ? '+' : ''}${delayImpact.toFixed(1)} ps`}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {(() => {
                    const wf = activeCase.waveforms[mode];
                    const quietWf = activeCase.waveforms.quiet;
                    const w = 680;
                    const h = 258;
                    const pl = 52;
                    const pr = 30;
                    const pt = 20;
                    const pb = 32;
                    const maxT = 1.6;
                    const toX = (t: number) => pl + (Math.min(maxT, t) / maxT) * (w - pl - pr);
                    const toY = (v: number) => pt + (1 - Math.max(-0.1, Math.min(2.0, v)) / 2.1) * (h - pt - pb);
                    const toPath = (ts: number[], vs: number[]) =>
                      ts.map((t, i) => `${i === 0 ? 'M' : 'L'} ${toX(t).toFixed(1)} ${toY(vs[i]).toFixed(1)}`).join(' ');

                    return (
                      <div>
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ds-muted">
                          <span>Far-end transient waveforms (real ngspice simulation)</span>
                          <div className="flex flex-wrap items-center gap-3 font-ds-mono">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-0.5 w-4 bg-[#C2410C]" /> Aggressor
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-0.5 w-4 bg-ds-sky-ink" /> Victim
                            </span>
                            {mode !== 'glitch' && (
                              <span className="inline-flex items-center gap-1.5">
                                <span className="h-0.5 w-4 border-t-2 border-dashed border-[#64748B]" /> Quiet Baseline
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-3">
                          <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[500px]">
                            {[0, 0.9, 1.8].map((v) => (
                              <g key={v}>
                                <line x1={pl} y1={toY(v)} x2={w - pr} y2={toY(v)} stroke={SURFACES.grid2d} strokeWidth="1.2" />
                                <text
                                  x={pl - 8}
                                  y={toY(v) + 4}
                                  textAnchor="end"
                                  fill={INK.muted}
                                  fontSize="11.5"
                                  fontFamily="JetBrains Mono, monospace"
                                >
                                  {v.toFixed(1)}V
                                </text>
                              </g>
                            ))}

                            {mode === 'glitch' && (
                              <g>
                                <line
                                  x1={pl}
                                  y1={toY(GLITCH_LIMIT_MV / 1000)}
                                  x2={w - pr}
                                  y2={toY(GLITCH_LIMIT_MV / 1000)}
                                  stroke="#991B1B"
                                  strokeWidth="1.5"
                                  strokeDasharray="5 3"
                                />
                                <text
                                  x={w - pr - 4}
                                  y={toY(GLITCH_LIMIT_MV / 1000) - 6}
                                  textAnchor="end"
                                  fill="#991B1B"
                                  fontSize="11.5"
                                  fontWeight="700"
                                  fontFamily="JetBrains Mono, monospace"
                                >
                                  Receiver noise limit (630 mV)
                                </text>
                              </g>
                            )}

                            {[0, 0.4, 0.8, 1.2, 1.6].map((t) => (
                              <text
                                key={t}
                                x={toX(t)}
                                y={h - 6}
                                textAnchor="middle"
                                fill={INK.muted}
                                fontSize="11.5"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {t.toFixed(1)} ns
                              </text>
                            ))}

                            <path d={toPath(wf.tNs, wf.vAgg)} fill="none" stroke="#C2410C" strokeWidth="2.1" opacity="0.88" />
                            {mode !== 'glitch' && (
                              <path
                                d={toPath(quietWf.tNs, quietWf.vVic)}
                                fill="none"
                                stroke="#64748B"
                                strokeWidth="1.7"
                                strokeDasharray="4 3"
                              />
                            )}
                            <path d={toPath(wf.tNs, wf.vVic)} fill="none" stroke={INK.skyLabel} strokeWidth="2.8" />
                          </svg>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </LabFrame>

          <DeepDive
            title="Capacitive voltage divider and the 0x to 2x Miller factor"
            summary="Why coupling share sets the glitch ceiling and why opposite switching can double effective coupling capacitance."
          >
            <p>
              For a quiet victim wire held weakly to ground, an instant aggressor swing{' '}
              <span className="font-ds-mono font-bold text-ds-ink">VDD</span> splits across the coupling capacitor{' '}
              <span className="font-ds-mono font-bold text-ds-ink">C_c</span> and ground capacitance{' '}
              <span className="font-ds-mono font-bold text-ds-ink">C_g</span>, giving an upper-bound peak glitch of{' '}
              <span className="font-ds-mono font-bold text-ds-ink">V_glitch &lt;= VDD * C_c / (C_c + C_g)</span>. A
              stronger victim driver bleeds that injected charge to ground faster during the aggressor&apos;s edge,
              pulling the real pulse height well below the floating divider ceiling.
            </p>
            <p>
              When both wires switch inside the same timing window, the voltage across{' '}
              <span className="font-ds-mono font-bold text-ds-ink">C_c</span> changes by{' '}
              <span className="font-ds-mono font-bold text-ds-ink">0</span> (same direction),{' '}
              <span className="font-ds-mono font-bold text-ds-ink">VDD</span> (quiet neighbor), or{' '}
              <span className="font-ds-mono font-bold text-ds-ink">2 * VDD</span> (opposite direction), making{' '}
              <span className="font-ds-mono font-bold text-ds-ink">C_c</span> act as{' '}
              <span className="font-ds-mono font-bold text-ds-ink">0x</span>,{' '}
              <span className="font-ds-mono font-bold text-ds-ink">1x</span>, or{' '}
              <span className="font-ds-mono font-bold text-ds-ink">2x</span> its nominal capacitance (known as the{' '}
              <strong className="text-ds-ink">Miller effect</strong> in interconnect timing).
            </p>
          </DeepDive>
        </section>
      )}

      {/* Section 2: Real SKY130 Coupling-Dominated Nets */}
      {page.slug === 'coupling' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              How much capacitance on a real routed chip actually goes to neighbors rather than ground? Inspect
              the top coupling-heavy nets parsed directly from OpenRCX{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">6_final.spef</code> across all three SKY130 specimens.
            </p>
          </div>

          <LabFrame
            title="OpenRCX Ground vs. Coupling Capacitance Breakdown"
            subtitle="Click any net row to inspect its strongest real neighbor aggressor nets from SPEF."
            provenance="Flow Output"
            provenanceDetail={`Parsed directly from OpenRCX 6_final.spef *CAP coupling entries on ${activeSpecimen.name}.`}
            headerRight={
              <SpecimenPillSwitcher
                specimens={manifest.specimens}
                activeId={activeSpecimen.id}
                onChange={onChangeSpecimen}
              />
            }
          >
            {!parasitics ? (
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">Loading SPEF data...</div>
            ) : (
              <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[1.2fr_0.8fr] lg:divide-x-[1.5px] lg:divide-y-0">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                        <th className="px-4 py-3">Net Name</th>
                        <th className="px-3 py-3 text-right">Total Cap</th>
                        <th className="px-3 py-3 text-right">Coupling</th>
                        <th className="px-4 py-3">Ground vs. Neighbor Share</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ds-line">
                      {parasitics.featuredNets.slice(0, 9).map((net, idx) => {
                        const denom = Math.max(0.01, net.groundCapFf + net.couplingCapFf);
                        const cplPct = Math.round((net.couplingCapFf / denom) * 100);
                        const active = idx === selectedNetIdx;
                        return (
                          <tr
                            key={net.netName}
                            onClick={() => setSelectedNetIdx(idx)}
                            className={`cursor-pointer transition-colors ${
                              active ? 'bg-ds-mint-tint' : 'hover:bg-ds-draft'
                            }`}
                          >
                            <td className="px-4 py-3 font-ds-mono font-bold text-ds-ink">
                              {net.netName}
                            </td>
                            <td className="px-3 py-3 text-right font-ds-mono tabular-nums text-ds-muted">
                              {net.totalCapFf.toFixed(2)} fF
                            </td>
                            <td className="px-3 py-3 text-right font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                              {cplPct}%
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex h-3 w-36 overflow-hidden rounded-full border border-ds-ink-line bg-ds-draft">
                                <div className="bg-ds-sky" style={{ width: `${100 - cplPct}%` }} />
                                <div className="bg-ds-amber" style={{ width: `${cplPct}%` }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="bg-ds-draft p-5">
                  <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                    Top Coupled Neighbor Nets for
                  </div>
                  <div className="mt-1 break-all font-ds-mono text-sm font-bold text-ds-mint-deep">
                    {featuredNet?.netName}
                  </div>
                  <p className="mt-1.5 text-xs text-ds-muted">
                    Every entry below is an actual physical neighbor wire that ran beside this net in SKY130 routing.
                  </p>

                  <div className="mt-4 space-y-2">
                    {featuredNet?.couplings.slice(0, 7).map((c, i) => (
                      <div
                        key={`${c.neighborNet}-${i}`}
                        className="flex items-center justify-between rounded-[10px] border-[1.5px] border-ds-line bg-ds-sheet px-3.5 py-2.5 text-xs"
                      >
                        <span className="truncate pr-2 font-ds-mono font-semibold text-ds-ink">{c.neighborNet}</span>
                        <span className="shrink-0 font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                          {c.capFf.toFixed(3)} fF
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </LabFrame>

          <IndustryStandards
            intro="Signal integrity (SI) analysis runs coupled directly with static timing using two standard inputs."
            standards={[
              {
                name: 'Coupled SPEF',
                format: '.spef (IEEE 1481)',
                role: 'Neighbor-to-neighbor coupling caps',
                contains: (
                  <p>
                    Retains explicit net-to-net coupling capacitors (<span className="font-ds-mono text-ds-ink">C_c</span>)
                    between parallel and crossing wires instead of lumping them to ground, preserving which specific
                    aggressor nets couple to each victim.
                  </p>
                ),
                writtenBy: 'Parasitic RC extraction (coupled mode)',
                readBy: 'Signal integrity & crosstalk-aware static timing engines',
              },
              {
                name: 'Liberty (CCS-Noise / ECSM-Noise)',
                format: '.lib',
                role: 'Driver impedance & receiver immunity models',
                contains: (
                  <p>
                    Models how strongly each driver holds a quiet line steady against injected charge and how tall
                    and wide a glitch pulse a receiving gate can absorb without propagating a false logic edge.
                  </p>
                ),
                writtenBy: 'Standard-cell library characterization team',
                readBy: 'Signal integrity signoff tools',
              },
            ]}
            notStandardized="Crosstalk glitch violation reports, switching-window convergence logs, and aggressor-victim culprit listings vary across commercial SI engines."
          />

          <DependsOnThis
            intro="Crosstalk findings feed straight back into timing signoff and late physical fixes."
            items={[
              {
                consumer: 'Timing signoff (STA)',
                reads: 'Per-net positive (setup pushout) and negative (hold speedup) delta-delays computed from overlapping aggressor switching windows.',
                rerun: 'STA and SI iterate until switching windows and crosstalk delta-delays converge.',
              },
              {
                consumer: 'Late fixes (ECO) & routing',
                reads: 'Culprit net pairs where shielding, extra wire spacing, driver upsizing, or buffer insertion is needed.',
                rerun: 'Any wire spreading or shielding edit requires re-extracting SPEF and rerunning SI + STA.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Signal integrity and crosstalk terms you will hear during final signoff."
            terms={[
              { term: 'SI (Signal Integrity)', meaning: 'Signoff domain checking crosstalk glitches and coupling-induced timing shifts.' },
              { term: 'Aggressor & victim', meaning: 'The switching wire injecting charge (aggressor) and the neighboring wire receiving it (victim).' },
              { term: 'Glitch / bump', meaning: 'An unintended voltage pulse coupled onto a quiet logic wire; dangerous if it crosses the receiver threshold.' },
              { term: 'Crosstalk delta-delay', said: '"SI delay", "delay pushout"', meaning: 'Extra slowdown (opposite switching) or speedup (same-direction switching) added to normal wire delay.' },
              { term: 'Switching window', meaning: 'The earliest-to-latest time interval in a clock cycle when a net can transition; two nets only fight if their windows overlap.' },
              { term: 'Shielding', meaning: 'Routing grounded (VSS/VDD) wires alongside sensitive clock or high-speed nets to intercept coupling fields.' },
              { term: 'Wire spreading / NDR', meaning: 'Widening spacing between adjacent nets during routing or ECO to drop coupling capacitance.' },
              { term: 'Noise immunity curve', meaning: 'Receiver gate tolerance boundary trading glitch height (mV) against pulse width (ps).' },
            ]}
          />
        </section>
      )}

      {pageQuestions.length > 0 && (
        <CheckYourself
          key={checkId}
          chapterId={checkId}
          questions={pageQuestions}
          onChapterCompleted={onChapterCompleted}
        />
      )}
    </TopicShell>
  );
}
