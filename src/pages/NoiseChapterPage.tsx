import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ManifestData, ParasiticsData, SpiceSweepsData } from '../types/chip';
import { loadParasitics, loadSpiceSweeps } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface NoiseChapterPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const NOISE_QUESTIONS: CheckQuestion[] = [
  {
    id: 'noise-q1',
    prompt:
      'A victim net and a strongly coupled neighbor aggressor wire switch in the EXACT SAME direction (both rising 0 -> 1.8 V) at the same moment. What happens to the victim net\'s propagation delay?',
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
      'Because both wires rise together, the voltage difference across the coupling capacitor stays near zero, so the victim driver no longer has to charge that coupling capacitance. The net speeds up, which helps setup but eats into hold margin!',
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
      { id: 'b', label: 'Slow down the chip\'s main clock frequency by 20%.' },
      { id: 'c', label: 'Shrink the victim wire width so it has higher resistance.' },
    ],
    correctId: 'a',
    explanation:
      'Glitch amplitude depends on the impedance ratio between the coupling capacitance injection and the victim driver holding the line steady. Stronger victim drivers lower hold-down impedance, while wider spacing or grounded shielding directly shrinks coupling capacitance C_c.',
  },
];

const GLITCH_LIMIT_MV = 630; // 35% of 1.8V VDD noise margin budget

export function NoiseChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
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

  return (
    <article className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6">
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Back to Lifecycle Map</span>
        </Link>
      </div>

      <header className="max-w-3xl">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#17191C] sm:text-[42px] sm:leading-[1.14]">
          Noise Verification (Signal Integrity & Crosstalk)
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Because modern chip wires are packed side-by-side at sub-micron pitch, a large fraction of every
          wire's capacitance connects not to ground, but directly to neighboring signal wires. When a fast{' '}
          <strong className="text-[#17191C]">aggressor</strong> wire switches, its electric field injects charge
          into its <strong className="text-[#17191C]">victim</strong> neighbor - creating either a voltage{' '}
          <strong className="text-[#17191C]">glitch</strong> on a quiet line or a{' '}
          <strong className="text-[#17191C]">crosstalk delta-delay</strong> on a switching line.
        </p>
      </header>

      <DomainDossier
        question="Can fast-switching neighbor wires inject a false logic glitch onto a quiet net, or push/pull a switching net's arrival time enough to violate setup or hold?"
        flowPosition="Runs alongside Static Timing Analysis at formal Signoff using coupled SPEF extraction, feeding crosstalk delta-delays directly back into signoff timing closure (STA-SI)."
        inputsOutputs={{
          inputs: [
            'Coupled SPEF (.spef with neighbor C_c entries)',
            'Composite Current Source / Noise Liberty (.lib)',
            'Timing Windows & Constraints (.sdc + STA)',
          ],
          outputs: [
            'Crosstalk Glitch Violation Report (peak mV, width)',
            'Crosstalk Delta-Delay Annotations (+/- ps)',
            'Aggressor-Victim Culprit Lists',
          ],
        }}
        tools={{
          category: 'Signal Integrity (SI) & Crosstalk Analyzer',
          openSource: 'OpenRCX (coupled SPEF) + ngspice (no open-source full-chip SI engine yet)',
          commercialExamples: 'PrimeTime SI (Synopsys), CeltIC / Tempus SI (Cadence)',
        }}
        realResults="Per-net worst glitch peaks compared against receiver noise-immunity curves (voltage height vs pulse width), plus worst-case opposite-switching setup pushout and same-direction hold speedup delays."
      />

      {/* Section 1: Real ngspice Aggressor-Victim Crosstalk Lab */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Two Ways Crosstalk Breaks a Chip: Glitches & Delta-Delay
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Use the real <span className="font-mono text-[14px]">ngspice-36</span> transient simulator below
            (modeling a 450 um parallel SKY130 <span className="font-mono text-[14px]">met2</span> bus at 1.8 V).
            First trigger a <strong className="text-[#17191C]">Static Victim Glitch</strong> with a weak 1x driver
            at 75% coupling - watch the spike cross the 630 mV receiver noise budget, then repair it by upsizing
            the victim driver or widening spacing. Next switch to <strong className="text-[#17191C]">Opposite</strong>{' '}
            and <strong className="text-[#17191C]">Same-Direction</strong> switching to compare the shifted victim
            edge against the dashed quiet baseline.
          </p>
        </div>

        <LabFrame
          title="Aggressor-Victim Crosstalk Oscilloscope"
          subtitle="Real ngspice coupled 6-segment distributed RC interconnect waveforms across coupling ratios and driver strengths."
          provenance="Physics Simulation"
          provenanceDetail={`Simulated offline via ${spice?.simulator ?? 'ngspice-36'} on coupled 450 um SKY130 met2 lines (C_total = 110 fF, R_wire = 550 Ohm, VDD = 1.8 V). Receiver glitch margin shown at 35% VDD (630 mV).`}
        >
          {!spice || !activeCase ? (
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">
              Loading ngspice crosstalk sweeps...
            </div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[350px_1fr] lg:divide-x lg:divide-y-0">
              {/* Controls */}
              <div className="space-y-5 bg-[#FAF9F6] p-5">
                <div>
                  <div className="mb-2 text-[13px] font-medium text-[#17191C]">Aggressor Switching Scenario</div>
                  <div className="space-y-1.5">
                    {[
                      { id: 'glitch', title: 'Static Victim Glitch', sub: 'Victim quiet (0V), aggressor rises' },
                      {
                        id: 'opposite',
                        title: 'Opposite Switching (Setup Pushout)',
                        sub: 'Victim rises while aggressor falls (Miller 2x)',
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
                        className={`block w-full rounded-md border px-3 py-2 text-left transition-colors ${
                          mode === opt.id
                            ? 'border-[#1D5BFF] bg-[#EDF2FF]'
                            : 'border-[#DFDCD4] bg-white hover:border-[#9CA3AF]'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            mode === opt.id ? 'text-[#1D5BFF]' : 'text-[#17191C]'
                          }`}
                        >
                          {opt.title}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#525866]">{opt.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Coupling ratio selector */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between text-[13px]">
                    <span className="font-medium text-[#17191C]">Coupling Share (C_c / C_total)</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#1D5BFF]">
                      {Math.round(couplingRatio * 100)}% ({activeCase.cCouplingFf.toFixed(1)} fF)
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {spice.crosstalk.couplingRatios.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCouplingRatio(r)}
                        className={`rounded border py-1.5 font-mono text-[11.5px] tabular-nums ${
                          Math.abs(couplingRatio - r) < 0.01
                            ? 'border-[#1D5BFF] bg-[#1D5BFF] font-medium text-white'
                            : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                        }`}
                      >
                        {Math.round(r * 100)}%
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#525866]">
                    Higher coupling models tighter metal spacing or longer parallel run length.
                  </p>
                </div>

                {/* Victim driver strength */}
                <div>
                  <div className="mb-1.5 text-[13px] font-medium text-[#17191C]">Victim Driver Strength</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {spice.crosstalk.victimDrivers.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setDriverId(d.id)}
                        className={`rounded border px-2 py-1.5 text-[11.5px] font-medium ${
                          driverId === d.id
                            ? 'border-[#1D5BFF] bg-[#EDF2FF] text-[#1D5BFF]'
                            : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                        }`}
                      >
                        {d.id === 'weak' ? 'Weak (1x)' : d.id === 'medium' ? 'Med (2x)' : 'Strong (4x)'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Mini physical cross-section diagram */}
                <div className="rounded-md border border-[#E5E2DC] bg-white p-3">
                  <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#757C8A]">
                    Cross-Section Coupling Model
                  </div>
                  <svg viewBox="0 0 280 76" className="block w-full">
                    <rect x={0} y={64} width={280} height={10} fill="#E5E2DC" />
                    <text x={140} y={72} textAnchor="middle" fill="#525866" fontSize="8" fontFamily="JetBrains Mono">
                      Silicon Substrate / Ground Plane
                    </text>
                    {/* Aggressor & Victim metal bars move closer at high coupling */}
                    {(() => {
                      const gap = Math.round(92 - couplingRatio * 74);
                      const ax = 140 - gap * 0.5 - 48;
                      const vx = 140 + gap * 0.5;
                      return (
                        <>
                          <rect x={ax} y={16} width={48} height={24} rx={3} fill="#FB7185" />
                          <text x={ax + 24} y={31} textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="600">
                            Agg
                          </text>
                          <rect x={vx} y={16} width={48} height={24} rx={3} fill="#1D5BFF" />
                          <text x={vx + 24} y={31} textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="600">
                            Victim
                          </text>
                          {/* Coupling capacitor plates */}
                          <line x1={ax + 48} y1={28} x2={136} y2={28} stroke="#B45309" strokeWidth="1.5" />
                          <line x1={136} y1={20} x2={136} y2={36} stroke="#B45309" strokeWidth="2" />
                          <line x1={144} y1={20} x2={144} y2={36} stroke="#B45309" strokeWidth="2" />
                          <line x1={144} y1={28} x2={vx} y2={28} stroke="#B45309" strokeWidth="1.5" />
                          <text
                            x={140}
                            y={12}
                            textAnchor="middle"
                            fill="#B45309"
                            fontSize="8.5"
                            fontWeight="600"
                            fontFamily="JetBrains Mono"
                          >
                            C_c = {activeCase.cCouplingFf.toFixed(0)} fF
                          </text>
                          {/* Ground caps */}
                          <line x1={vx + 24} y1={40} x2={vx + 24} y2={64} stroke="#64748B" strokeDasharray="3 2" />
                          <text x={vx + 30} y={55} fill="#525866" fontSize="8" fontFamily="JetBrains Mono">
                            C_g {activeCase.cGroundFf.toFixed(0)}fF
                          </text>
                        </>
                      );
                    })()}
                  </svg>
                </div>
              </div>

              {/* Right Oscilloscope & Verdict */}
              <div className="flex flex-col justify-between gap-5 p-6">
                {/* Headline Verdict Strip */}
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
                        className={`rounded-md border p-3.5 ${
                          glitchFail
                            ? 'border-[#FECACA] bg-[#FEF2F2]'
                            : 'border-[#E5E2DC] bg-[#FAF9F6]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs text-[#525866]">
                          <span>Peak Glitch Voltage</span>
                          {mode === 'glitch' && (
                            <span
                              className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                                glitchFail ? 'text-[#DC2626]' : 'text-[#15803D]'
                              }`}
                            >
                              {glitchFail ? (
                                <AlertTriangle className="h-3 w-3" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3" />
                              )}
                              {glitchFail ? 'VIOLATED' : 'SAFE'}
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                            glitchFail ? 'text-[#DC2626]' : 'text-[#17191C]'
                          }`}
                        >
                          {activeCase.glitchPeakMv.toFixed(0)} mV
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">
                          Limit: {GLITCH_LIMIT_MV} mV (35% VDD)
                        </div>
                      </div>

                      <div className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                        <div className="text-xs text-[#525866]">Opposite Switch (Setup)</div>
                        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#B45309]">
                          +{activeCase.oppositeDeltaPs.toFixed(1)} ps
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">
                          Delay pushout vs quiet
                        </div>
                      </div>

                      <div className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                        <div className="text-xs text-[#525866]">Same Direction (Hold)</div>
                        <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1D5BFF]">
                          {activeCase.sameDeltaPs.toFixed(1)} ps
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">
                          {mode === 'glitch'
                            ? 'Speedup risk on fast paths'
                            : `Active delta: ${delayImpact >= 0 ? '+' : ''}${delayImpact.toFixed(1)} ps`}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Transient Waveform Plot */}
                {(() => {
                  const wf = activeCase.waveforms[mode];
                  const quietWf = activeCase.waveforms.quiet;
                  const w = 680;
                  const h = 250;
                  const pl = 48;
                  const pr = 18;
                  const pt = 18;
                  const pb = 30;
                  const maxT = 1.6;
                  const toX = (t: number) => pl + (Math.min(maxT, t) / maxT) * (w - pl - pr);
                  const toY = (v: number) => pt + (1 - Math.max(-0.1, Math.min(2.0, v)) / 2.1) * (h - pt - pb);
                  const toPath = (ts: number[], vs: number[]) =>
                    ts.map((t, i) => `${i === 0 ? 'M' : 'L'} ${toX(t).toFixed(1)} ${toY(vs[i]).toFixed(1)}`).join(' ');

                  return (
                    <div>
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
                        <span>Far-end transient waveforms (real ngspice simulation)</span>
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-0.5 w-4 bg-[#FB7185]" /> Aggressor
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-0.5 w-4 bg-[#1D5BFF]" /> Victim
                          </span>
                          {mode !== 'glitch' && (
                            <span className="inline-flex items-center gap-1.5">
                              <span className="h-0.5 w-4 border-t border-dashed border-[#64748B]" /> Quiet Victim Baseline
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-white p-2">
                        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[500px]">
                          {[0, 0.9, 1.8].map((v) => (
                            <g key={v}>
                              <line x1={pl} y1={toY(v)} x2={w - pr} y2={toY(v)} stroke="#EFECE6" />
                              <text
                                x={pl - 7}
                                y={toY(v) + 3.5}
                                textAnchor="end"
                                fill="#757C8A"
                                fontSize="9.5"
                                fontFamily="JetBrains Mono"
                              >
                                {v.toFixed(1)}V
                              </text>
                            </g>
                          ))}

                          {/* Glitch threshold line in glitch mode */}
                          {mode === 'glitch' && (
                            <g>
                              <line
                                x1={pl}
                                y1={toY(GLITCH_LIMIT_MV / 1000)}
                                x2={w - pr}
                                y2={toY(GLITCH_LIMIT_MV / 1000)}
                                stroke="#DC2626"
                                strokeWidth="1.2"
                                strokeDasharray="5 3"
                              />
                              <text
                                x={w - pr - 4}
                                y={toY(GLITCH_LIMIT_MV / 1000) - 5}
                                textAnchor="end"
                                fill="#DC2626"
                                fontSize="9.5"
                                fontFamily="JetBrains Mono"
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
                              fill="#757C8A"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono"
                            >
                              {t.toFixed(1)} ns
                            </text>
                          ))}

                          <path d={toPath(wf.tNs, wf.vAgg)} fill="none" stroke="#FB7185" strokeWidth="1.8" opacity="0.85" />
                          {mode !== 'glitch' && (
                            <path
                              d={toPath(quietWf.tNs, quietWf.vVic)}
                              fill="none"
                              stroke="#64748B"
                              strokeWidth="1.5"
                              strokeDasharray="4 3"
                            />
                          )}
                          <path d={toPath(wf.tNs, wf.vVic)} fill="none" stroke="#1D5BFF" strokeWidth="2.5" />
                        </svg>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      {/* Section 2: Real SKY130 Coupling-Dominated Nets from OpenRCX */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Real Neighbor Coupling Inside Our SKY130 Designs
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            How much capacitance on a real routed chip actually goes to neighbors rather than ground? Inspect
            the top coupling-heavy nets parsed directly from OpenRCX{' '}
            <span className="font-mono text-[14px]">6_final.spef</span> across all three SKY130 specimens.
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
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">Loading SPEF data...</div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[1.2fr_0.8fr] lg:divide-x lg:divide-y-0">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EAE7DF] bg-[#FAF9F6] font-mono text-[10.5px] uppercase tracking-wider text-[#525866]">
                      <th className="px-4 py-2.5 font-medium">Net Name</th>
                      <th className="px-3 py-2.5 font-medium text-right">Total Cap</th>
                      <th className="px-3 py-2.5 font-medium text-right">Coupling</th>
                      <th className="px-4 py-2.5 font-medium">Ground vs. Neighbor Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {parasitics.featuredNets.slice(0, 9).map((net, idx) => {
                      const denom = Math.max(0.01, net.groundCapFf + net.couplingCapFf);
                      const cplPct = Math.round((net.couplingCapFf / denom) * 100);
                      const active = idx === selectedNetIdx;
                      return (
                        <tr
                          key={net.netName}
                          onClick={() => setSelectedNetIdx(idx)}
                          className={`cursor-pointer transition-colors ${
                            active ? 'bg-[#EDF2FF]' : 'hover:bg-[#FAF9F6]'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-mono font-medium text-[#17191C]">
                            {net.netName}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#525866]">
                            {net.totalCapFf.toFixed(2)} fF
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#B45309]">
                            {cplPct}%
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex h-2.5 w-36 overflow-hidden rounded-full bg-[#E5E2DC]">
                              <div className="bg-[#64748B]" style={{ width: `${100 - cplPct}%` }} />
                              <div className="bg-[#F59E0B]" style={{ width: `${cplPct}%` }} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="bg-[#FAF9F6] p-5">
                <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#757C8A]">
                  Top Coupled Neighbor Nets for
                </div>
                <div className="mt-1 break-all font-mono text-sm font-semibold text-[#1D5BFF]">
                  {featuredNet?.netName}
                </div>
                <p className="mt-1 text-xs text-[#525866]">
                  Every entry below is an actual physical neighbor wire that ran beside this net in SKY130 routing.
                </p>

                <div className="mt-4 space-y-2">
                  {featuredNet?.couplings.slice(0, 7).map((c, i) => (
                    <div
                      key={`${c.neighborNet}-${i}`}
                      className="flex items-center justify-between rounded border border-[#E5E2DC] bg-white px-3 py-2 text-xs"
                    >
                      <span className="truncate pr-2 font-mono text-[#17191C]">{c.neighborNet}</span>
                      <span className="shrink-0 font-mono font-semibold tabular-nums text-[#B45309]">
                        {c.capFf.toFixed(3)} fF
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      <CheckYourself
        chapterId="noise"
        questions={NOISE_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/extraction"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Parasitic Extraction</span>
        </Link>
        <Link
          to="/chapter/power"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Power & IR-Drop Verification</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
