import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ManifestData, TimingData } from '../types/chip';
import { loadTiming } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { ACCENTS, INK, SURFACES } from '../design-system';

interface ReliabilityChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const RELIABILITY_QUESTIONS: CheckQuestion[] = [
  {
    id: 'rel-q1',
    prompt:
      "In Black's Equation for electromigration lifetime (MTTF = A * J^(-n) * exp(Ea / (k_B * T))), you double the width of a power wire carrying the same DC current (halving its current density J, with exponent n = 2). How does its electromigration lifetime change?",
    options: [
      { id: 'a', label: 'It stays the same because total current I did not change.' },
      { id: 'b', label: 'It doubles (2x).' },
      {
        id: 'c',
        label: 'It quadruples (4x), and improves even further because a wider wire also has lower Joule self-heating.',
      },
    ],
    correctId: 'c',
    explanation:
      'Because MTTF scales inversely with J^n (n is usually quoted between 1 and 2 for aluminum and copper interconnect, and is 2 here), cutting current density J in half gives a 4x lifetime multiplier at constant temperature - and lower resistance also trims self-heating temperature T inside the exponential term.',
  },
  {
    id: 'rel-q2',
    prompt:
      'Why do production chips need a positive "aging guardband" in Day-1 Setup timing signoff, even if fresh silicon passes timing on the lab bench?',
    options: [
      {
        id: 'a',
        label: 'Over years of heat and voltage stress, BTI and HCI gradually increase transistor threshold voltage (V_th), making gates slower over a 10-year product lifetime.',
      },
      { id: 'b', label: 'Transistors speed up as they age, creating setup failures.' },
      { id: 'c', label: 'Wire capacitance doubles every year due to silicon oxidation.' },
    ],
    correctId: 'a',
    explanation:
      'Bias Temperature Instability (BTI) and Hot Carrier Injection (HCI) trap charge in the gate dielectric over years of operation, raising V_th and reducing transistor drive current. A path with barely 0 ps setup slack on Day 1 will fail in the field after a few years unless an aging margin is budgeted upfront.',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'rel-q1': 'electromigration',
  'rel-q2': 'aging',
};

const SKY130_LAYERS = [
  { id: 'met1', label: 'met1 (Local signal)', minWidthUm: 0.14, thickUm: 0.36, rSheetOhmSq: 0.125, color: '#38BDF8' },
  { id: 'met3', label: 'met3 (Intermediate)', minWidthUm: 0.30, thickUm: 0.845, rSheetOhmSq: 0.047, color: '#34D399' },
  { id: 'met5', label: 'met5 (Top power)', minWidthUm: 1.60, thickUm: 1.26, rSheetOhmSq: 0.029, color: '#FACC15' },
];

export function ReliabilityChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  pageSlug,
  completedChapters,
  onChapterCompleted,
}: ReliabilityChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [timing, setTiming] = useState<TimingData | null>(null);

  const [layerIdx, setLayerIdx] = useState(0);
  const [widthMult, setWidthMult] = useState(1.5);
  const [currentMa, setCurrentMa] = useState(0.55);
  const [ambientTempC, setAmbientTempC] = useState(85);

  const [agingTempC, setAgingTempC] = useState(95);
  const [agingVdd, setAgingVdd] = useState(1.85);
  const [dutyCyclePct, setDutyCyclePct] = useState(70);

  useEffect(() => {
    let cancelled = false;
    loadTiming(activeSpecimen.id).then((t) => {
      if (!cancelled) setTiming(t);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const emResult = useMemo(() => {
    const layer = SKY130_LAYERS[layerIdx];
    const widthUm = layer.minWidthUm * widthMult;
    const areaUm2 = widthUm * layer.thickUm;
    const areaCm2 = areaUm2 * 1e-8;
    const currentA = currentMa * 1e-3;
    const jMaPerCm2 = (currentA / areaCm2) / 1e6;

    const rSegOhm = layer.rSheetOhmSq * (100 / widthUm);
    const jouleDeltaC = Math.min(45, currentA * currentA * rSegOhm * 6500);
    const metalTempC = ambientTempC + jouleDeltaC;
    const metalTempK = metalTempC + 273.15;

    const kB = 8.617333e-5;
    const Ea = 0.72;
    const refK = 105 + 273.15;
    const refJ = 0.6;
    const mttfYears =
      10.0 *
      Math.pow(refJ / Math.max(0.01, jMaPerCm2), 2.0) *
      Math.exp((Ea / kB) * (1 / metalTempK - 1 / refK));

    const cappedYears = Math.min(500, mttfYears);
    const pass = mttfYears >= 10.0;
    return {
      layer,
      widthUm,
      areaUm2,
      jMaPerCm2,
      jouleDeltaC,
      metalTempC,
      mttfYears,
      cappedYears,
      pass,
    };
  }, [ambientTempC, currentMa, layerIdx, widthMult]);

  const agingCurve = useMemo(() => {
    const basePath = timing?.setupPaths[0] ?? null;
    const freshArrival = basePath ? basePath.dataArrivalNs : 1.8;
    const required = basePath ? basePath.dataRequiredNs : 5.0;
    const freshSlack = required - freshArrival;

    const kB = 8.617333e-5;
    const tempAccel = Math.exp((0.12 / kB) * (1 / (85 + 273.15) - 1 / (agingTempC + 273.15)));
    const voltAccel = Math.pow(agingVdd / 1.8, 3.2);
    const dutyAccel = 0.45 + 0.55 * (dutyCyclePct / 100);
    const tenYearSlowdownPct = Math.min(28, 7.5 * tempAccel * voltAccel * dutyAccel);

    const years = [0, 0.5, 1, 2, 3, 5, 7, 10];
    const points = years.map((yr) => {
      const frac = yr === 0 ? 0 : Math.pow(yr / 10, 0.22);
      const slowdownPct = tenYearSlowdownPct * frac;
      const arrivalNs = freshArrival * (1 + slowdownPct / 100);
      const slackNs = required - arrivalNs;
      return { yr, slowdownPct, arrivalNs, slackNs };
    });

    return {
      basePath,
      freshArrival,
      required,
      freshSlack,
      tenYearSlowdownPct,
      agedArrival: points[points.length - 1].arrivalNs,
      agedSlack: points[points.length - 1].slackNs,
      points,
    };
  }, [agingTempC, agingVdd, dutyCyclePct, timing]);

  const { topic, page, isFirst } = findTopicPage('reliability', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = RELIABILITY_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Passing timing and DRC on Day 1 is not enough if a chip wears out after 18 months in a phone,
            server, or car. Reliability signoff verifies two long-term wear-out mechanisms: microscopic{' '}
            <strong className="text-ds-ink">electromigration (EM)</strong> that physically pushes metal atoms
            until wires snap open, and <strong className="text-ds-ink">transistor aging</strong>, chiefly bias
            temperature instability (BTI) and hot carrier injection (HCI), which gradually slows logic gates down
            over a 5 to 10-year product lifetime.
          </p>
        ) : undefined
      }
    >

      {isFirst && (
        <DomainDossier
          question="Will high current densities physically wear open our metal wires or vias (EM), or will years of heat and voltage slow down our transistors (BTI/HCI) past timing margins?"
          flowPosition="Runs during late Signoff right after Power/IR-drop analysis (which supplies wire and via currents) and loops aging guardbands back into Static Timing Analysis."
          inputsOutputs={{
            inputs: [
              'Power-Grid & Signal Wire Currents (from IR-drop / STA)',
              'Foundry EM Current-Density Rules (.ict / .tech)',
              'Aged Liberty Corner Libraries & Mission-Profile Temp/Voltage',
            ],
            outputs: [
              'EM Current-Density Violation List (I_avg, I_rms, I_peak)',
              'Self-Heating Temperature Rise Map (delta-T)',
              '10-Year Aged Timing Slack Signoff Report',
            ],
          }}
          tools={{
            category: 'Electromigration (EM) & Aging Reliability Analyzer',
            openSource: 'No full open-source EM/aging signoff engine (modeled analytically here on SKY130 geometry)',
            commercialExamples: 'RedHawk-SC (Ansys, now part of Synopsys), Voltus and RelXpert (Cadence)',
          }}
          realResults="Lists of metal segments and vias exceeding foundry DC/RMS/Peak current limits (which engineers fix by widening straps or adding multi-cut vias), plus aged setup slack tables."
        />
      )}

      {/* Section 1: Electromigration Black's Equation Lab */}
      {page.slug === 'electromigration' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Current in a wire is a flow of electrons, and every electron that collides with a metal atom gives
              it a small push. When current density (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">J = I / Area</code>)
              gets too high, those pushes gradually move metal atoms downstream, carving out an open{' '}
              <strong className="text-ds-ink">void</strong> at one end and piling up a shorting{' '}
              <strong className="text-ds-ink">hillock</strong> at the other. Worse, temperature accelerates atom
              diffusion exponentially.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              Black&apos;s equation estimates how long a wire lasts:{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">MTTF = A * J^(-n) * exp(Ea / (k * T))</code>.
              MTTF is the mean time to failure, J the current density, n an exponent between 1 and 2, Ea the
              activation energy of the metal, k Boltzmann&apos;s constant, T the temperature in kelvin, and A a
              constant of the process. The lab applies it to real SKY130 metal thicknesses.
            </p>
          </div>

          <LabFrame
            title="Electromigration Lifetime Explorer (Black's Equation on SKY130 Metal)"
            subtitle="Adjust SKY130 metal layer, wire width, DC current, and die temperature to keep Mean Time To Failure above 10 years."
            provenance="Educational Model"
            provenanceDetail="Uses real SKY130 metal layer thicknesses and minimum widths with standard Al-Cu Black's Equation parameters (n = 2.0, Ea = 0.72 eV) to illustrate EM lifetime scaling."
          >
            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[370px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="space-y-5 bg-ds-draft p-5">
                <div>
                  <div className="mb-2 font-ds-mono text-xs font-bold uppercase text-ds-muted">SKY130 Metal Layer</div>
                  <div className="space-y-2">
                    {SKY130_LAYERS.map((layer, idx) => (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setLayerIdx(idx)}
                        className={`flex w-full items-center justify-between rounded-[10px] border-[1.5px] px-3.5 py-2.5 text-left text-xs transition-colors ${
                          layerIdx === idx
                            ? 'border-ds-ink-line bg-ds-mint font-bold text-ds-ink shadow-ds-chip'
                            : 'border-ds-line bg-ds-sheet text-ds-ink hover:border-ds-ink-line'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line" style={{ backgroundColor: layer.color }} />
                          <span>{layer.label}</span>
                        </span>
                        <span className="font-ds-mono text-xs text-ds-muted">
                          t={layer.thickUm} um
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3.5 text-xs">
                  <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                    <div className="flex justify-between gap-2 font-ds-mono">
                      <label htmlFor="em-width" className="font-bold text-ds-ink">
                        Wire Width Multiplier
                      </label>
                      <span className="font-bold tabular-nums text-ds-mint-deep">
                        {widthMult.toFixed(1)}x ({emResult.widthUm.toFixed(2)} um)
                      </span>
                    </div>
                    <input
                      id="em-width"
                      type="range"
                      min={1.0}
                      max={5.0}
                      step={0.25}
                      value={widthMult}
                      onChange={(e) => setWidthMult(parseFloat(e.target.value))}
                      className="ds-slider mt-2.5 w-full"
                    />
                  </div>

                  <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                    <div className="flex justify-between gap-2 font-ds-mono">
                      <label htmlFor="em-curr" className="font-bold text-ds-ink">
                        Average DC Current (I)
                      </label>
                      <span className="font-bold tabular-nums text-ds-ink">
                        {currentMa.toFixed(2)} mA
                      </span>
                    </div>
                    <input
                      id="em-curr"
                      type="range"
                      min={0.05}
                      max={2.0}
                      step={0.05}
                      value={currentMa}
                      onChange={(e) => setCurrentMa(parseFloat(e.target.value))}
                      className="ds-slider mt-2.5 w-full"
                    />
                  </div>

                  <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                    <div className="flex justify-between gap-2 font-ds-mono">
                      <label htmlFor="em-temp" className="font-bold text-ds-ink">
                        Ambient Temp
                      </label>
                      <span className="font-bold tabular-nums text-ds-amber-deep">
                        {ambientTempC} °C (+{emResult.jouleDeltaC.toFixed(1)} °C)
                      </span>
                    </div>
                    <input
                      id="em-temp"
                      type="range"
                      min={25}
                      max={125}
                      step={5}
                      value={ambientTempC}
                      onChange={(e) => setAmbientTempC(parseInt(e.target.value, 10))}
                      className="ds-slider ds-slider-amber mt-2.5 w-full"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLayerIdx(0);
                    setWidthMult(1.5);
                    setCurrentMa(0.55);
                    setAmbientTempC(85);
                  }}
                  className="ds-btn ds-btn-compact w-full"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset EM Defaults
                </button>
              </div>

              <div className="flex flex-col justify-between gap-5 p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div
                    className={`ds-meter ${
                      emResult.pass
                        ? 'ds-meter-highlight'
                        : 'border-ds-ink-line bg-ds-rose'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-ds-muted">
                      <span className="font-semibold">Predicted MTTF</span>
                      <span className="inline-flex items-center gap-1 font-bold text-ds-ink">
                        {emResult.pass ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-ds-mint-deep" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-[#991B1B]" />
                        )}
                        {emResult.pass ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div
                      className={`mt-1 text-2xl font-bold ${
                        emResult.pass ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {emResult.mttfYears >= 500
                        ? '> 500 yr'
                        : emResult.mttfYears < 0.1
                          ? `${(emResult.mttfYears * 12).toFixed(1)} mo`
                          : `${emResult.mttfYears.toFixed(1)} yr`}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">Target: &gt;= 10.0 years</div>
                  </div>

                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Current Density (J)</div>
                    <div className="mt-1 text-2xl font-bold text-ds-ink">
                      {emResult.jMaPerCm2.toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">MA / cm^2</div>
                  </div>

                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Wire Cross-Section</div>
                    <div className="mt-1 text-2xl font-bold text-ds-sky-ink">
                      {emResult.areaUm2.toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">
                      um^2 @ {emResult.metalTempC.toFixed(0)} °C
                    </div>
                  </div>
                </div>

                <div className="rounded-[14px] border-[1.5px] border-ds-ink-line bg-ds-scope-bg p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-ds-mono text-xs text-[#B8C4D8]">
                    <span>Metal Strip Longitudinal View ({emResult.layer.id})</span>
                    <span className={emResult.pass ? 'text-ds-mint' : 'font-bold text-[#FCA5A5]'}>
                      {emResult.pass
                        ? 'Atomic flux within safe foundry limit'
                        : 'HIGH ELECTRON WIND: Void nucleation risk at cathode'}
                    </span>
                  </div>
                  <svg viewBox="0 0 600 144" className="block w-full">
                    <rect x={44} y={88} width={28} height={32} fill="#CBD5E1" rx={3} />
                    <rect x={528} y={88} width={28} height={32} fill="#CBD5E1" rx={3} />
                    <text x={58} y={136} textAnchor="middle" fill="#B8C4D8" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                      Cathode Via
                    </text>
                    <text x={542} y={136} textAnchor="middle" fill="#B8C4D8" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                      Anode Via
                    </text>

                    {(() => {
                      const wireH = Math.min(46, Math.max(20, 18 + widthMult * 6));
                      const wireY = 88 - wireH;
                      const stress = emResult.pass ? 0 : Math.min(1, Math.max(0.28, (emResult.jMaPerCm2 - 0.8) / 1.4));
                      const voidW = Math.round(stress * 26);
                      const hillH = Math.round(stress * 16);
                      return (
                        <g>
                          <rect
                            x={36}
                            y={wireY}
                            width={528}
                            height={wireH}
                            rx={4}
                            fill={emResult.layer.color}
                            fillOpacity={0.88}
                          />
                          {[130, 220, 310, 400, 480].map((ax) => (
                            <g key={ax} opacity={0.82}>
                              <line
                                x1={ax - 24}
                                y1={wireY + wireH * 0.5}
                                x2={ax + 12}
                                y2={wireY + wireH * 0.5}
                                stroke="#0B0F17"
                                strokeWidth="2.2"
                              />
                              <polygon
                                points={`${ax + 12},${wireY + wireH * 0.5 - 4.5} ${ax + 21},${wireY + wireH * 0.5} ${ax + 12},${wireY + wireH * 0.5 + 4.5}`}
                                fill="#0B0F17"
                              />
                            </g>
                          ))}
                          {voidW > 2 && (
                            <g>
                              <ellipse
                                cx={62}
                                cy={wireY + wireH * 0.72}
                                rx={voidW * 0.65}
                                ry={Math.min(wireH * 0.45, voidW * 0.45)}
                                fill="#0B0F17"
                                stroke="#F87171"
                                strokeWidth="1.8"
                              />
                              <text
                                x={72}
                                y={wireY - 10}
                                textAnchor="middle"
                                fill="#FCA5A5"
                                fontSize="11.5"
                                fontWeight="700"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                Void (open risk)
                              </text>
                            </g>
                          )}
                          {hillH > 2 && (
                            <g>
                              <ellipse
                                cx={534}
                                cy={wireY}
                                rx={18}
                                ry={hillH * 0.65}
                                fill="#FAD885"
                              />
                              <text
                                x={522}
                                y={wireY - hillH * 0.65 - 8}
                                textAnchor="middle"
                                fill="#FAD885"
                                fontSize="11.5"
                                fontWeight="700"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                Hillock (short)
                              </text>
                            </g>
                          )}
                        </g>
                      );
                    })()}
                  </svg>
                </div>
              </div>
            </div>
          </LabFrame>
        </section>
      )}

      {/* Section 2: 10-Year Transistor Aging */}
      {page.slug === 'aging' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Every transistor degrades fastest during its first months of hot, high-voltage operation and then
              follows a sublinear power-law slowdown over 10 years. The lab takes the critical path, the slowest
              flip-flop to flip-flop path, of <strong className="text-ds-ink">{activeSpecimen.name}</strong> and
              shows how aging shifts it from Day 1 to Year 10. The extra slack demanded on Day 1 so that the path
              still passes at the end of the product&apos;s life is called the aging guardband. The curve models BTI
              only.
            </p>
            {agingCurve.freshSlack < 0 && (
              <p className="mt-3 text-[16px] text-ds-ink-body">
                This specimen was built with a clock period it does not quite meet, so its critical path is
                already {(-agingCurve.freshSlack * 1000).toFixed(0)} ps late on Day 1.
                Here aging has no margin to consume and only deepens the violation. Switch to the Micro-Circuit
                to see a path that starts with margin.
              </p>
            )}
          </div>

          <LabFrame
            title={`10-Year Aging Trajectory on ${activeSpecimen.name}'s Critical Setup Path`}
            subtitle="Day-1 arrival & clock target are real OpenSTA outputs; 10-year slowdown applies standard BTI power-law temperature & voltage acceleration."
            provenance="Educational Model"
            provenanceDetail={`Anchored to ${activeSpecimen.name}'s real OpenSTA critical setup path (Day-1 arrival ${agingCurve.freshArrival.toFixed(3)} ns vs required ${agingCurve.required.toFixed(3)} ns), projected forward with a t^0.22 BTI degradation model.`}
            headerRight={
              <SpecimenPillSwitcher
                specimens={manifest.specimens}
                activeId={activeSpecimen.id}
                onChange={onChangeSpecimen}
              />
            }
          >
            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[360px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="space-y-4 bg-ds-draft p-5 text-xs">
                <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                  <div className="flex justify-between gap-2 font-ds-mono">
                    <label htmlFor="age-temp" className="font-bold text-ds-ink">
                      Operating Junction Temp
                    </label>
                    <span className="font-bold tabular-nums text-ds-amber-deep">
                      {agingTempC} °C
                    </span>
                  </div>
                  <input
                    id="age-temp"
                    type="range"
                    min={25}
                    max={125}
                    step={5}
                    value={agingTempC}
                    onChange={(e) => setAgingTempC(parseInt(e.target.value, 10))}
                    className="ds-slider ds-slider-amber mt-2.5 w-full"
                  />
                </div>

                <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                  <div className="flex justify-between gap-2 font-ds-mono">
                    <label htmlFor="age-vdd" className="font-bold text-ds-ink">
                      Operating Supply Voltage
                    </label>
                    <span className="font-bold tabular-nums text-ds-mint-deep">
                      {agingVdd.toFixed(2)} V
                    </span>
                  </div>
                  <input
                    id="age-vdd"
                    type="range"
                    min={1.6}
                    max={2.05}
                    step={0.05}
                    value={agingVdd}
                    onChange={(e) => setAgingVdd(parseFloat(e.target.value))}
                    className="ds-slider mt-2.5 w-full"
                  />
                </div>

                <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                  <div className="flex justify-between gap-2 font-ds-mono">
                    <label htmlFor="age-duty" className="font-bold text-ds-ink">
                      DC Stress Duty Cycle
                    </label>
                    <span className="font-bold tabular-nums text-ds-ink">
                      {dutyCyclePct}%
                    </span>
                  </div>
                  <input
                    id="age-duty"
                    type="range"
                    min={20}
                    max={100}
                    step={5}
                    value={dutyCyclePct}
                    onChange={(e) => setDutyCyclePct(parseInt(e.target.value, 10))}
                    className="ds-slider mt-2.5 w-full"
                  />
                </div>

                <dl className="divide-y divide-ds-line rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-4 text-xs">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ds-muted">Day-1 Setup Slack</dt>
                    <dd
                      className={`font-ds-mono font-bold tabular-nums ${
                        agingCurve.freshSlack >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {agingCurve.freshSlack >= 0 ? '+' : ''}
                      {agingCurve.freshSlack.toFixed(3)} ns
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ds-muted">10-Year Slowdown</dt>
                    <dd className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                      +{agingCurve.tenYearSlowdownPct.toFixed(1)}% (+
                      {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns)
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ds-muted">Year-10 Aged Slack</dt>
                    <dd
                      className={`font-ds-mono font-bold tabular-nums ${
                        agingCurve.agedSlack >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {agingCurve.agedSlack >= 0 ? '+' : ''}
                      {agingCurve.agedSlack.toFixed(3)} ns
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="p-6">
                {(() => {
                  const w = 640;
                  const h = 248;
                  const pl = 56;
                  const pr = 22;
                  const pt = 22;
                  const pb = 32;
                  const vals = [...agingCurve.points.map((p) => p.arrivalNs), agingCurve.required];
                  const minY = Math.max(0, Math.min(...vals) * 0.85);
                  const maxY = Math.max(...vals) * 1.12;
                  const toX = (yr: number) => pl + (yr / 10) * (w - pl - pr);
                  const toY = (v: number) => pt + (1 - (v - minY) / Math.max(0.1, maxY - minY)) * (h - pt - pb);
                  const pathD = agingCurve.points
                    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.yr).toFixed(1)} ${toY(p.arrivalNs).toFixed(1)}`)
                    .join(' ');

                  return (
                    <div>
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ds-muted">
                        <span>Critical Path Arrival Time vs. Clock Required Time (Years 0 - 10)</span>
                        <span className="font-ds-mono font-bold text-ds-amber-deep">
                          Guardband: {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns
                        </span>
                      </div>
                      <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-3">
                        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[460px]">
                          {[0, 0.5, 1].map((f) => {
                            const v = minY + f * (maxY - minY);
                            return (
                              <g key={f}>
                                <line x1={pl} y1={toY(v)} x2={w - pr} y2={toY(v)} stroke={SURFACES.grid2d} strokeWidth="1.2" />
                                <text
                                  x={pl - 8}
                                  y={toY(v) + 4}
                                  textAnchor="end"
                                  fill={INK.muted}
                                  fontSize="11.5"
                                  fontFamily="JetBrains Mono, monospace"
                                >
                                  {v.toFixed(2)}ns
                                </text>
                              </g>
                            );
                          })}

                          <line
                            x1={pl}
                            y1={toY(agingCurve.required)}
                            x2={w - pr}
                            y2={toY(agingCurve.required)}
                            stroke="#991B1B"
                            strokeWidth="1.6"
                            strokeDasharray="5 3"
                          />
                          <text
                            x={w - pr - 4}
                            y={toY(agingCurve.required) - 6}
                            textAnchor="end"
                            fill="#991B1B"
                            fontSize="11.5"
                            fontWeight="700"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            Data Required ({agingCurve.required.toFixed(2)} ns)
                          </text>

                          {[0, 2, 4, 6, 8, 10].map((yr) => (
                            <text
                              key={yr}
                              x={toX(yr)}
                              y={h - 6}
                              textAnchor="middle"
                              fill={INK.muted}
                              fontSize="11.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              Yr {yr}
                            </text>
                          ))}

                          <path d={pathD} fill="none" stroke={ACCENTS.mintDeep} strokeWidth="2.8" />
                          {agingCurve.points.map((p) => (
                            <circle
                              key={p.yr}
                              cx={toX(p.yr)}
                              cy={toY(p.arrivalNs)}
                              r={4.5}
                              fill={p.slackNs >= 0 ? ACCENTS.mint : ACCENTS.rose}
                              stroke={SURFACES.inkLine}
                              strokeWidth="1.5"
                            />
                          ))}
                        </svg>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </LabFrame>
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
