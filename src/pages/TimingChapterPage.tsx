import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileText, MapPin } from 'lucide-react';
import type { Layout2DData, ManifestData, TimingData } from '../types/chip';
import { loadLayout2D, loadTiming } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { TimingPathSchematic } from '../components/TimingPathSchematic';
import { SetupHoldSandbox } from '../components/SetupHoldSandbox';
import { SiliconViewport2D } from '../components/SiliconViewport2D';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface TimingChapterPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const TIMING_QUESTIONS: CheckQuestion[] = [
  {
    id: 'sta-q1',
    prompt:
      'After fabrication, a chip comes back from the foundry with a -0.18 ns setup violation on a 500 MHz path and a -0.05 ns hold violation on a short shift register. Can you make the silicon run cleanly in the lab by slowing the clock down to 100 MHz?',
    options: [
      { id: 'a', label: 'Yes - slowing down the clock fixes both setup and hold failures.' },
      {
        id: 'b',
        label: 'No - slowing the clock rescues the setup failure, but the hold failure remains broken at any clock frequency.',
      },
      { id: 'c', label: 'No - slowing the clock fixes hold failures, not setup failures.' },
    ],
    correctId: 'b',
    explanation:
      'Setup checks span one full clock period (from edge N to edge N+1), so widening the clock period adds direct setup margin. Hold checks happen on the very same clock edge (edge N launches new data while edge N captures old data), so the clock period cancels out completely - hold violations are fatal in silicon and must be fixed before tapeout.',
  },
  {
    id: 'sta-q2',
    prompt:
      'Suppose clock tree routing causes the clock edge to arrive +0.15 ns later at the capturing flip-flop than at the launching flip-flop (positive clock skew). How does that shift affect setup slack and hold slack?',
    options: [
      { id: 'a', label: 'Helps setup slack (+0.15 ns) and hurts hold slack (-0.15 ns).' },
      { id: 'b', label: 'Hurts setup slack (-0.15 ns) and helps hold slack (+0.15 ns).' },
      { id: 'c', label: 'Improves both setup and hold slack equally.' },
    ],
    correctId: 'a',
    explanation:
      'A later capture clock gives launching data an extra +0.15 ns before the capture edge arrives (helping setup), but it also keeps the capture flip-flop open 0.15 ns longer after launch, making it easier for a fast path to overwrite the old value (hurting hold).',
  },
];

export function TimingChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  onChapterCompleted,
}: TimingChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [timing, setTiming] = useState<TimingData | null>(null);
  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [pathMode, setPathMode] = useState<'setup' | 'hold'>('setup');
  const [selectedPathIdx, setSelectedPathIdx] = useState(0);
  const [showRawReport, setShowRawReport] = useState(false);
  const [hoveredLibCell, setHoveredLibCell] = useState<{ r: number; c: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setSelectedPathIdx(0);
    Promise.all([loadTiming(activeSpecimen.id), loadLayout2D(activeSpecimen.id)]).then(
      ([t, l]) => {
        if (!cancelled) {
          setTiming(t);
          setLayout(l);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const activePaths = useMemo(() => {
    if (!timing) return [];
    return pathMode === 'setup' ? timing.setupPaths : timing.holdPaths;
  }, [pathMode, timing]);

  const activePath = activePaths[selectedPathIdx] ?? activePaths[0] ?? null;

  const defaultLayerVisibility = useMemo(() => {
    const map: Record<string, boolean> = {};
    if (!layout) return map;
    for (const l of layout.layers) {
      map[l.id] = l.id.startsWith('met');
    }
    return map;
  }, [layout]);

  const maxHistCount = useMemo(() => {
    if (!timing) return 1;
    return Math.max(1, ...timing.slackHistogram.map((b) => b.count));
  }, [timing]);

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

      {/* Editorial Header */}
      <header className="max-w-3xl">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#17191C] sm:text-[42px] sm:leading-[1.14]">
          Timing Verification (Static Timing Analysis)
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Transistors and copper wires do not switch instantaneously. Static Timing Analysis (STA) checks
          every possible signal path between flip-flops mathematically - without running simulation test
          vectors - to prove that every bit arrives before the next clock edge (setup) and never races ahead
          so quickly that it corrupts the previous cycle (hold).
        </p>
      </header>

      {/* Consistent 5-field Domain Dossier */}
      <DomainDossier
        question="At our target clock frequency and across temperature and voltage extremes, does every signal arrive neither too late (setup) nor too early (hold)?"
        flowPosition="Runs in fast approximate mode inside synthesis, placement, and routing to guide optimization; runs as a formal golden Signoff Domain after Parasitic Extraction produces the final SPEF network."
        inputsOutputs={{
          inputs: [
            'Post-route Gate Netlist (.v)',
            'Extracted Parasitics (.spef)',
            'Timing Constraints (.sdc)',
            'Standard-Cell Timing Libraries (.lib)',
          ],
          outputs: [
            'Setup & Hold Path Reports (.rpt)',
            'Worst & Total Negative Slack (WNS / TNS)',
            'Slew & Max-Capacitance Violation Lists',
          ],
        }}
        tools={{
          category: 'Static Timing Analyzer',
          openSource: 'OpenSTA (embedded in OpenROAD)',
          commercialExamples: 'PrimeTime (Synopsys), Tempus (Cadence)',
        }}
        realResults="A ranked list of register-to-register timing paths showing each cell and wire's incremental delay, cumulative arrival time, launch and capture clock latency, clock skew, and final slack in nanoseconds (MET if >= 0, VIOLATED if < 0)."
      />

      {/* Section 1: Anatomy of a Synchronous Timing Path */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Anatomy of a Register-to-Register Timing Path
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Think of a synchronous digital chip as a relay race coordinated by a shared metronome (the clock).
            On a rising clock edge, a <strong className="text-[#17191C]">launch flip-flop</strong> releases a new bit onto its
            output pin (<span className="font-mono text-[14px]">Q</span>). That electrical transition propagates through a chain of combinational
            logic gates (adders, multiplexers, NAND/NOR gates) and resistive-capacitive metal wires before
            arriving at the data input (<span className="font-mono text-[14px]">D</span>) of a <strong className="text-[#17191C]">capture flip-flop</strong>.
          </p>
          <p className="mt-3 text-[16px] text-[#525866]">
            Inspect real OpenSTA paths below across all three SKY130 specimens. Notice how the{' '}
            <strong className="text-[#17191C]">Micro-Circuit</strong> clearly separates its slow 4-stage carry-chain
            setup path from its zero-gate direct shift hold path, while the{' '}
            <strong className="text-[#17191C]">Reference Block</strong> and{' '}
            <strong className="text-[#17191C]">Core Block</strong> exhibit much deeper logic cones and larger clock trees.
          </p>
        </div>

        {/* Lab Frame 1: Real OpenSTA Path Explorer + Physical Path Location */}
        <LabFrame
          title="OpenSTA Timing Path Explorer"
          subtitle="Real register-to-register paths extracted from SKY130 post-route netlists and OpenRCX SPEF parasitics."
          provenance="Flow Output"
          provenanceDetail={`Parsed directly from OpenSTA report_checks -format full_clock_expanded on ${activeSpecimen.name} (${manifest.pdk}, ${manifest.corner}) with extracted 6_final.spef.`}
          headerRight={
            <SpecimenPillSwitcher
              specimens={manifest.specimens}
              activeId={activeSpecimen.id}
              onChange={onChangeSpecimen}
            />
          }
        >
          {!timing ? (
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">
              Loading real OpenSTA timing paths...
            </div>
          ) : (
            <div>
              {/* Mode Toggle + Path Picker Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE7DF] bg-[#FAF9F6] px-5 py-3">
                <div className="inline-flex rounded-md border border-[#DFDCD4] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPathMode('setup');
                      setSelectedPathIdx(0);
                    }}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                      pathMode === 'setup'
                        ? 'bg-[#1D5BFF] text-white'
                        : 'text-[#525866] hover:text-[#17191C]'
                    }`}
                  >
                    Setup Paths (Max Delay)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPathMode('hold');
                      setSelectedPathIdx(0);
                    }}
                    className={`rounded px-3 py-1 text-xs font-medium transition-colors ${
                      pathMode === 'hold'
                        ? 'bg-[#1D5BFF] text-white'
                        : 'text-[#525866] hover:text-[#17191C]'
                    }`}
                  >
                    Hold Paths (Min Delay)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-[#525866]">
                    <span>Ranked path:</span>
                    <select
                      value={selectedPathIdx}
                      onChange={(e) => setSelectedPathIdx(Number(e.target.value))}
                      className="max-w-[320px] rounded border border-[#DFDCD4] bg-white px-2.5 py-1 font-mono text-xs text-[#17191C]"
                    >
                      {activePaths.map((p, idx) => (
                        <option key={p.id} value={idx}>
                          #{idx + 1}: {p.startpoint.slice(0, 18)} -&gt; {p.endpoint.slice(0, 18)} ({p.slackNs >= 0 ? '+' : ''}
                          {p.slackNs.toFixed(3)} ns)
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() => setShowRawReport((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#DFDCD4] bg-white px-2.5 py-1 text-xs font-medium text-[#17191C] hover:border-[#9CA3AF]"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#525866]" strokeWidth={1.7} />
                    <span>{showRawReport ? 'Hide Raw OpenSTA' : 'Raw OpenSTA Report'}</span>
                  </button>
                </div>
              </div>

              {activePath && (
                <>
                  {/* Key path numeric summary strip */}
                  <div className="grid grid-cols-2 gap-4 border-b border-[#EAE7DF] bg-white px-5 py-3.5 sm:grid-cols-6">
                    <div>
                      <div className="text-[11px] text-[#757C8A]">Clock Period</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#17191C]">
                        {activePath.clockPeriodNs.toFixed(2)} ns
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#757C8A]">Data Arrival</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#1D5BFF]">
                        {activePath.dataArrivalNs.toFixed(4)} ns
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#757C8A]">Required Time</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#17191C]">
                        {activePath.dataRequiredNs.toFixed(4)} ns
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#757C8A]">Clock Skew</div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#17191C]">
                        {activePath.clockSkewNs >= 0 ? '+' : ''}
                        {activePath.clockSkewNs.toFixed(4)} ns
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#757C8A]">
                        Library {pathMode === 'setup' ? 'Setup' : 'Hold'}
                      </div>
                      <div className="font-mono text-sm font-semibold tabular-nums text-[#525866]">
                        {activePath.libraryConstraintNs.toFixed(4)} ns
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#757C8A]">Path Slack</div>
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          activePath.slackNs >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                        }`}
                      >
                        {activePath.slackNs >= 0 ? '+' : ''}
                        {activePath.slackNs.toFixed(4)} ns
                      </div>
                    </div>
                  </div>

                  {/* Schematic + Waveform */}
                  <TimingPathSchematic path={activePath} />

                  {/* Physical Silicon Path Location Preview */}
                  {layout && (
                    <div className="border-t border-[#EAE7DF] bg-[#0F1521]">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] px-5 py-2.5 text-xs text-[#CBD5E1]">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 text-[#38BDF8]" strokeWidth={1.7} />
                          <span className="font-medium text-white">
                            Physical route of this timing path across {activeSpecimen.name}
                          </span>
                          <span className="text-[#94A3B8]">
                            (yellow: launch FF, cyan: logic gates, green: capture FF)
                          </span>
                        </div>
                        <Link
                          to="/explorer"
                          className="font-mono text-[11px] text-[#38BDF8] hover:underline"
                        >
                          Inspect full chip in 2D / 3D -&gt;
                        </Link>
                      </div>
                      <SiliconViewport2D
                        layout={layout}
                        visibleLayers={defaultLayerVisibility}
                        stageView="route"
                        selectedNetId={null}
                        selectedCellId={null}
                        onSelectNet={() => {}}
                        onSelectCell={() => {}}
                        highlightPath={activePath}
                        heightClass="h-[300px]"
                      />
                    </div>
                  )}

                  {/* Raw unmodified OpenSTA report toggle */}
                  {showRawReport && (
                    <div className="border-t border-[#EAE7DF] bg-[#0B0F17] p-4">
                      <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                        Unmodified OpenSTA report_checks output
                      </div>
                      <pre className="silicon-scroll max-h-80 overflow-auto font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                        {pathMode === 'setup' ? timing.rawReportSetup : timing.rawReportHold}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </LabFrame>
      </section>

      {/* Section 2: Interactive Setup & Hold Sandbox */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Setup vs. Hold: The Core Signoff Tug-of-War
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Timing closure is a balancing act because every physical fix you apply to help a slow path can
            accidentally hurt a fast path. <strong className="text-[#17191C]">Setup</strong> compares a slow signal
            against the <em>next</em> clock edge (<span className="font-mono text-[14px]">T_clk</span>).{' '}
            <strong className="text-[#17191C]">Hold</strong> compares a fast signal against the <em>same</em> clock
            edge - ensuring new data does not overwrite the capturing flip-flop before its hold window closes.
          </p>
          <p className="mt-3 text-[16px] text-[#525866]">
            Experiment with the four real timing levers below, initialized from{' '}
            <strong className="text-[#17191C]">{activeSpecimen.name}</strong>'s actual SKY130 delays.
          </p>
        </div>

        <LabFrame
          title="Interactive Setup & Hold Timing Sandbox"
          subtitle="Adjust clock period, clock skew, gate drive strength, and delay buffers to see setup and hold slack respond live."
          provenance="Educational Model"
          provenanceDetail={`Interactive STA equations initialized from real SKY130 OpenSTA path delays on ${activeSpecimen.name}. Gate upsizing and hold-buffer increments model standard ECO timing fixes.`}
        >
          {timing ? (
            <SetupHoldSandbox timing={timing} />
          ) : (
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">Loading sandbox...</div>
          )}
        </LabFrame>
      </section>

      {/* Section 3: SDC Constraints & Liberty NLDM Tables */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Where Do STA Numbers Come From? SDC & Liberty (.lib)
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            OpenSTA cannot invent your target speed or your transistor physics. You supply the rules in a{' '}
            <strong className="text-[#17191C]">Synopsys Design Constraints (SDC)</strong> file, and the foundry supplies
            pre-characterized delay lookup tables for every standard cell in a{' '}
            <strong className="text-[#17191C]">Liberty (.lib)</strong> file. For any gate, OpenSTA looks up two inputs -
            how sharp the incoming edge is (<strong className="text-[#17191C]">input slew</strong>) and how much
            wire-plus-pin capacitance sits on its output (<strong className="text-[#17191C]">output load</strong>) -
            and bilinearly interpolates the exact gate delay.
          </p>
        </div>

        <LabFrame
          title="Real SKY130 SDC Constraints & Liberty NLDM Lookup Table"
          subtitle="Left: actual constraints governing this specimen. Right: actual 2D delay table from sky130_fd_sc_hd__tt_025C_1v80.lib."
          provenance="Flow Output"
          provenanceDetail={`SDC lines read directly from ${activeSpecimen.designName}'s 6_final.sdc; 2D delay table extracted from SkyWater sky130_fd_sc_hd__tt_025C_1v80.lib.`}
        >
          {timing && (
            <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
              {/* Left: Annotated real SDC */}
              <div className="p-5">
                <div className="mb-3 flex items-baseline justify-between">
                  <h4 className="font-serif text-[17px] font-semibold text-[#17191C]">
                    Annotated SDC ({activeSpecimen.designName}/6_final.sdc)
                  </h4>
                  <span className="font-mono text-[11px] text-[#757C8A]">
                    {timing.clockName} @ {timing.clockPeriodNs} ns
                  </span>
                </div>

                <div className="max-h-[380px] divide-y divide-[#EFECE6] overflow-y-auto rounded-md border border-[#E5E2DC] bg-[#FAF9F6]">
                  {timing.sdcLines.map((item, idx) => (
                    <div key={idx} className="px-3.5 py-2.5">
                      <code className="block break-all font-mono text-[11.5px] font-medium text-[#1D5BFF]">
                        {item.line}
                      </code>
                      <p className="mt-1 text-[12.5px] leading-snug text-[#525866]">
                        {item.explanation}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Interactive Liberty NLDM 2D Table */}
              <div className="p-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h4 className="font-serif text-[17px] font-semibold text-[#17191C]">
                    Liberty Delay Table: {timing.libertySample.cellName.replace('sky130_fd_sc_hd__', '')}
                  </h4>
                  <span className="font-mono text-[11px] text-[#757C8A]">
                    pin {timing.libertySample.relatedPin} -&gt; {timing.libertySample.pinName} (cell_rise, ns)
                  </span>
                </div>

                <p className="mb-3 text-[13px] text-[#525866]">
                  Hover any cell in this real SKY130 table: rows are <strong>input slew (ns)</strong>, columns are{' '}
                  <strong>output load capacitance (pF)</strong>, and values are gate propagation delay in nanoseconds.
                </p>

                <div className="overflow-x-auto rounded-md border border-[#E5E2DC]">
                  <table className="w-full border-collapse text-right font-mono text-[11.5px] tabular-nums">
                    <thead>
                      <tr className="border-b border-[#E5E2DC] bg-[#FAF9F6] text-[#525866]">
                        <th className="px-2.5 py-2 text-left font-medium">Slew \ Cap</th>
                        {timing.libertySample.outputCapsPf.map((cap, ci) => (
                          <th
                            key={ci}
                            className={`px-2.5 py-2 font-medium ${
                              hoveredLibCell?.c === ci ? 'bg-[#EDF2FF] text-[#1D5BFF]' : ''
                            }`}
                          >
                            {cap.toFixed(3)} pF
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE6]">
                      {timing.libertySample.delaysNs.map((row, ri) => {
                        const maxD =
                          timing.libertySample.delaysNs[timing.libertySample.delaysNs.length - 1]?.[
                            row.length - 1
                          ] || 1;
                        return (
                          <tr key={ri}>
                            <td
                              className={`border-r border-[#E5E2DC] bg-[#FAF9F6] px-2.5 py-2 text-left font-medium text-[#525866] ${
                                hoveredLibCell?.r === ri ? 'bg-[#EDF2FF] text-[#1D5BFF]' : ''
                              }`}
                            >
                              {timing.libertySample.inputSlewsNs[ri]?.toFixed(2)} ns
                            </td>
                            {row.map((val, ci) => {
                              const intensity = Math.min(1, val / maxD);
                              const active = hoveredLibCell?.r === ri && hoveredLibCell?.c === ci;
                              return (
                                <td
                                  key={ci}
                                  onMouseEnter={() => setHoveredLibCell({ r: ri, c: ci })}
                                  onMouseLeave={() => setHoveredLibCell(null)}
                                  style={{
                                    backgroundColor: active
                                      ? '#1D5BFF'
                                      : `rgba(29, 91, 255, ${(0.04 + intensity * 0.22).toFixed(2)})`,
                                  }}
                                  className={`cursor-default px-2.5 py-2 transition-colors ${
                                    active ? 'font-semibold text-white' : 'text-[#17191C]'
                                  }`}
                                >
                                  {val.toFixed(4)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-3 min-h-[38px] rounded border border-[#EAE7DF] bg-[#FAF9F6] px-3 py-2 text-xs text-[#525866]">
                  {hoveredLibCell ? (
                    <span>
                      At input slew{' '}
                      <strong className="font-mono text-[#17191C]">
                        {timing.libertySample.inputSlewsNs[hoveredLibCell.r]?.toFixed(2)} ns
                      </strong>{' '}
                      and output load{' '}
                      <strong className="font-mono text-[#17191C]">
                        {(timing.libertySample.outputCapsPf[hoveredLibCell.c] * 1000).toFixed(1)} fF
                      </strong>
                      , a rising transition takes{' '}
                      <strong className="font-mono text-[#1D5BFF]">
                        {timing.libertySample.delaysNs[hoveredLibCell.r]?.[hoveredLibCell.c]?.toFixed(4)} ns
                      </strong>{' '}
                      through this NAND2 gate.
                    </span>
                  ) : (
                    <span>
                      Notice how moving right (larger wire capacitance) or down (slower input slew) increases cell delay sharply.
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      {/* Section 4: Full-Chip Slack Health (WNS, TNS, Histogram) */}
      <section className="mt-16">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Reading Chip-Wide Health: WNS, TNS & Slack Distribution
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            A real chip can contain millions of endpoints. Signoff engineers summarize timing health using two
            headline numbers: <strong className="text-[#17191C]">Worst Negative Slack (WNS)</strong> - the single
            most failing endpoint on the chip - and <strong className="text-[#17191C]">Total Negative Slack (TNS)</strong>{' '}
            - the sum of all failing endpoints' negative slacks. A high WNS with tiny TNS means one isolated bug
            to fix; a massive TNS means the entire block is overloaded or over-constrained.
          </p>
        </div>

        {timing && timing.slackHistogram.length > 0 && (
          <LabFrame
            title={`Endpoint Setup Slack Histogram - ${activeSpecimen.name}`}
            subtitle="Distribution of setup slacks across all timed register endpoints in OpenSTA."
            provenance="Flow Output"
            provenanceDetail={`Binned directly from OpenSTA report_checks -path_delay max -format summary across endpoints of ${activeSpecimen.name}.`}
          >
            <div className="p-6">
              <div className="mb-6 grid grid-cols-2 gap-4 border-b border-[#EAE7DF] pb-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[#757C8A]">Worst Setup Slack</div>
                  <div
                    className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                      timing.wnsSetupNs >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {timing.wnsSetupNs >= 0 ? '+' : ''}
                    {timing.wnsSetupNs.toFixed(4)} ns
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#757C8A]">Setup TNS</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#17191C]">
                    {timing.tnsSetupNs.toFixed(4)} ns
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#757C8A]">Worst Hold Slack</div>
                  <div
                    className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                      timing.wnsHoldNs >= 0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {timing.wnsHoldNs >= 0 ? '+' : ''}
                    {timing.wnsHoldNs.toFixed(4)} ns
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#757C8A]">PVT Signoff Corner</div>
                  <div className="mt-0.5 font-mono text-xs font-medium text-[#525866]">
                    {timing.corner}
                  </div>
                </div>
              </div>

              <div className="flex h-44 items-end gap-2">
                {timing.slackHistogram.map((bin, idx) => {
                  const pct = Math.max(4, Math.round((bin.count / maxHistCount) * 100));
                  const failing = bin.maxNs <= 0;
                  return (
                    <div key={idx} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                      <span className="font-mono text-[10.5px] tabular-nums text-[#525866]">
                        {bin.count > 0 ? bin.count : ''}
                      </span>
                      <div
                        className={`w-full rounded-t transition-all ${
                          failing ? 'bg-[#DC2626]' : 'bg-[#1D5BFF]/85'
                        }`}
                        style={{ height: bin.count > 0 ? `${pct}%` : '2px', opacity: bin.count > 0 ? 1 : 0.2 }}
                        title={`${bin.label} ns: ${bin.count} endpoints`}
                      />
                      <span className="font-mono text-[9.5px] tabular-nums text-[#757C8A]">
                        {bin.minNs.toFixed(1)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 text-center font-mono text-[11px] text-[#757C8A]">
                Setup Slack Bin Lower Bound (ns) - further right means more timing margin
              </div>
            </div>
          </LabFrame>
        )}
      </section>

      {/* Check Yourself Micro-Challenges */}
      <CheckYourself
        chapterId="timing"
        questions={TIMING_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      {/* Footer Next Chapter Link */}
      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]">
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Lifecycle Map</span>
        </Link>
        <Link
          to="/chapter/extraction"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Parasitic Extraction</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
