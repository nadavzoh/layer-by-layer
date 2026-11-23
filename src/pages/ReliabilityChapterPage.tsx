import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ManifestData, TimingData } from '../types/chip';
import { loadTiming } from '../data/loader';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { PROSE, SectionHeading } from '../components/course/prose';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { ACCENTS, INK, SCOPE_DARK, SILICON_MATERIALS, SURFACES, TYPOGRAPHY } from '../design-system';

interface ReliabilityChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';

const RELIABILITY_QUESTIONS: CheckQuestion[] = [
  {
    id: 'rel-q1',
    prompt:
      'You double the width of a power wire carrying the same steady DC current. How does its electromigration lifetime change?',
    options: [
      { id: 'a', label: 'It stays the same because total current did not change.' },
      { id: 'b', label: 'It improves only slightly, by a few percent.' },
      {
        id: 'c',
        label: 'It increases dramatically (about 4x or more), because current density drops in half and self-heating also falls.',
      },
    ],
    correctId: 'c',
    explanation:
      'Electromigration depends on current density (current divided by cross-sectional area), not total current alone, and accelerates strongly with both current density and wire temperature. Widening the wire cuts both at once.',
  },
  {
    id: 'rel-q2',
    prompt:
      'Why do production chips need a positive aging guardband in Day-1 setup timing signoff, even if fresh silicon works on the lab bench?',
    options: [
      {
        id: 'a',
        label: 'Years of heat and voltage stress gradually raise transistor threshold voltage, making gates slower over a 5 to 10-year lifetime.',
      },
      { id: 'b', label: 'Transistors speed up as they age, creating setup failures.' },
      { id: 'c', label: 'Wire capacitance doubles every year due to silicon oxidation.' },
    ],
    correctId: 'a',
    explanation:
      'Transistor aging traps charge in the gate dielectric over years of operation, weakening drive current and slowing critical paths. Without Day-1 margin budgeted upfront, a borderline chip fails in the field years later.',
  },
];

const QUESTION_PAGE: Record<string, string> = {
  'rel-q1': 'electromigration',
  'rel-q2': 'aging',
};

const SKY130_LAYERS = [
  { id: 'met1', label: 'met1 (Local signal)', minWidthUm: 0.14, thickUm: 0.36, rSheetOhmSq: 0.125, color: ACCENTS.sky },
  { id: 'met3', label: 'met3 (Intermediate)', minWidthUm: 0.30, thickUm: 0.845, rSheetOhmSq: 0.047, color: ACCENTS.mint },
  { id: 'met5', label: 'met5 (Top power)', minWidthUm: 1.60, thickUm: 1.26, rSheetOhmSq: 0.029, color: ACCENTS.amber },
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
            Passing timing and physical checks on Day 1 is not enough if a chip wears out after two years in the
            field. Reliability signoff checks two slow wear-out effects: <strong className="text-ds-ink">electromigration</strong>,
            where heavy current physically pushes metal atoms until wires snap open, and{' '}
            <strong className="text-ds-ink">transistor aging</strong>, which makes gates gradually slower over a
            5 to 10-year lifetime.
          </p>
        ) : (
          <p>
            Even when every metal wire holds together, transistors themselves drift over years of heat and voltage.
            Reliability signoff checks how much slower critical paths get by end of life and budgets extra timing
            margin on Day 1 so the chip keeps working years later.
          </p>
        )
      }
    >
      {/* Page 1: Electromigration */}
      {page.slug === 'electromigration' && (
        <>
          <LabFrame
            title="Electromigration lifetime explorer"
            subtitle="Adjust metal layer, wire width, steady current, and die temperature to keep expected lifetime above 10 years."
            provenance="Educational Model"
            provenanceDetail="Uses real SKY130 metal layer thicknesses and minimum widths with standard aluminum-copper electromigration scaling (n = 2.0, Ea = 0.72 eV) to illustrate how geometry, current, and heat affect wire lifetime."
          >
            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[370px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="space-y-5 bg-ds-draft p-5">
                <div>
                  <div className="mb-2 font-ds-mono text-xs font-bold uppercase text-ds-muted">Metal layer</div>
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
                        Wire width multiplier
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
                        Average DC current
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
                        Ambient temperature
                      </label>
                      <span className="font-bold tabular-nums text-ds-amber-deep">
                        {ambientTempC} C (+{emResult.jouleDeltaC.toFixed(1)} C)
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
                  <RotateCcw className="h-3.5 w-3.5" /> Reset defaults
                </button>
              </div>

              <div className="flex flex-col justify-between gap-5 p-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div
                    className={`ds-meter ${
                      emResult.pass
                        ? 'ds-meter-highlight'
                        : '!border-ds-ink-line !bg-ds-rose'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-ds-muted">
                      <span className="font-semibold">Predicted lifetime</span>
                      <span className="inline-flex items-center gap-1 font-bold text-ds-ink">
                        {emResult.pass ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-ds-mint-deep" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5 text-ds-ink" />
                        )}
                        {emResult.pass ? 'PASS' : 'FAIL'}
                      </span>
                    </div>
                    <div
                      className={`mt-1 text-2xl font-bold ${
                        emResult.pass ? 'text-ds-mint-deep' : 'text-ds-ink'
                      }`}
                    >
                      {emResult.mttfYears >= 500
                        ? '> 500 yr'
                        : emResult.mttfYears < 0.1
                          ? `${(emResult.mttfYears * 12).toFixed(1)} mo`
                          : `${emResult.mttfYears.toFixed(1)} yr`}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">Target: at least 10.0 years</div>
                  </div>

                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Current density (J)</div>
                    <div className="mt-1 text-2xl font-bold text-ds-ink">
                      {emResult.jMaPerCm2.toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">MA / cm2</div>
                  </div>

                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Wire cross-section</div>
                    <div className="mt-1 text-2xl font-bold text-ds-sky-ink">
                      {emResult.areaUm2.toFixed(2)}
                    </div>
                    <div className="mt-0.5 text-xs text-ds-muted">
                      um2 at {emResult.metalTempC.toFixed(0)} C
                    </div>
                  </div>
                </div>

                <div className="rounded-[14px] border-[1.5px] border-ds-ink-line bg-ds-scope-bg p-4">
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 font-ds-mono text-xs text-[#B8C4D8]">
                    <span>Metal strip cutaway ({emResult.layer.id})</span>
                    <span className={emResult.pass ? 'text-ds-mint' : 'font-bold text-ds-rose'}>
                      {emResult.pass
                        ? 'Atomic drift within 10-year limit'
                        : 'High electron wind: void risk at cathode'}
                    </span>
                  </div>
                  <svg viewBox="0 0 600 144" className="block w-full" role="img" aria-label={`Cutaway of a ${emResult.layer.id} wire showing electron wind and ${emResult.pass ? 'no void risk' : 'void and hillock risk'}.`}>
                    <rect x={44} y={88} width={28} height={32} fill={SILICON_MATERIALS.metal.front} rx={3} />
                    <rect x={528} y={88} width={28} height={32} fill={SILICON_MATERIALS.metal.front} rx={3} />
                    <text x={58} y={136} textAnchor="middle" fill={SCOPE_DARK.muted} fontSize="11.5" fontFamily={TYPOGRAPHY.mono}>
                      Cathode via
                    </text>
                    <text x={542} y={136} textAnchor="middle" fill={SCOPE_DARK.muted} fontSize="11.5" fontFamily={TYPOGRAPHY.mono}>
                      Anode via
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
                            fillOpacity={0.9}
                          />
                          {[130, 220, 310, 400, 480].map((ax) => (
                            <g key={ax} opacity={0.82}>
                              <line
                                x1={ax - 24}
                                y1={wireY + wireH * 0.5}
                                x2={ax + 12}
                                y2={wireY + wireH * 0.5}
                                stroke={SCOPE_DARK.bg}
                                strokeWidth="2.2"
                              />
                              <polygon
                                points={`${ax + 12},${wireY + wireH * 0.5 - 4.5} ${ax + 21},${wireY + wireH * 0.5} ${ax + 12},${wireY + wireH * 0.5 + 4.5}`}
                                fill={SCOPE_DARK.bg}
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
                                fill={SCOPE_DARK.bg}
                                stroke={ACCENTS.rose}
                                strokeWidth="1.8"
                              />
                              <text
                                x={72}
                                y={wireY - 10}
                                textAnchor="middle"
                                fill={ACCENTS.rose}
                                fontSize="11.5"
                                fontWeight="700"
                                fontFamily={TYPOGRAPHY.mono}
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
                                fill={ACCENTS.amber}
                              />
                              <text
                                x={522}
                                y={wireY - hillH * 0.65 - 8}
                                textAnchor="middle"
                                fill={ACCENTS.amber}
                                fontSize="11.5"
                                fontWeight="700"
                                fontFamily={TYPOGRAPHY.mono}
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

          <section className="mt-12">
            <SectionHeading>How designers keep wires alive for ten years</SectionHeading>
            <p className={PROSE}>
              Electric current is a stream of electrons, and every collision with a metal atom nudges that atom
              slightly downstream. Over months and years at high current density, metal slowly migrates: carving an
              open-circuit <strong className="text-ds-ink">void</strong> near the source end of the wire and piling
              up a <strong className="text-ds-ink">hillock</strong> that can short to a neighbor at the far end.
            </p>
            <p className={PROSE}>
              Power straps and clock trunks face the highest risk because they carry steady current continuously. To
              keep current density safely below foundry limits, designers widen high-current wires, move heavy power
              distribution onto thicker upper metal layers, replace single vias with parallel{' '}
              <strong className="text-ds-ink">multi-cut vias</strong>, and rein in hot spots that accelerate metal
              drift.
            </p>
          </section>

          <DeepDive
            title="Black's equation: why width and temperature dominate"
            summary="The empirical lifetime equation behind the lab, current-density scaling, and the three foundry current limits."
          >
            <p>
              Foundry electromigration models trace back to <strong className="text-ds-ink">Black&apos;s equation</strong>:
            </p>
            <p className="rounded-[10px] border-[1.5px] border-ds-line bg-ds-draft px-4 py-3 font-ds-mono text-[13.5px] font-bold text-ds-ink">
              MTTF = A * J^(-n) * exp(Ea / (k * T))
            </p>
            <p>
              Here <span className="font-ds-mono font-bold text-ds-ink">MTTF</span> is mean time to failure,{' '}
              <span className="font-ds-mono font-bold text-ds-ink">J = I / (width * thickness)</span> is current
              density, <span className="font-ds-mono font-bold text-ds-ink">n</span> is an empirical exponent
              (typically between 1 and 2 depending on metal and failure mode; 2 in the lab above),{' '}
              <span className="font-ds-mono font-bold text-ds-ink">Ea</span> is the activation energy of metal
              diffusion, <span className="font-ds-mono font-bold text-ds-ink">k</span> is Boltzmann&apos;s constant,
              and <span className="font-ds-mono font-bold text-ds-ink">T</span> is wire temperature in kelvin.
            </p>
            <p>
              Two levers dominate. Doubling wire width halves <span className="font-ds-mono font-bold text-ds-ink">J</span>{' '}
              and multiplies lifetime by roughly 4x (for n = 2), while also lowering resistance and{' '}
              <span className="font-ds-mono font-bold text-ds-ink">I^2 * R</span> Joule self-heating. Because
              temperature sits inside an exponential, shaving 15 to 20 C off a hot wire can more than double its
              expected lifetime. Signoff tools check three distinct limits on every wire and via: average DC current
              (steady atom drift), RMS current (self-heating), and peak current (short high-energy pulses).
            </p>
          </DeepDive>

          <p className="mt-10">
            <Link to="/learn/reliability/aging" className={NEXT_LINK}>
              Next: 10-year transistor aging and timing guardbands <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </p>
        </>
      )}

      {/* Page 2: 10-Year Transistor Aging */}
      {page.slug === 'aging' && (
        <>
          <LabFrame
            title={`10-year aging trajectory on ${activeSpecimen.name}'s critical path`}
            subtitle="Day-1 arrival and clock deadline come from real SKY130 timing analysis; the 10-year curve projects BTI slowdown under heat and voltage."
            provenance="Educational Model"
            provenanceDetail={`Anchored to ${activeSpecimen.name}'s real SKY130 critical setup path (Day-1 arrival ${agingCurve.freshArrival.toFixed(3)} ns vs required ${agingCurve.required.toFixed(3)} ns), projected forward with a t^0.22 BTI degradation model.`}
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
                      Operating junction temp
                    </label>
                    <span className="font-bold tabular-nums text-ds-amber-deep">
                      {agingTempC} C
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
                      Operating supply voltage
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
                      DC stress duty cycle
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
                    <dt className="text-ds-muted">Day-1 setup slack</dt>
                    <dd
                      className={`font-ds-mono font-bold tabular-nums ${
                        agingCurve.freshSlack >= 0 ? 'text-ds-mint-deep' : 'text-ds-amber-deep'
                      }`}
                    >
                      {agingCurve.freshSlack >= 0 ? '+' : ''}
                      {agingCurve.freshSlack.toFixed(3)} ns
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ds-muted">10-year slowdown</dt>
                    <dd className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                      +{agingCurve.tenYearSlowdownPct.toFixed(1)}% (+
                      {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns)
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-ds-muted">Year-10 aged slack</dt>
                    <dd
                      className={`font-ds-mono font-bold tabular-nums ${
                        agingCurve.agedSlack >= 0 ? 'text-ds-mint-deep' : 'text-ds-ink'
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
                        <span>Critical path arrival vs. clock required time (years 0 to 10)</span>
                        <span className="font-ds-mono font-bold text-ds-amber-deep">
                          Guardband: {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns
                        </span>
                      </div>
                      <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-3">
                        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[460px]" role="img" aria-label={`10-year aging curve for ${activeSpecimen.name}: arrival grows from ${agingCurve.freshArrival.toFixed(2)} ns to ${agingCurve.agedArrival.toFixed(2)} ns against a ${agingCurve.required.toFixed(2)} ns deadline.`}>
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
                                  fontFamily={TYPOGRAPHY.mono}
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
                            stroke={ACCENTS.amberDeep}
                            strokeWidth="1.8"
                            strokeDasharray="5 3"
                          />
                          <text
                            x={w - pr - 4}
                            y={toY(agingCurve.required) - 6}
                            textAnchor="end"
                            fill={ACCENTS.amberDeep}
                            fontSize="11.5"
                            fontWeight="700"
                            fontFamily={TYPOGRAPHY.mono}
                          >
                            Data required ({agingCurve.required.toFixed(2)} ns)
                          </text>

                          {[0, 2, 4, 6, 8, 10].map((yr) => (
                            <text
                              key={yr}
                              x={toX(yr)}
                              y={h - 6}
                              textAnchor="middle"
                              fill={INK.muted}
                              fontSize="11.5"
                              fontFamily={TYPOGRAPHY.mono}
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

          <section className="mt-12">
            <SectionHeading>Budgeting an aging guardband on Day 1</SectionHeading>
            <p className={PROSE}>
              Transistors degrade fastest during their first months of hot, high-voltage operation and then slow
              down more gradually over the rest of a 5 to 10-year lifetime. Because aged logic gates switch more
              slowly, a critical path that barely clears its clock deadline on fresh silicon will begin failing in
              the field years later.
            </p>
            <p className={PROSE}>
              To prevent that, signoff demands an <strong className="text-ds-ink">aging guardband</strong>: extra
              Day-1 setup slack sized to the product&apos;s <strong className="text-ds-ink">mission profile</strong>{' '}
              (how hot, how high a voltage, and how many years the chip must survive). Servers and automotive
              controllers carry much heavier aging guardbands than short-lived consumer devices.
            </p>
            {agingCurve.freshSlack < 0 && (
              <p className={PROSE}>
                Note on this specimen: {activeSpecimen.name} starts with negative Day-1 slack because its example
                clock target is tighter than this run meets, so aging deepens an existing violation. Switch to the
                Micro-Circuit in the lab above to watch a passing path consume its guardband.
              </p>
            )}
          </section>

          <DeepDive
            title="BTI, HCI, and how aging enters timing signoff"
            summary="The two wear-out mechanisms inside transistors and how signoff teams turn them into Year-10 timing checks."
          >
            <p>
              Two physical effects drive most digital transistor aging, both by trapping charge inside or at the
              boundary of the gate oxide and raising the transistor&apos;s threshold voltage (Vth):
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <strong className="text-ds-ink">Bias Temperature Instability (BTI):</strong> occurs while a
                transistor sits held on under DC gate voltage and heat. Part of the drift recovers when the voltage
                stress is removed, which is why duty cycle matters.
              </li>
              <li>
                <strong className="text-ds-ink">Hot Carrier Injection (HCI):</strong> occurs during switching
                transitions, when energetic carriers moving through the channel damage the gate interface. Unlike
                BTI, HCI damage is largely permanent and scales with switching frequency.
              </li>
            </ul>
            <p>
              Across years of operation, BTI slows a path roughly as a sublinear power law of time (such as{' '}
              <span className="font-ds-mono font-bold text-ds-ink">t^0.2</span>), with strong acceleration from
              supply voltage and temperature. In production flows, teams either add a blanket aging timing derate or
              re-time the chip using <strong className="text-ds-ink">aged Liberty libraries</strong> characterized
              for the product&apos;s exact lifetime, temperature, and voltage mission profile.
            </p>
          </DeepDive>

          <IndustryStandards
            intro="Reliability signoff reuses standard timing and parasitic files from earlier stages, while the wear-out rule books themselves stay foundry- and tool-specific."
            standards={[
              {
                name: 'Liberty',
                format: '.lib',
                role: 'Reused standard (fresh and aged)',
                contains: (
                  <p>
                    Supplies fresh gate delay models and, in mature aging flows, aged cell timing models
                    characterized for end-of-life voltage, temperature, and lifetime so static timing analysis can
                    sign off Year-10 speed directly.
                  </p>
                ),
                writtenBy: 'Foundry / library characterization',
                readBy: 'Static timing analysis and aging signoff',
              },
              {
                name: 'SPEF / DSPF',
                format: '.spef, .dspf',
                role: 'Reused standard',
                contains: (
                  <p>
                    Supplies extracted wire resistances and capacitances needed to calculate signal and power
                    currents, current density along each metal segment, and Joule self-heating.
                  </p>
                ),
                writtenBy: 'Parasitic extraction',
                readBy: 'Power, IR-drop, and electromigration signoff tools',
              },
            ]}
            notStandardized="Foundry electromigration rule decks (DC, RMS, and peak current-density limits per metal layer and via) and reliability violation reports have no single industry-wide format. Every foundry ships rules for specific commercial reliability engines, though every team checks the same verdict: failing wire or via segments and Year-10 aged setup slack."
          />

          <DependsOnThis
            intro="When a wire fails electromigration or a path fails aged timing, fixes ripple back into physical implementation and signoff."
            items={[
              {
                consumer: 'Power grid & routing',
                reads: 'The list of metal segments and vias exceeding current-density or self-heating limits.',
                rerun: 'Engineers widen straps, add parallel multi-cut vias, or reroute heavy nets, then rerun extraction and DRC.',
              },
              {
                consumer: 'Timing signoff (STA)',
                reads: 'The required aging guardband or aged Liberty libraries for the product mission profile.',
                rerun: 'Paths that pass Day-1 timing but fail Year-10 timing require upsizing cells, lowering frequency, or tuning voltage.',
              },
              {
                consumer: 'Package & thermal design',
                reads: 'Maximum allowable junction temperature needed to meet lifetime targets.',
                rerun: 'If silicon runs hotter than assumed, both electromigration limits and aging guardbands tighten.',
              },
            ]}
          />

          <WordsYoullHear
            intro="The reliability terms you will hear during late signoff and product qualification."
            terms={[
              { term: 'Electromigration', said: '"EM", "power EM", "signal EM"', meaning: 'Slow movement of metal atoms pushed by high current density, causing open voids or shorting hillocks.' },
              { term: 'Current density', said: '"J", "I/area"', meaning: 'Current per unit cross-sectional area of a wire or via. What actually drives electromigration.' },
              { term: 'Void and hillock', meaning: 'A void is an empty gap carved in a wire (open circuit); a hillock is piled-up metal (short risk).' },
              { term: 'Multi-cut via', said: '"double via", "via array"', meaning: 'Two or more vias placed in parallel to split current and improve both reliability and yield.' },
              { term: 'Self-heating', said: '"SH", "Joule heating", "delta-T"', meaning: 'Extra local temperature rise inside a wire caused by its own current and resistance.' },
              { term: 'Transistor aging', said: '"BTI", "NBTI", "PBTI", "HCI"', meaning: 'Gradual threshold-voltage drift from years of voltage and heat stress that slows logic gates down.' },
              { term: 'Aging guardband', said: '"EOL margin", "end-of-life"', meaning: 'Extra Day-1 setup slack reserved so the chip still meets its clock target at Year 5 or Year 10.' },
              { term: 'Mission profile', meaning: 'The target lifetime, temperature distribution, voltage, and duty cycle a chip is qualified to survive.' },
            ]}
          />
        </>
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
