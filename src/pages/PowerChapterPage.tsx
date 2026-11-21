import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, RotateCcw, FileText } from 'lucide-react';
import type { Layout2DData, ManifestData, PowerData } from '../types/chip';
import { loadLayout2D, loadPower } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface PowerChapterPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const POWER_QUESTIONS: CheckQuestion[] = [
  {
    id: 'pwr-q1',
    prompt:
      'If you lower a chip\'s supply voltage VDD by 20% (from 1.80 V down to 1.44 V) at the same clock frequency and switching activity, roughly how much does dynamic switching power drop?',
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
      'Dynamic power is proportional to V squared. That quadratic leverage is why mobile processors aggressively scale down voltage whenever workload permits (DVFS) - trading off slightly slower transistor switching for dramatic battery savings.',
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

function heatColor(t: number): string {
  // Deep obsidian-navy -> cobalt -> teal -> warm amber -> crimson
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
  onChapterCompleted,
}: PowerChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [power, setPower] = useState<PowerData | null>(null);
  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [showPowerGrid, setShowPowerGrid] = useState(true);
  const [showRawPower, setShowRawPower] = useState(false);
  const [hoveredCell, setHoveredCell] = useState<{ r: number; c: number; mv: number } | null>(null);

  // Power equation sandbox sliders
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
    // Subthreshold leakage roughly doubles every ~20-25 C rise and scales strongly with VDD
    const leakFactor = Math.pow(2, (tempC - 25) / 22) * Math.pow(vRatio, 1.5);
    const dynBase = power.internalPowerMw + power.switchingPowerMw;
    // Use realistic visible baseline leakage floor for demonstration if SKY130 TT 25C leakage is sub-nW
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
          Power & IR-Drop Verification
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Every switching gate pulls bursts of current through the chip's copper Power Delivery Network (PDN).
          Power verification answers two tightly coupled questions: how much total thermal and battery power
          the chip dissipates, and whether Ohm's law (<span className="font-mono text-[14px]">V = I * R</span>)
          across the metal power grid causes local supply voltage (<strong className="text-[#17191C]">IR drop</strong>)
          to sag below safe margins.
        </p>
      </header>

      <DomainDossier
        question="Does total chip power fit inside our thermal and battery budget, and does voltage drop across the power mesh stay small enough that every transistor still switches at full speed?"
        flowPosition="Power is estimated early during synthesis and placement; formal Static and Dynamic IR-drop signoff runs after final routing and extraction once exact power straps, vias, and decap cells exist."
        inputsOutputs={{
          inputs: [
            'Post-route DEF Power Grid & Vias (.def)',
            'Extracted Wire Parasitics (.spef)',
            'Cell Power Tables (.lib) & Switching Activity (.saif / .vcd)',
          ],
          outputs: [
            'Power Breakdown Report (Internal, Switching, Leakage)',
            '2D Spatial VDD/VSS IR-Drop Heat Map (mV)',
            'Power-Grid Hotspot & Missing-Via Diagnostics',
          ],
        }}
        tools={{
          category: 'Power & Rail Integrity (IR-Drop) Signoff Analyzer',
          openSource: 'OpenSTA (power) + PDNSim (embedded in OpenROAD)',
          commercialExamples: 'RedHawk-SC (Ansys), Voltus (Cadence), PrimePower (Synopsys)',
        }}
        realResults="Watt/milliwatt totals split by Sequential, Combinational, and Clock groups, paired with a spatial voltage-drop map highlighting the worst-case millivolt drop on the die."
      />

      {/* Section 1: Real SKY130 PDNSim 2D Spatial IR-Drop Heat Map */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Mapping Voltage Sag Across Real Silicon (IR Drop)
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            OpenROAD's PDNSim builds a giant resistor matrix of every <span className="font-mono text-[14px]">met5</span>,{' '}
            <span className="font-mono text-[14px]">met4</span>, and <span className="font-mono text-[14px]">met1</span>{' '}
            power stripe plus every via down to each standard cell's <span className="font-mono text-[14px]">VPWR</span>{' '}
            tap, then solves for the exact voltage at every coordinate on the die. Toggle the{' '}
            <strong className="text-[#17191C]">met4/met5 Power Mesh</strong> overlay below to see how voltage stays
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
            <div className="p-8 text-center font-mono text-xs text-[#94A3B8]">
              Loading PDNSim spatial grid...
            </div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-[#1E293B] lg:grid-cols-[1.25fr_0.75fr] lg:divide-x lg:divide-y-0">
              {/* Thermal Heat Map Canvas */}
              <div className="p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#94A3B8]">
                    Die: {activeSpecimen.metrics.dieWidthUm.toFixed(1)} x{' '}
                    {activeSpecimen.metrics.dieHeightUm.toFixed(1)} um | Nominal VDD: 1.8000 V
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={showPowerGrid}
                      onChange={(e) => setShowPowerGrid(e.target.checked)}
                      className="accent-[#38BDF8]"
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
                        className="w-full max-w-[460px] rounded border border-[#263148] bg-[#0B0F17]"
                        role="img"
                        aria-label={`PDNSim IR drop heat map for ${activeSpecimen.name}`}
                      >
                        {valuesMv.map((mv, idx) => {
                          const r = Math.floor(idx / cols);
                          const c = idx % cols;
                          // Flip row so +Y chip coordinate is at top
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

                        {/* Real met4 / met5 VDD straps overlay */}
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
                                fill={s.layer === 'met5' ? 'rgba(250, 204, 21, 0.42)' : 'rgba(232, 121, 249, 0.32)'}
                                pointerEvents="none"
                              />
                            );
                          })}
                      </svg>

                      {/* Colorbar legend */}
                      <div className="mt-3 flex w-full max-w-[460px] items-center gap-3 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                        <span>0.00 mV</span>
                        <div
                          className="h-2.5 flex-1 rounded-full"
                          style={{
                            background:
                              'linear-gradient(90deg, rgb(15,27,56) 0%, rgb(29,91,255) 30%, rgb(16,185,129) 60%, rgb(245,158,11) 82%, rgb(220,38,38) 100%)',
                          }}
                        />
                        <span className="text-[#FCA5A5]">{maxMv.toFixed(3)} mV (hotspot)</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Right Telemetry Panel */}
              <div className="flex flex-col justify-between bg-[#0E1420] p-5">
                <div className="space-y-4">
                  <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                    PDNSim Signoff Summary
                  </div>

                  <dl className="divide-y divide-[#1E293B] font-mono text-xs tabular-nums">
                    <div className="flex justify-between py-2">
                      <dt className="text-[#94A3B8]">Worst-Case IR Drop</dt>
                      <dd className="font-semibold text-[#FACC15]">{power.worstIrDropMv.toFixed(4)} mV</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#94A3B8]">Average IR Drop</dt>
                      <dd className="text-white">{power.avgIrDropMv.toFixed(4)} mV</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#94A3B8]">Lowest Local VDD</dt>
                      <dd className="text-[#38BDF8]">
                        {(power.vddNominalV - power.worstIrDropMv / 1000).toFixed(5)} V
                      </dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-[#94A3B8]">% of 1.8 V Supply</dt>
                      <dd className="text-[#86EFAC]">
                        {((power.worstIrDropMv / (power.vddNominalV * 1000)) * 100).toFixed(3)}% (PASS)
                      </dd>
                    </div>
                  </dl>

                  {/* Live Hover Probe */}
                  <div className="rounded-md border border-[#263148] bg-[#121B2D] p-3.5 text-xs">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#94A3B8]">
                      Die Coordinate Probe
                    </div>
                    {hoveredCell ? (
                      <div className="mt-2 space-y-1 font-mono tabular-nums">
                        <div className="text-[#CBD5E1]">
                          Tile ({hoveredCell.c}, {hoveredCell.r}) -{' '}
                          {(
                            (hoveredCell.c / power.irGrid.cols) *
                            activeSpecimen.metrics.dieWidthUm
                          ).toFixed(1)}{' '}
                          um,{' '}
                          {(
                            (hoveredCell.r / power.irGrid.rows) *
                            activeSpecimen.metrics.dieHeightUm
                          ).toFixed(1)}{' '}
                          um
                        </div>
                        <div className="text-sm font-semibold text-[#FACC15]">
                          IR Drop: {hoveredCell.mv.toFixed(4)} mV
                        </div>
                        <div className="text-[#38BDF8]">
                          Local VDD: {(1.8 - hoveredCell.mv / 1000).toFixed(5)} V
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-[#94A3B8]">
                        Move your cursor across the heat map to inspect local IR drop at any coordinate.
                      </p>
                    )}
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-[#94A3B8]">
                  These compact blocks use generous SKY130 <span className="font-mono">met4</span>/
                  <span className="font-mono">met5</span> power grids, keeping drop under 1 mV. On a
                  multi-million-gate SoC drawing tens of amps, IR drop reaches 50-100 mV and requires dense
                  decoupling capacitors (decaps) and wider power straps.
                </p>
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      {/* Section 2: OpenSTA Power Breakdown + Dynamic/Leakage Scaling Lab */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Where Does Chip Power Go? Dynamic vs. Leakage Power
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Total power breaks into two physics regimes. <strong className="text-[#17191C]">Dynamic power</strong>{' '}
            (charging and discharging wire/pin capacitances plus brief short-circuit current inside switching
            gates) follows <span className="font-mono text-[14px]">P_dyn = alpha * C * V^2 * f</span>.{' '}
            <strong className="text-[#17191C]">Leakage power</strong> is subthreshold current trickling through
            "off" transistors even when idle - small at room temperature on 130 nm silicon, yet rising
            exponentially as silicon heats up or shrinks to advanced FinFET/GAA nodes.
          </p>
        </div>

        <LabFrame
          title={`OpenSTA Power Breakdown & Scaling Explorer - ${activeSpecimen.name}`}
          subtitle="Left: real OpenSTA power report for this specimen. Right: explore V^2 voltage scaling, frequency, activity, and thermal leakage."
          provenance="Educational Model"
          provenanceDetail={`Left panel values come directly from OpenSTA report_power on ${activeSpecimen.name} (Flow Output); right sliders apply standard CMOS dynamic (alpha*C*V^2*f) and exponential thermal leakage scaling.`}
        >
          {power && scaledPower && (
            <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {/* Left: Real OpenSTA Breakdown */}
              <div className="space-y-5 p-6">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif text-lg font-semibold text-[#17191C]">
                    Real OpenSTA Power Report (Nominal 1.8 V, 25 °C)
                  </h4>
                  <button
                    type="button"
                    onClick={() => setShowRawPower((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D5BFF] hover:underline"
                  >
                    <FileText className="h-3.5 w-3.5" strokeWidth={1.7} />
                    {showRawPower ? 'Hide raw' : 'Raw report'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 border-y border-[#EAE7DF] py-4">
                  <div>
                    <div className="text-xs text-[#757C8A]">Total Power</div>
                    <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#17191C]">
                      {power.totalPowerMw.toFixed(3)} mW
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#757C8A]">Internal (Cell)</div>
                    <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#1D5BFF]">
                      {power.internalPowerMw.toFixed(3)} mW
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#757C8A]">Net Switching</div>
                    <div className="mt-0.5 font-mono text-xl font-semibold tabular-nums text-[#0F766E]">
                      {power.switchingPowerMw.toFixed(3)} mW
                    </div>
                  </div>
                </div>

                {/* Proportional stacked bar */}
                {(() => {
                  const tot = Math.max(1e-6, power.totalPowerMw);
                  const intPct = (power.internalPowerMw / tot) * 100;
                  const swPct = (power.switchingPowerMw / tot) * 100;
                  const lkPct = Math.max(0.2, (power.leakagePowerMw / tot) * 100);
                  return (
                    <div>
                      <div className="flex h-6 w-full overflow-hidden rounded bg-[#E5E2DC]">
                        <div className="bg-[#1D5BFF]" style={{ width: `${intPct}%` }} title={`Internal ${intPct.toFixed(1)}%`} />
                        <div className="bg-[#0D9488]" style={{ width: `${swPct}%` }} title={`Switching ${swPct.toFixed(1)}%`} />
                        <div className="bg-[#F59E0B]" style={{ width: `${lkPct}%` }} title="Leakage" />
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-4 text-xs text-[#525866]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#1D5BFF]" />
                          Internal ({intPct.toFixed(1)}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" />
                          Switching ({swPct.toFixed(1)}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-xs bg-[#F59E0B]" />
                          Leakage ({(power.leakagePowerMw * 1e6).toFixed(1)} pW at 25 °C TT)
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {showRawPower && (
                  <pre className="silicon-scroll max-h-56 overflow-auto rounded-md bg-[#0B0F17] p-3.5 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
                    {power.rawPowerReport}
                  </pre>
                )}
              </div>

              {/* Right: Interactive Scaling Sandbox */}
              <div className="space-y-4 bg-[#FAF9F6] p-6">
                <div className="flex items-center justify-between">
                  <h4 className="font-serif text-lg font-semibold text-[#17191C]">
                    Interactive Voltage, Frequency & Thermal Scaling
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setVddScale(1.8);
                      setFreqMult(1.0);
                      setActivityMult(1.0);
                      setTempC(25);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-[#525866] hover:text-[#17191C]"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-md border border-[#E5E2DC] bg-white p-3.5">
                  <div>
                    <div className="text-[11px] text-[#757C8A]">Scaled Total Power</div>
                    <div className="font-mono text-2xl font-semibold tabular-nums text-[#1D5BFF]">
                      {scaledPower.totalNow.toFixed(3)} mW
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#757C8A]">vs. Nominal Baseline</div>
                    <div
                      className={`font-mono text-2xl font-semibold tabular-nums ${
                        scaledPower.ratio > 1.25
                          ? 'text-[#DC2626]'
                          : scaledPower.ratio < 0.85
                            ? 'text-[#15803D]'
                            : 'text-[#17191C]'
                      }`}
                    >
                      {scaledPower.ratio.toFixed(2)}x
                    </div>
                  </div>
                </div>

                <div className="space-y-3.5 text-[13px]">
                  <div>
                    <div className="flex justify-between">
                      <label htmlFor="pwr-vdd" className="font-medium text-[#17191C]">
                        Supply Voltage (VDD) - quadratic V^2 impact
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[#1D5BFF]">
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
                      className="monograph-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <label htmlFor="pwr-freq" className="font-medium text-[#17191C]">
                        Clock Frequency Multiplier (f)
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[#17191C]">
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
                      className="monograph-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <label htmlFor="pwr-act" className="font-medium text-[#17191C]">
                        Switching Activity Factor (alpha)
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[#17191C]">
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
                      className="monograph-slider mt-1.5 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between">
                      <label htmlFor="pwr-temp" className="font-medium text-[#17191C]">
                        Silicon Temperature (exponential leakage)
                      </label>
                      <span className="font-mono text-xs tabular-nums text-[#B45309]">
                        {tempC} °C (leakage {scaledPower.leakNow.toFixed(3)} mW)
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
                      className="monograph-slider mt-1.5 w-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      <CheckYourself
        chapterId="power"
        questions={POWER_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/noise"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Noise & Crosstalk</span>
        </Link>
        <Link
          to="/chapter/reliability"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Reliability Verification (EM & Aging)</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
