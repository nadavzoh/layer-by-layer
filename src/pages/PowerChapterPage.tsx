import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, FileText } from 'lucide-react';
import type { Layout2DData, ManifestData, PowerData } from '../types/chip';
import { loadLayout2D, loadPower } from '../data/loader';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';

interface PowerChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const POWER_QUESTIONS: CheckQuestion[] = [
  {
    id: 'pwr-q1',
    prompt:
      "If you lower a chip's supply voltage VDD by 20% (from 1.80 V down to 1.44 V) at the same clock frequency and switching activity, roughly how much does dynamic switching power drop?",
    options: [
      { id: 'a', label: 'By 20%, because power scales linearly with voltage.' },
      {
        id: 'b',
        label: 'By 36% (0.8 squared = 0.64), because dynamic power scales with VDD squared (P = alpha * C * V^2 * f).',
      },
      { id: 'c', label: 'It does not change because capacitance and frequency stayed fixed.' },
    ],
    correctId: 'b',
    explanation:
      'Dynamic power is proportional to V squared. That quadratic leverage is why mobile processors aggressively scale down voltage whenever workload permits (dynamic voltage and frequency scaling, DVFS) - trading off slightly slower transistor switching for dramatic battery savings.',
  },
  {
    id: 'pwr-q2',
    prompt:
      'Why do timing signoff engineers care deeply about a 10% IR voltage drop hotspot in the middle of the die?',
    options: [
      {
        id: 'a',
        label: 'Lower local VDD weakens transistor drive current, slowing down standard cells sitting in that hotspot and potentially creating setup timing violations.',
      },
      { id: 'b', label: 'IR drop increases local VDD and makes gates switch faster.' },
      { id: 'c', label: 'IR drop only affects total battery life and never alters logic delay.' },
    ],
    correctId: 'a',
    explanation:
      'When metal resistance R in the power mesh drops voltage under heavy current I (V = I * R), standard cells in the hotspot receive less than nominal VDD. Lower gate overdrive reduces drive current, lengthening propagation delay and potentially causing setup failures in real silicon.',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'pwr-q1': 'breakdown',
  'pwr-q2': 'ir-drop',
};

function heatColor(t: number): string {
  const x = Math.max(0, Math.min(1, t));
  const stops: [number, [number, number, number]][] = [
    [0.0, [15, 27, 56]],
    [0.3, [29, 91, 255]],
    [0.6, [16, 185, 129]],
    [0.82, [245, 158, 11]],
    [1.0, [220, 38, 38]],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (x <= stops[i][0]) {
      const [t0, c0] = stops[i - 1];
      const [t1, c1] = stops[i];
      const f = (x - t0) / Math.max(1e-6, t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      return `rgb(${r},${g},${b})`;
    }
  }
  return 'rgb(220,38,38)';
}

export function PowerChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  pageSlug,
  completedChapters,
  onChapterCompleted,
}: PowerChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [power, setPower] = useState<PowerData | null>(null);
  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [showPowerGrid, setShowPowerGrid] = useState(true);
  const [showRawPower, setShowRawPower] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number; mv: number } | null>(null);

  const [vddScale, setVddScale] = useState(1.8);
  const [freqMult, setFreqMult] = useState(1.0);
  const [activityMult, setActivityMult] = useState(1.0);
  const [tempC, setTempC] = useState(25);

  useEffect(() => {
    let cancelled = false;
    setHoveredCell(null);
    Promise.all([loadPower(activeSpecimen.id), loadLayout2D(activeSpecimen.id)]).then(([p, l]) => {
      if (!cancelled) {
        setPower(p);
        setLayout(l);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const powerStraps = useMemo(() => {
    if (!layout) return [];
    const powerNetIds = new Set(layout.nets.filter((n) => n.isPower).map((n) => n.id));
    const list: { x0: number; y0: number; x1: number; y1: number; layer: string }[] = [];
    for (const lid of ['met4', 'met5']) {
      for (const r of layout.rectsByLayer[lid] ?? []) {
        if (powerNetIds.has(r[4])) {
          list.push({ x0: r[0], y0: r[1], x1: r[2], y1: r[3], layer: lid });
        }
      }
    }
    return list;
  }, [layout]);

  const scaledPower = useMemo(() => {
    if (!power) return null;
    const vRatio = vddScale / 1.8;
    const dynFactor = vRatio * vRatio * freqMult * activityMult;
    const leakFactor = Math.pow(2, (tempC - 25) / 22) * Math.pow(vRatio, 1.5);
    const dynBase = power.internalPowerMw + power.switchingPowerMw;
    const leakBase = Math.max(power.leakagePowerMw, dynBase * 0.015);
    const dynNow = dynBase * dynFactor;
    const leakNow = leakBase * leakFactor;
    return {
      dynBase,
      leakBase,
      dynNow,
      leakNow,
      totalNow: dynNow + leakNow,
      ratio: (dynNow + leakNow) / Math.max(1e-6, dynBase + leakBase),
    };
  }, [activityMult, freqMult, power, tempC, vddScale]);

  const { topic, page, isFirst } = findTopicPage('power', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = POWER_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Every switching gate pulls bursts of current through the chip&apos;s metal power delivery network (PDN).
            Power verification answers two tightly coupled questions: how much total thermal and battery power
            the chip dissipates, and whether Ohm&apos;s law (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">V = I * R</code>)
            across the metal power grid causes local supply voltage (<strong className="text-ds-ink">IR drop</strong>)
            to sag below safe margins.
          </p>
        ) : undefined
      }
    >

      {/* Section 1: Real SKY130 PDNSim 2D Spatial IR-Drop Heat Map */}
      {page.slug === 'ir-drop' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              OpenROAD&apos;s PDNSim builds a giant resistor matrix of every <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met5</code>,{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met4</code>, and <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met1</code>{' '}
              power stripe plus every via down to each standard cell&apos;s <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">VPWR</code>{' '}
              tap, then solves for the exact voltage at every coordinate on the die. Toggle the{' '}
              <strong className="text-ds-ink">met4/met5 Power Mesh</strong> overlay below to see how voltage stays
              strongest directly beneath thick upper power straps and sags most in dense logic pockets between them.
            </p>
          </div>

          <LabFrame
            title="PDNSim Spatial VDD IR-Drop Heat Map"
            subtitle="Hover any tile on the die to inspect local VDD voltage and millivolt drop from our real SKY130 PDNSim run."
            provenance="Flow Output"
            provenanceDetail={`Solved directly by OpenROAD PDNSim (analyze_power_grid -net VDD, nominal 1.80 V) on ${activeSpecimen.name}.`}
            dark
            headerRight={
              <SpecimenPillSwitcher
                specimens={manifest.specimens}
                activeId={activeSpecimen.id}
                onChange={onChangeSpecimen}
                dark
              />
            }
          >
            {!power || !layout ? (
              <div className="p-8 text-center font-ds-mono text-xs text-[#B8C4D8]">
                Loading PDNSim spatial grid...
              </div>
            ) : (
              <div className="grid grid-cols-1 divide-y divide-ds-scope-border lg:grid-cols-[1.25fr_0.75fr] lg:divide-x lg:divide-y-0">
                <div className="p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-ds-mono text-[#B8C4D8]">
                      Die: {activeSpecimen.metrics.dieWidthUm.toFixed(1)} x{' '}
                      {activeSpecimen.metrics.dieHeightUm.toFixed(1)} um | Nominal VDD: 1.8000 V
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-2 font-ds-mono text-[#E2E8F0]">
                      <input
                        type="checkbox"
                        checked={showPowerGrid}
                        onChange={(e) => setShowPowerGrid(e.target.checked)}
                        className="accent-ds-mint"
                      />
                      <span>Overlay met4/met5 VDD straps</span>
                    </label>
                  </div>

                  {(() => {
                    const { cols, rows, valuesMv } = power.irGrid;
                    const maxMv = Math.max(0.01, ...valuesMv);
                    const [x0, y0, x1, y1] = layout.dieBox;
                    const dw = Math.max(1, x1 - x0);
                    const dh = Math.max(1, y1 - y0);
                    const size = 440;
                    const cellW = size / cols;
                    const cellH = size / rows;

                    return (
                      <div className="flex flex-col items-center">
                        <svg
                          viewBox={`0 0 ${size} ${size}`}
                          className="w-full max-w-[460px] rounded-[10px] border border-ds-scope-border bg-ds-scope-bg"
                          role="img"
                          aria-label={`PDNSim IR drop heat map for ${activeSpecimen.name}`}
                        >
                          {valuesMv.map((mv, idx) => {
                            const r = Math.floor(idx / cols);
                            const c = idx % cols;
                            const py = (rows - 1 - r) * cellH;
                            const px = c * cellW;
                            const isHov = hoveredCell?.r === r && hoveredCell?.c === c;
                            return (
                              <rect
                                key={idx}
                                x={px}
                                y={py}
                                width={cellW + 0.4}
                                height={cellH + 0.4}
                                fill={heatColor(mv / maxMv)}
                                stroke={isHov ? '#FFFFFF' : 'none'}
                                strokeWidth={isHov ? 1.5 : 0}
                                onMouseEnter={() => setHoveredCell({ r, c, mv })}
                              />
                            );
                          })}

                          {showPowerGrid &&
                            powerStraps.map((s, idx) => {
                              const sx = ((s.x0 - x0) / dw) * size;
                              const sy = (1 - (s.y1 - y0) / dh) * size;
                              const sw = Math.max(1.5, ((s.x1 - s.x0) / dw) * size);
                              const sh = Math.max(1.5, ((s.y1 - s.y0) / dh) * size);
                              return (
                                <rect
                                  key={idx}
                                  x={sx}
                                  y={sy}
                                  width={sw}
                                  height={sh}
                                  fill={s.layer === 'met5' ? 'rgba(250, 216, 133, 0.48)' : 'rgba(198, 230, 171, 0.34)'}
                                  pointerEvents="none"
                                />
                              );
                            })}
                        </svg>

                        <div className="mt-3 flex w-full max-w-[460px] items-center gap-3 font-ds-mono text-xs tabular-nums text-[#B8C4D8]">
                          <span>0.00 mV</span>
                          <div
                            className="h-2.5 flex-1 rounded-full"
                            style={{
                              background:
                                'linear-gradient(90deg, rgb(15,27,56) 0%, rgb(29,91,255) 30%, rgb(16,185,129) 60%, rgb(245,158,11) 82%, rgb(220,38,38) 100%)',
                            }}
                          />
                          <span className="text-[#FCA5A5]">{maxMv.toFixed(3)} mV</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className="flex flex-col justify-between bg-[#0E1420] p-5">
                  <div className="space-y-4">
                    <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                      PDNSim Signoff Summary
                    </div>

                    <dl className="divide-y divide-ds-scope-border font-ds-mono text-xs tabular-nums">
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[#B8C4D8]">Worst-Case IR Drop</dt>
                        <dd className="font-bold text-ds-amber">{power.worstIrDropMv.toFixed(4)} mV</dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[#B8C4D8]">Average IR Drop</dt>
                        <dd className="text-white">{power.avgIrDropMv.toFixed(4)} mV</dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[#B8C4D8]">Lowest Local VDD</dt>
                        <dd className="text-ds-sky">
                          {(power.vddNominalV - power.worstIrDropMv / 1000).toFixed(5)} V
                        </dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[#B8C4D8]">% of 1.8 V Supply</dt>
                        <dd className="font-bold text-ds-mint">
                          {((power.worstIrDropMv / (power.vddNominalV * 1000)) * 100).toFixed(3)}%
                        </dd>
                      </div>
                    </dl>

                    <div className="rounded-[12px] border border-ds-scope-border bg-[#121B2D] p-3.5 text-xs">
                      <div className="font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                        Die Coordinate Probe
                      </div>
                      {hoveredCell ? (
                        <div className="mt-2 space-y-1 font-ds-mono tabular-nums">
                          <div className="text-[#E2E8F0]">
                            Tile ({hoveredCell.c}, {hoveredCell.r}) -{' '}
                            {((hoveredCell.c / power.irGrid.cols) * activeSpecimen.metrics.dieWidthUm).toFixed(1)}{' '}
                            um,{' '}
                            {((hoveredCell.r / power.irGrid.rows) * activeSpecimen.metrics.dieHeightUm).toFixed(1)}{' '}
                            um
                          </div>
                          <div className="text-sm font-bold text-ds-amber">
                            IR Drop: {hoveredCell.mv.toFixed(4)} mV
                          </div>
                          <div className="text-ds-sky">
                            Local VDD: {(1.8 - hoveredCell.mv / 1000).toFixed(5)} V
                          </div>
                        </div>
                      ) : (
                        <p className="mt-1.5 text-[#B8C4D8]">
                          Move your cursor across the heat map to inspect local IR drop at any coordinate.
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-[#B8C4D8]">
                    These compact blocks use generous SKY130 <span className="font-ds-mono">met4</span>/
                    <span className="font-ds-mono">met5</span> power grids, keeping drop under 1 mV. On a
                    multi-million-gate SoC drawing tens of amps, IR drop reaches 50-100 mV and requires dense
                    decoupling capacitors (decaps) and wider power straps.
                  </p>
                </div>
              </div>
            )}
          </LabFrame>
        </section>
      )}

      {/* Section 2: OpenSTA Power Breakdown + Scaling Lab */}
      {page.slug === 'breakdown' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Total power breaks into two physics regimes. <strong className="text-ds-ink">Dynamic power</strong>{' '}
              (charging and discharging wire/pin capacitances plus brief short-circuit current inside switching
              gates) follows <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">P_dyn = alpha * C * V^2 * f</code>.{' '}
              <strong className="text-ds-ink">Leakage power</strong> is subthreshold current trickling through
              &ldquo;off&rdquo; transistors even when idle. It is small at room temperature on 130 nm silicon, but it
              rises steeply as silicon heats up, and it grew with every smaller planar process until it rivalled
              dynamic power. Curbing it is one reason the industry moved to FinFET transistors, whose gate wraps
              the channel on three sides.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              The report below splits dynamic power in two. <strong className="text-ds-ink">Switching power</strong>{' '}
              charges the wires and input pins between cells. <strong className="text-ds-ink">Internal power</strong>{' '}
              is what each cell spends inside itself while it switches.
            </p>
          </div>

          <LabFrame
            title={`OpenSTA Power Breakdown & Scaling Explorer - ${activeSpecimen.name}`}
            subtitle="Left: real OpenSTA power report for this specimen. Right: explore V^2 voltage scaling, frequency, activity, and thermal leakage."
            provenance="Educational Model"
            provenanceDetail={`Left panel values come directly from OpenSTA report_power on ${activeSpecimen.name} (Flow Output); right sliders apply standard CMOS dynamic (alpha*C*V^2*f) and exponential thermal leakage scaling.`}
          >
            {power && scaledPower && (
              <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-2 lg:divide-x-[1.5px] lg:divide-y-0">
                <div className="space-y-5 p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-ds-display text-lg font-bold text-ds-ink">
                      Real OpenSTA Power Report (1.8 V, 25 °C)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowRawPower((v) => !v)}
                      className="ds-btn ds-btn-compact"
                    >
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.9} />
                      {showRawPower ? 'Hide raw' : 'Raw report'}
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div className="ds-meter">
                      <div className="text-xs font-semibold text-ds-muted">Total Power</div>
                      <div className="mt-1 text-lg font-bold text-ds-ink">
                        {power.totalPowerMw.toFixed(3)} mW
                      </div>
                    </div>
                    <div className="ds-meter">
                      <div className="text-xs font-semibold text-ds-muted">Internal</div>
                      <div className="mt-1 text-lg font-bold text-ds-sky-ink">
                        {power.internalPowerMw.toFixed(3)} mW
                      </div>
                    </div>
                    <div className="ds-meter ds-meter-highlight">
                      <div className="text-xs font-semibold text-ds-muted">Switching</div>
                      <div className="mt-1 text-lg font-bold text-ds-mint-deep">
                        {power.switchingPowerMw.toFixed(3)} mW
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const tot = Math.max(1e-6, power.totalPowerMw);
                    const intPct = (power.internalPowerMw / tot) * 100;
                    const swPct = (power.switchingPowerMw / tot) * 100;
                    const lkPct = Math.max(0.5, (power.leakagePowerMw / tot) * 100);
                    return (
                      <div>
                        <div className="flex h-7 w-full overflow-hidden rounded-[8px] border-[1.5px] border-ds-ink-line bg-ds-draft">
                          <div className="bg-ds-sky" style={{ width: `${intPct}%` }} title={`Internal ${intPct.toFixed(1)}%`} />
                          <div className="bg-ds-mint" style={{ width: `${swPct}%` }} title={`Switching ${swPct.toFixed(1)}%`} />
                          <div className="bg-ds-amber" style={{ width: `${lkPct}%` }} title="Leakage" />
                        </div>
                        <div className="mt-3 flex flex-wrap gap-4 font-ds-mono text-xs text-ds-muted">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-sky" />
                            Internal ({intPct.toFixed(1)}%)
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-mint" />
                            Switching ({swPct.toFixed(1)}%)
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="h-3 w-3 rounded-[3px] border border-ds-ink-line bg-ds-amber" />
                            Leakage ({power.leakagePowerMw > 0 ? `${(power.leakagePowerMw * 1e6).toFixed(0)} nW` : 'below 1 nW'})
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {showRawPower && (
                    <pre className="silicon-scroll max-h-56 overflow-auto rounded-[12px] border-[1.5px] border-ds-ink-line bg-ds-scope-bg p-4 font-ds-mono text-xs leading-relaxed text-[#E2E8F0]">
                      {power.rawPowerReport}
                    </pre>
                  )}
                </div>

                <div className="space-y-4 bg-ds-draft p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-ds-display text-lg font-bold text-ds-ink">
                      Interactive Voltage, Frequency &amp; Thermal Scaling
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setVddScale(1.8);
                        setFreqMult(1.0);
                        setActivityMult(1.0);
                        setTempC(25);
                      }}
                      className="ds-btn ds-btn-compact"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Reset
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="ds-meter ds-meter-highlight">
                      <div className="text-xs font-semibold text-ds-muted">Scaled Total Power</div>
                      <div className="mt-1 text-2xl font-bold text-ds-ink">
                        {scaledPower.totalNow.toFixed(3)} mW
                      </div>
                    </div>
                    <div className="ds-meter bg-ds-sheet">
                      <div className="text-xs font-semibold text-ds-muted">vs. Nominal Baseline</div>
                      <div
                        className={`mt-1 text-2xl font-bold ${
                          scaledPower.ratio > 1.25
                            ? 'text-[#991B1B]'
                            : scaledPower.ratio < 0.85
                              ? 'text-ds-mint-deep'
                              : 'text-ds-ink'
                        }`}
                      >
                        {scaledPower.ratio.toFixed(2)}x
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3.5 text-xs">
                    <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                      <div className="flex justify-between gap-2 font-ds-mono">
                        <label htmlFor="pwr-vdd" className="font-bold text-ds-ink">
                          Supply Voltage (VDD) - V^2 impact
                        </label>
                        <span className="font-bold tabular-nums text-ds-mint-deep">
                          {vddScale.toFixed(2)} V
                        </span>
                      </div>
                      <input
                        id="pwr-vdd"
                        type="range"
                        min={1.2}
                        max={2.1}
                        step={0.05}
                        value={vddScale}
                        onChange={(e) => setVddScale(parseFloat(e.target.value))}
                        className="ds-slider mt-2.5 w-full"
                      />
                    </div>

                    <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                      <div className="flex justify-between gap-2 font-ds-mono">
                        <label htmlFor="pwr-freq" className="font-bold text-ds-ink">
                          Clock Frequency Multiplier (f)
                        </label>
                        <span className="font-bold tabular-nums text-ds-ink">
                          {freqMult.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="pwr-freq"
                        type="range"
                        min={0.3}
                        max={2.0}
                        step={0.05}
                        value={freqMult}
                        onChange={(e) => setFreqMult(parseFloat(e.target.value))}
                        className="ds-slider mt-2.5 w-full"
                      />
                    </div>

                    <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                      <div className="flex justify-between gap-2 font-ds-mono">
                        <label htmlFor="pwr-act" className="font-bold text-ds-ink">
                          Switching Activity Factor (alpha)
                        </label>
                        <span className="font-bold tabular-nums text-ds-ink">
                          {activityMult.toFixed(2)}x
                        </span>
                      </div>
                      <input
                        id="pwr-act"
                        type="range"
                        min={0.2}
                        max={2.0}
                        step={0.05}
                        value={activityMult}
                        onChange={(e) => setActivityMult(parseFloat(e.target.value))}
                        className="ds-slider mt-2.5 w-full"
                      />
                    </div>

                    <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
                      <div className="flex justify-between gap-2 font-ds-mono">
                        <label htmlFor="pwr-temp" className="font-bold text-ds-ink">
                          Silicon Temperature (leakage)
                        </label>
                        <span className="font-bold tabular-nums text-ds-amber-deep">
                          {tempC} °C ({scaledPower.leakNow.toFixed(3)} mW)
                        </span>
                      </div>
                      <input
                        id="pwr-temp"
                        type="range"
                        min={25}
                        max={125}
                        step={5}
                        value={tempC}
                        onChange={(e) => setTempC(parseInt(e.target.value, 10))}
                        className="ds-slider ds-slider-amber mt-2.5 w-full"
                      />
                      <p className="mt-2.5 font-ds-sans text-[13px] leading-snug text-ds-muted">
                        Illustrative: this model sets leakage to 1.5% of dynamic power so that its temperature
                        trend is visible. The real leakage of this 130 nm design, in the report on the left, is
                        thousands of times smaller.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </LabFrame>

          <DeepDive
            title="CMOS power equations: V^2 scaling, leakage temperature, and V = IR"
            summary="The three compact physics relationships driving every power and rail-integrity trade-off."
          >
            <p>
              <strong className="text-ds-ink">Dynamic switching power</strong> scales as{' '}
              <span className="font-ds-mono font-bold text-ds-ink">P_dyn = alpha * C * V^2 * f</span>, where{' '}
              <span className="font-ds-mono text-ds-ink">alpha</span> is switching activity per clock cycle,{' '}
              <span className="font-ds-mono text-ds-ink">C</span> is switched wire and pin capacitance,{' '}
              <span className="font-ds-mono text-ds-ink">V</span> is supply voltage, and{' '}
              <span className="font-ds-mono text-ds-ink">f</span> is clock frequency. Cutting{' '}
              <span className="font-ds-mono text-ds-ink">V</span> by 20% cuts dynamic power by 36%, which is why
              voltage scaling (DVFS) gives far bigger savings than cutting frequency alone.
            </p>
            <p>
              <strong className="text-ds-ink">Subthreshold leakage</strong> grows exponentially with temperature
              and lower threshold voltage (<span className="font-ds-mono text-ds-ink">V_th</span>). Meanwhile, peak
              switching bursts create both resistive{' '}
              <span className="font-ds-mono font-bold text-ds-ink">I * R</span> voltage drop across metal straps and
              inductive <span className="font-ds-mono font-bold text-ds-ink">L * di/dt</span> droop across package
              pins, which local decoupling capacitors (decaps) absorb.
            </p>
          </DeepDive>

          <IndustryStandards
            intro="Power and IR-drop signoff pair workload switching records with cell power tables and physical grid geometry."
            standards={[
              {
                name: 'SAIF & VCD',
                format: '.saif, .vcd',
                role: 'Workload switching activity',
                contains: (
                  <p>
                    <strong className="text-ds-ink">SAIF</strong> (Switching Activity Interchange Format) summarizes
                    toggle counts and static 0/1 duty cycles for average power;{' '}
                    <strong className="text-ds-ink">VCD</strong> (Value Change Dump, IEEE 1364) and compressed binary
                    waveforms record cycle-by-cycle transitions needed for peak dynamic IR-drop snapshots.
                  </p>
                ),
                writtenBy: 'RTL or gate-level simulation / emulation',
                readBy: 'Power analyzers and dynamic IR-drop signoff engines',
              },
              {
                name: 'Liberty, DEF & SPEF',
                format: '.lib, .def, .spef',
                role: 'Cell energy tables & physical power mesh',
                contains: (
                  <p>
                    Liberty provides per-cell internal switching energy and state-dependent leakage tables; DEF
                    provides the physical power straps, rails, vias, and decoupling cells; SPEF supplies signal wire
                    capacitances.
                  </p>
                ),
                writtenBy: 'Library team, place and route, parasitic extraction',
                readBy: 'Power and rail-integrity signoff suites',
              },
            ]}
            notStandardized="Vectorless activity propagation defaults, 2D IR-drop heat-map formats, power-grid resistance matrices, and signoff rail reports are tool-specific."
          />

          <DependsOnThis
            intro="Power integrity ties directly back into timing speed, electromigration lifetime, and packaging."
            items={[
              {
                consumer: 'Timing signoff (STA)',
                reads: 'Worst-case IR-drop voltage sag (for IR-aware timing analysis), since lower local VDD slows gates down.',
                rerun: 'Severe IR hotspots force timing re-checks at reduced local voltage or power-grid reinforcement.',
              },
              {
                consumer: 'Reliability (EM) & thermal packaging',
                reads: 'Branch current densities across power straps and total chip thermal dissipation (TDP).',
                rerun: 'Exceeding thermal or EM limits requires power reduction, wider straps, or package redesign.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Power and rail-integrity terms you will hear during power signoff."
            terms={[
              { term: 'Dynamic vs. leakage power', meaning: 'Active power spent switching capacitances and short-circuit currents vs. static power leaking through off transistors.' },
              { term: 'Internal vs. switching power', meaning: 'Dynamic power split into energy burned inside a gate during switching vs. energy charging external wires and receiver pins.' },
              { term: 'Static vs. dynamic IR drop', meaning: 'Average DC voltage sag across the power grid vs. sharp transient voltage droop during simultaneous clock-edge switching.' },
              { term: 'SAIF / VCD', meaning: 'Standard activity files recording average toggle rates (SAIF) or exact timestamped waveforms (VCD) from realistic workloads.' },
              { term: 'Vectorless analysis', meaning: 'Estimating power and worst-case dynamic IR drop from statistical switching assumptions when real workload traces are unavailable.' },
              { term: 'Decap cell', said: '"decoupling capacitor"', meaning: 'Filler cell containing a tiny capacitor between VDD and VSS that supplies instant local charge during switching spikes.' },
              { term: 'DVFS', said: '"dynamic voltage & frequency scaling"', meaning: 'Lowering VDD and clock frequency together during light workloads to exploit V^2 power savings.' },
              { term: 'PDN / rail analysis', meaning: 'Solving the resistor-capacitor mesh of power straps and vias to verify local VDD and ground bounce across the die.' },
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
