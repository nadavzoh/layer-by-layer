import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ManifestData, TimingData } from '../types/chip';
import { loadTiming } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface ReliabilityChapterPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const RELIABILITY_QUESTIONS: CheckQuestion[] = [
  {
    id: 'rel-q1',
    prompt:
      'In Black\'s Equation for electromigration lifetime (MTTF = A * J^(-n) * exp(Ea / (k_B * T))), you double the width of a power wire carrying the same DC current (halving its current density J, with exponent n = 2). How does its electromigration lifetime change?',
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
      'Because MTTF scales inversely with J^n (typically n = 1.5 to 2 for aluminum/copper interconnect), cutting current density J in half gives a 4x lifetime multiplier at constant temperature - and lower resistance also trims self-heating temperature T inside the exponential term.',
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

// Real SKY130 metal stack nominal thicknesses & min widths (from SKY130 PDK tech documentation)
const SKY130_LAYERS = [
  { id: 'met1', label: 'met1 (Local signal)', minWidthUm: 0.14, thickUm: 0.36, rSheetOhmSq: 0.125, color: '#38BDF8' },
  { id: 'met3', label: 'met3 (Intermediate)', minWidthUm: 0.30, thickUm: 0.845, rSheetOhmSq: 0.047, color: '#34D399' },
  { id: 'met5', label: 'met5 (Top power)', minWidthUm: 1.60, thickUm: 1.26, rSheetOhmSq: 0.029, color: '#FACC15' },
];

export function ReliabilityChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  onChapterCompleted,
}: ReliabilityChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [timing, setTiming] = useState<TimingData | null>(null);

  // EM Black's Equation controls
  const [layerIdx, setLayerIdx] = useState(0); // met1
  const [widthMult, setWidthMult] = useState(1.5);
  const [currentMa, setCurrentMa] = useState(0.55);
  const [ambientTempC, setAmbientTempC] = useState(85);

  // Aging BTI/HCI controls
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

  // Black's equation electromigration calculation (calibrated to typical Al-Cu 130nm interconnect:
  // Ea = 0.72 eV, n = 2.0, reference safe limit ~0.6 MA/cm^2 at 105 C => ~10 years MTTF)
  const emResult = useMemo(() => {
    const layer = SKY130_LAYERS[layerIdx];
    const widthUm = layer.minWidthUm * widthMult;
    const areaUm2 = widthUm * layer.thickUm;
    const areaCm2 = areaUm2 * 1e-8;
    const currentA = currentMa * 1e-3;
    const jMaPerCm2 = (currentA / areaCm2) / 1e6;

    // Simple illustrative Joule self-heating delta-T for a 100 um wire segment
    const rSegOhm = layer.rSheetOhmSq * (100 / widthUm);
    const jouleDeltaC = Math.min(45, currentA * currentA * rSegOhm * 6500);
    const metalTempC = ambientTempC + jouleDeltaC;
    const metalTempK = metalTempC + 273.15;

    const kB = 8.617333e-5; // eV / K
    const Ea = 0.72; // eV (Al-Cu grain boundary diffusion)
    const refK = 105 + 273.15;
    const refJ = 0.6; // MA/cm^2 -> 10 years at 105 C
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

  // 10-year BTI/HCI aging trajectory applied to active specimen's REAL critical setup path
  const agingCurve = useMemo(() => {
    const basePath = timing?.setupPaths[0] ?? null;
    const freshArrival = basePath ? basePath.dataArrivalNs : 1.8;
    const required = basePath ? basePath.dataRequiredNs : 5.0;
    const freshSlack = required - freshArrival;

    // Power-law BTI slowdown factor at year t (0..10): ~6-15% delay increase at worst-case 105C/1.9V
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
          Reliability Verification (Electromigration & Aging)
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Passing timing and DRC on Day 1 is not enough if a chip wears out after 18 months in a phone,
          server, or car. Reliability signoff verifies two long-term wear-out mechanisms: microscopic{' '}
          <strong className="text-[#17191C]">electromigration (EM)</strong> that physically pushes metal atoms
          until wires snap open, and <strong className="text-[#17191C]">transistor aging (BTI / HCI)</strong>{' '}
          that gradually slows logic gates down over a 5 to 10-year product lifetime.
        </p>
      </header>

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
          commercialExamples: 'RedHawk-SC EM (Ansys), Voltus EM / RelXpert (Cadence), PrimeWave / StarRC EM (Synopsys)',
        }}
        realResults="Lists of metal segments and vias exceeding foundry DC/RMS/Peak current limits (which engineers fix by widening straps or adding multi-cut vias), plus aged setup slack tables."
      />

      {/* Section 1: Electromigration Black's Equation Lab */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Electromigration: When Electron Wind Tears Metal Wires Apart
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Think of electrical current inside a microscopic wire like a fast-moving river of electrons slamming
            against metal atoms. When current density (<span className="font-mono text-[14px]">J = I / Area</span>)
            gets too high, momentum transfer gradually shoves metal atoms downstream, carving out an open{' '}
            <strong className="text-[#17191C]">void</strong> at one end and piling up a shorting{' '}
            <strong className="text-[#17191C]">hillock</strong> at the other. Worse, temperature accelerates atom
            diffusion exponentially. Explore Black's Equation below on real SKY130 metal thicknesses.
          </p>
        </div>

        <LabFrame
          title="Electromigration Lifetime Explorer (Black's Equation on SKY130 Metal)"
          subtitle="Adjust SKY130 metal layer, wire width, DC current, and die temperature to keep Mean Time To Failure above 10 years."
          provenance="Educational Model"
          provenanceDetail="Uses real SKY130 metal layer thicknesses and minimum widths with standard Al-Cu Black's Equation parameters (n = 2.0, Ea = 0.72 eV) to illustrate EM lifetime scaling."
        >
          <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[360px_1fr] lg:divide-x lg:divide-y-0">
            {/* Controls */}
            <div className="space-y-5 bg-[#FAF9F6] p-5">
              <div>
                <div className="mb-2 text-[13px] font-medium text-[#17191C]">SKY130 Metal Layer</div>
                <div className="space-y-1.5">
                  {SKY130_LAYERS.map((layer, idx) => (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setLayerIdx(idx)}
                      className={`flex w-full items-center justify-between rounded border px-3 py-2 text-left text-xs ${
                        layerIdx === idx
                          ? 'border-[#1D5BFF] bg-[#EDF2FF] font-semibold text-[#1D5BFF]'
                          : 'border-[#DFDCD4] bg-white text-[#17191C] hover:border-[#9CA3AF]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: layer.color }} />
                        <span>{layer.label}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#525866]">
                        t={layer.thickUm} um
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3.5 text-[13px]">
                <div>
                  <div className="flex justify-between">
                    <label htmlFor="em-width" className="font-medium text-[#17191C]">
                      Wire Width Multiplier
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#1D5BFF]">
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
                    className="monograph-slider mt-1.5 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between">
                    <label htmlFor="em-curr" className="font-medium text-[#17191C]">
                      Average DC Current (I)
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#17191C]">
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
                    className="monograph-slider mt-1.5 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between">
                    <label htmlFor="em-temp" className="font-medium text-[#17191C]">
                      Ambient Silicon Temperature
                    </label>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#B45309]">
                      {ambientTempC} °C (+{emResult.jouleDeltaC.toFixed(1)} °C self-heat)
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
                    className="monograph-slider mt-1.5 w-full"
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
                className="inline-flex items-center gap-1 text-xs text-[#525866] hover:text-[#17191C]"
              >
                <RotateCcw className="h-3 w-3" /> Reset EM Defaults
              </button>
            </div>

            {/* Right: Wire Cross-Section + MTTF Verdict */}
            <div className="flex flex-col justify-between gap-5 p-6">
              {/* Verdict strip */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div
                  className={`rounded-md border p-3.5 ${
                    emResult.pass
                      ? 'border-[#BBF7D0] bg-[#ECFDF3]'
                      : 'border-[#FECACA] bg-[#FEF2F2]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#525866]">
                    <span>Predicted MTTF</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        emResult.pass ? 'text-[#15803D]' : 'text-[#DC2626]'
                      }`}
                    >
                      {emResult.pass ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {emResult.pass ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div
                    className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                      emResult.pass ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {emResult.mttfYears >= 500
                      ? '> 500 yr'
                      : emResult.mttfYears < 0.1
                        ? `${(emResult.mttfYears * 12).toFixed(1)} mo`
                        : `${emResult.mttfYears.toFixed(1)} yr`}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">Target: &gt;= 10.0 years</div>
                </div>

                <div className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                  <div className="text-xs text-[#525866]">Current Density (J)</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#17191C]">
                    {emResult.jMaPerCm2.toFixed(2)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">MA / cm^2</div>
                </div>

                <div className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                  <div className="text-xs text-[#525866]">Wire Cross-Section</div>
                  <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1D5BFF]">
                    {emResult.areaUm2.toFixed(2)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-[#757C8A]">
                    um^2 @ {emResult.metalTempC.toFixed(0)} °C
                  </div>
                </div>
              </div>

              {/* Electron-Wind & Void Diagram */}
              <div className="rounded-md border border-[#263148] bg-[#0B0F17] p-4">
                <div className="mb-2 flex items-center justify-between font-mono text-[11px] text-[#94A3B8]">
                  <span>Metal Strip Longitudinal View ({emResult.layer.id})</span>
                  <span>
                    {emResult.pass
                      ? 'Atomic flux within safe foundry limit'
                      : 'HIGH ELECTRON WIND: Void nucleation risk at cathode'}
                  </span>
                </div>
                <svg viewBox="0 0 600 130" className="block w-full">
                  {/* Left & Right Vias */}
                  <rect x={44} y={82} width={28} height={34} fill="#CBD5E1" rx={2} />
                  <rect x={528} y={82} width={28} height={34} fill="#CBD5E1" rx={2} />
                  <text x={58} y={126} textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">
                    Cathode Via
                  </text>
                  <text x={542} y={126} textAnchor="middle" fill="#94A3B8" fontSize="9" fontFamily="JetBrains Mono">
                    Anode Via
                  </text>

                  {/* Metal wire thickness scales visually with widthMult */}
                  {(() => {
                    const wireH = Math.min(46, Math.max(18, 16 + widthMult * 6));
                    const wireY = 82 - wireH;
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
                          rx={3}
                          fill={emResult.layer.color}
                          fillOpacity={0.85}
                        />
                        {/* Electron flow arrows */}
                        {[130, 220, 310, 400, 480].map((ax) => (
                          <g key={ax} opacity={0.75}>
                            <line
                              x1={ax - 24}
                              y1={wireY + wireH * 0.5}
                              x2={ax + 12}
                              y2={wireY + wireH * 0.5}
                              stroke="#0B0F17"
                              strokeWidth="2"
                            />
                            <polygon
                              points={`${ax + 12},${wireY + wireH * 0.5 - 4} ${ax + 20},${wireY + wireH * 0.5} ${ax + 12},${wireY + wireH * 0.5 + 4}`}
                              fill="#0B0F17"
                            />
                          </g>
                        ))}
                        {/* Growing void near cathode when stressed */}
                        {voidW > 2 && (
                          <g>
                            <ellipse
                              cx={62}
                              cy={wireY + wireH * 0.72}
                              rx={voidW * 0.65}
                              ry={Math.min(wireH * 0.45, voidW * 0.45)}
                              fill="#0B0F17"
                              stroke="#DC2626"
                              strokeWidth="1.5"
                            />
                            <text
                              x={62}
                              y={wireY - 8}
                              textAnchor="middle"
                              fill="#FCA5A5"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono"
                            >
                              Void (open risk)
                            </text>
                          </g>
                        )}
                        {/* Growing hillock near anode when stressed */}
                        {hillH > 2 && (
                          <g>
                            <ellipse
                              cx={534}
                              cy={wireY}
                              rx={18}
                              ry={hillH * 0.65}
                              fill="#F59E0B"
                            />
                            <text
                              x={534}
                              y={wireY - hillH * 0.65 - 6}
                              textAnchor="middle"
                              fill="#FCD34D"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono"
                            >
                              Hillock (short risk)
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

      {/* Section 2: 10-Year Transistor Aging & Setup Slack Guardband */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            10-Year Transistor Aging (BTI & HCI) and Timing Guardbands
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Every transistor degrades fastest during its first months of hot, high-voltage operation and then
            follows a sublinear power-law slowdown over 10 years. See how aging shifts the real critical setup
            path of <strong className="text-[#17191C]">{activeSpecimen.name}</strong> from Day 1 to Year 10.
          </p>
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
          <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[340px_1fr] lg:divide-x lg:divide-y-0">
            <div className="space-y-4 bg-[#FAF9F6] p-5 text-[13px]">
              <div>
                <div className="flex justify-between">
                  <label htmlFor="age-temp" className="font-medium text-[#17191C]">
                    Operating Junction Temp
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#B45309]">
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="age-vdd" className="font-medium text-[#17191C]">
                    Operating Supply Voltage
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#1D5BFF]">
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="age-duty" className="font-medium text-[#17191C]">
                    DC Stress Duty Cycle
                  </label>
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#17191C]">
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <dl className="divide-y divide-[#E5E2DC] rounded-md border border-[#E5E2DC] bg-white px-3.5 text-xs">
                <div className="flex justify-between py-2">
                  <dt className="text-[#525866]">Day-1 Setup Slack (OpenSTA)</dt>
                  <dd
                    className={`font-mono font-semibold tabular-nums ${
                      agingCurve.freshSlack >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {agingCurve.freshSlack >= 0 ? '+' : ''}
                    {agingCurve.freshSlack.toFixed(3)} ns
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-[#525866]">10-Year Path Slowdown</dt>
                  <dd className="font-mono font-semibold tabular-nums text-[#B45309]">
                    +{agingCurve.tenYearSlowdownPct.toFixed(1)}% (+
                    {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns)
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-[#525866]">Year-10 Aged Setup Slack</dt>
                  <dd
                    className={`font-mono font-semibold tabular-nums ${
                      agingCurve.agedSlack >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {agingCurve.agedSlack >= 0 ? '+' : ''}
                    {agingCurve.agedSlack.toFixed(3)} ns
                  </dd>
                </div>
              </dl>
            </div>

            {/* Chart: Path Delay vs Required Time over 0-10 Years */}
            <div className="p-6">
              {(() => {
                const w = 640;
                const h = 230;
                const pl = 52;
                const pr = 22;
                const pt = 20;
                const pb = 30;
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
                    <div className="mb-2 flex items-center justify-between text-xs text-[#525866]">
                      <span>Critical Path Arrival Time vs. Clock Required Time (Years 0 - 10)</span>
                      <span className="font-mono text-[11px] text-[#B45309]">
                        Required Guardband: {(agingCurve.agedArrival - agingCurve.freshArrival).toFixed(3)} ns
                      </span>
                    </div>
                    <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-white p-2">
                      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[460px]">
                        {[0, 0.5, 1].map((f) => {
                          const v = minY + f * (maxY - minY);
                          return (
                            <g key={f}>
                              <line x1={pl} y1={toY(v)} x2={w - pr} y2={toY(v)} stroke="#EFECE6" />
                              <text
                                x={pl - 8}
                                y={toY(v) + 3.5}
                                textAnchor="end"
                                fill="#757C8A"
                                fontSize="9.5"
                                fontFamily="JetBrains Mono"
                              >
                                {v.toFixed(2)}ns
                              </text>
                            </g>
                          );
                        })}

                        {/* Clock Required Line */}
                        <line
                          x1={pl}
                          y1={toY(agingCurve.required)}
                          x2={w - pr}
                          y2={toY(agingCurve.required)}
                          stroke="#DC2626"
                          strokeWidth="1.5"
                          strokeDasharray="5 3"
                        />
                        <text
                          x={w - pr - 4}
                          y={toY(agingCurve.required) - 6}
                          textAnchor="end"
                          fill="#DC2626"
                          fontSize="9.5"
                          fontFamily="JetBrains Mono"
                        >
                          Data Required ({agingCurve.required.toFixed(2)} ns)
                        </text>

                        {/* X Axis years */}
                        {[0, 2, 4, 6, 8, 10].map((yr) => (
                          <text
                            key={yr}
                            x={toX(yr)}
                            y={h - 6}
                            textAnchor="middle"
                            fill="#757C8A"
                            fontSize="9.5"
                            fontFamily="JetBrains Mono"
                          >
                            Yr {yr}
                          </text>
                        ))}

                        {/* Aged arrival trajectory */}
                        <path d={pathD} fill="none" stroke="#1D5BFF" strokeWidth="2.5" />
                        {agingCurve.points.map((p) => (
                          <circle
                            key={p.yr}
                            cx={toX(p.yr)}
                            cy={toY(p.arrivalNs)}
                            r={3.5}
                            fill={p.slackNs >= 0 ? '#1D5BFF' : '#DC2626'}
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

      <CheckYourself
        chapterId="reliability"
        questions={RELIABILITY_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/power"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Power & IR-Drop</span>
        </Link>
        <Link
          to="/chapter/physical"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Physical Verification (DRC, LVS, Antenna)</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
