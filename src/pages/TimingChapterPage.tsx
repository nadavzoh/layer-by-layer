import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, MapPin } from 'lucide-react';
import type { Layout2DData, ManifestData, TimingData } from '../types/chip';
import { loadLayout2D, loadTiming } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { TimingPathSchematic } from '../components/TimingPathSchematic';
import { SetupHoldSandbox } from '../components/SetupHoldSandbox';
import { SiliconViewport2D } from '../components/SiliconViewport2D';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface TimingChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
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
      'A later capture clock gives launching data an extra +0.15 ns before the capture edge arrives (helping setup), but the capture flip-flop also samples 0.15 ns later, which gives a fast path 0.15 ns more time to overwrite the value it was meant to capture (hurting hold).',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'sta-q1': 'setup-hold',
  'sta-q2': 'setup-hold',
};

export function TimingChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  pageSlug,
  completedChapters,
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

  const { topic, page, isFirst } = findTopicPage('timing', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = TIMING_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Transistors and wires do not switch instantaneously. Static Timing Analysis (STA) checks
            every possible signal path between flip-flops mathematically - without running simulation test
            vectors - to prove that every bit arrives before the next clock edge (setup) and never races ahead
            so quickly that it corrupts the previous cycle (hold).
          </p>
        ) : undefined
      }
    >

      {isFirst && (
        <DomainDossier
          question="At the target clock frequency, and at every process, voltage, and temperature (PVT) corner the chip must work in, does every signal arrive neither too late (setup) nor too early (hold)?"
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
      )}

      {/* Section 1: Anatomy of a Synchronous Timing Path */}
      {page.slug === 'paths' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              A synchronous chip works in steps, and the clock marks the steps. A flip-flop, also called a
              register, is a one-bit memory that copies its data input to its output on each rising clock edge.
              On that edge, a <strong className="text-ds-ink">launch flip-flop</strong> releases a new bit onto its
              output pin (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">Q</code>). That electrical transition propagates through a chain of combinational
              logic gates (adders, multiplexers, NAND/NOR gates) and resistive-capacitive metal wires before
              arriving at the data input (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">D</code>) of a <strong className="text-ds-ink">capture flip-flop</strong>.
              The margin by which it arrives in time is the <strong className="text-ds-ink">slack</strong>: the
              time the signal was required by, minus the time it actually arrived. Negative slack is a violation.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              Inspect real OpenSTA paths below across all three SKY130 specimens. In the{' '}
              <strong className="text-ds-ink">Micro-Circuit</strong> the slowest path runs through a chain of
              adder cells, while the fastest goes straight from one flip-flop to the next with no gate in
              between. The <strong className="text-ds-ink">Reference Block</strong> and{' '}
              <strong className="text-ds-ink">Core Block</strong> have many more gates between flip-flops, and
              more clock buffers on the way to each one.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              Everything here was analyzed at one typical corner: typical transistors, 25 C, 1.80 V. A production
              signoff repeats the same analysis at slow and fast corners, each with its own Liberty file.
            </p>
          </div>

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
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">
                Loading real OpenSTA timing paths...
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
                  <div className="ds-segmented">
                    <button
                      type="button"
                      onClick={() => {
                        setPathMode('setup');
                        setSelectedPathIdx(0);
                      }}
                      className={`ds-segmented-item ${pathMode === 'setup' ? 'is-active' : ''}`}
                    >
                      Setup Paths (Max)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPathMode('hold');
                        setSelectedPathIdx(0);
                      }}
                      className={`ds-segmented-item ${pathMode === 'hold' ? 'is-active' : ''}`}
                    >
                      Hold Paths (Min)
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 font-ds-mono text-xs font-semibold text-ds-muted">
                      <span>Ranked path:</span>
                      <select
                        value={selectedPathIdx}
                        onChange={(e) => setSelectedPathIdx(Number(e.target.value))}
                        className="max-w-[320px] rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-semibold text-ds-ink"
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
                      className="ds-btn ds-btn-compact"
                    >
                      <FileText className="h-3.5 w-3.5" strokeWidth={1.9} />
                      <span>{showRawReport ? 'Hide Raw OpenSTA' : 'Raw OpenSTA Report'}</span>
                    </button>
                  </div>
                </div>

                {activePath && (
                  <>
                    <div className="grid grid-cols-2 gap-3 border-b-[1.5px] border-ds-line bg-ds-sheet p-5 sm:grid-cols-6">
                      <div className="ds-meter">
                        <div className="text-xs font-semibold text-ds-muted">Clock Period</div>
                        <div className="mt-1 text-sm font-bold text-ds-ink">
                          {activePath.clockPeriodNs.toFixed(2)} ns
                        </div>
                      </div>
                      <div className="ds-meter">
                        <div className="text-xs font-semibold text-ds-muted">Data Arrival</div>
                        <div className="mt-1 text-sm font-bold text-ds-sky-ink">
                          {activePath.dataArrivalNs.toFixed(4)} ns
                        </div>
                      </div>
                      <div className="ds-meter">
                        <div className="text-xs font-semibold text-ds-muted">Required Time</div>
                        <div className="mt-1 text-sm font-bold text-ds-ink">
                          {activePath.dataRequiredNs.toFixed(4)} ns
                        </div>
                      </div>
                      <div className="ds-meter">
                        <div className="text-xs font-semibold text-ds-muted">Clock Skew</div>
                        <div className="mt-1 text-sm font-bold text-ds-ink">
                          {activePath.clockSkewNs >= 0 ? '+' : ''}
                          {activePath.clockSkewNs.toFixed(4)} ns
                        </div>
                      </div>
                      <div className="ds-meter">
                        <div className="text-xs font-semibold text-ds-muted">
                          Lib {pathMode === 'setup' ? 'Setup' : 'Hold'}
                        </div>
                        <div className="mt-1 text-sm font-bold text-ds-ink">
                          {activePath.libraryConstraintNs.toFixed(4)} ns
                        </div>
                      </div>
                      <div
                        className={`ds-meter ${
                          activePath.slackNs >= 0 ? 'ds-meter-highlight' : 'border-ds-ink-line bg-ds-rose'
                        }`}
                      >
                        <div className="text-xs font-semibold text-ds-muted">Path Slack</div>
                        <div
                          className={`mt-1 text-sm font-bold ${
                            activePath.slackNs >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                          }`}
                        >
                          {activePath.slackNs >= 0 ? '+' : ''}
                          {activePath.slackNs.toFixed(4)} ns
                        </div>
                      </div>
                    </div>

                    <TimingPathSchematic path={activePath} />

                    {layout && (
                      <div className="border-t-[1.5px] border-ds-ink-line bg-ds-scope-panel">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ds-scope-border px-5 py-3 text-xs text-[#E2E8F0]">
                          <div className="flex flex-wrap items-center gap-2">
                            <MapPin className="h-4 w-4 text-ds-mint" strokeWidth={1.9} />
                            <span className="font-semibold text-white">
                              Physical route of this timing path across {activeSpecimen.name}
                            </span>
                            <span className="text-[#B8C4D8]">
                              (amber: launch FF, cyan: logic gates, mint: capture FF)
                            </span>
                          </div>
                          <Link
                            to="/explorer"
                            className="font-ds-mono text-xs font-bold text-ds-mint hover:underline"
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

                    {showRawReport && (
                      <div className="border-t border-ds-scope-border bg-ds-scope-bg p-5">
                        <div className="mb-2 font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                          Unmodified OpenSTA report_checks output
                        </div>
                        <pre className="silicon-scroll max-h-80 overflow-auto font-ds-mono text-xs leading-relaxed text-[#E2E8F0]">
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
      )}

      {/* Section 2: Interactive Setup & Hold Sandbox */}
      {page.slug === 'setup-hold' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Timing closure, the work of getting every path to pass, is a balancing act because every fix you apply to help a slow path can
              accidentally hurt a fast path. <strong className="text-ds-ink">Setup</strong> compares a slow signal
              against the <em>next</em> clock edge (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">T_clk</code>).{' '}
              <strong className="text-ds-ink">Hold</strong> compares a fast signal against the <em>same</em> clock
              edge - ensuring new data does not overwrite the capturing flip-flop before its hold window closes.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              Experiment with the four real timing levers below, initialized from{' '}
              <strong className="text-ds-ink">{activeSpecimen.name}</strong>&apos;s actual SKY130 delays.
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
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">Loading sandbox...</div>
            )}
          </LabFrame>
        </section>
      )}

      {/* Section 3: SDC Constraints & Liberty NLDM Tables */}
      {page.slug === 'constraints' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              OpenSTA cannot invent your target speed or your transistor physics. You supply the rules in a{' '}
              <strong className="text-ds-ink">Synopsys Design Constraints (SDC)</strong> file, and the foundry supplies
              pre-characterized delay lookup tables for every standard cell in a{' '}
              <strong className="text-ds-ink">Liberty (.lib)</strong> file. For any gate, OpenSTA looks up two inputs -
              how sharp the incoming edge is (<strong className="text-ds-ink">input slew</strong>) and how much
              wire-plus-pin capacitance sits on its output (<strong className="text-ds-ink">output load</strong>) -
              and interpolates between the four nearest table entries to estimate the gate delay.
            </p>
          </div>

          <LabFrame
            title="Real SKY130 SDC Constraints & Liberty Delay Table"
            subtitle="Left: actual constraints governing this specimen. Right: actual 2D delay table from sky130_fd_sc_hd__tt_025C_1v80.lib."
            provenance="Flow Output"
            provenanceDetail={`SDC lines read directly from ${activeSpecimen.designName}'s 6_final.sdc; 2D delay table extracted from SkyWater sky130_fd_sc_hd__tt_025C_1v80.lib.`}
          >
            {timing && (
              <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-2 lg:divide-x-[1.5px] lg:divide-y-0">
                <div className="p-5">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-ds-display text-[18px] font-bold text-ds-ink">
                      Annotated SDC ({activeSpecimen.designName}/6_final.sdc)
                    </h3>
                    <span className="font-ds-mono text-xs font-semibold text-ds-muted">
                      {timing.clockName} @ {timing.clockPeriodNs} ns
                    </span>
                  </div>

                  <div className="max-h-[380px] divide-y divide-ds-line overflow-y-auto rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft">
                    {timing.sdcLines.map((item, idx) => (
                      <div key={idx} className="px-4 py-3">
                        <code className="block break-all font-ds-mono text-xs font-bold text-ds-sky-ink">
                          {item.line}
                        </code>
                        <p className="mt-1 text-[13px] leading-snug text-ds-muted">
                          {item.explanation}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-ds-display text-[18px] font-bold text-ds-ink">
                      Liberty Delay Table: {timing.libertySample.cellName.replace('sky130_fd_sc_hd__', '')}
                    </h3>
                    <span className="font-ds-mono text-xs font-semibold text-ds-muted">
                      pin {timing.libertySample.relatedPin} -&gt; {timing.libertySample.pinName} (cell_rise, ns)
                    </span>
                  </div>

                  <p className="mb-3 text-[13.5px] text-ds-muted">
                    Hover any cell in this real SKY130 table: rows are <strong className="text-ds-ink">input slew (ns)</strong>, columns are{' '}
                    <strong className="text-ds-ink">output load capacitance (pF)</strong>, and values are gate propagation delay in nanoseconds.
                  </p>

                  <div className="overflow-x-auto rounded-[12px] border-[1.5px] border-ds-line">
                    <table className="w-full border-collapse text-right font-ds-mono text-xs tabular-nums">
                      <thead>
                        <tr className="border-b-[1.5px] border-ds-line bg-ds-draft text-ds-muted">
                          <th className="px-3 py-2.5 text-left font-bold">Slew \ Cap</th>
                          {timing.libertySample.outputCapsPf.map((cap, ci) => (
                            <th
                              key={ci}
                              className={`px-3 py-2.5 font-bold ${
                                hoveredLibCell?.c === ci ? 'bg-ds-mint text-ds-ink' : ''
                              }`}
                            >
                              {cap.toFixed(3)} pF
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ds-line">
                        {timing.libertySample.delaysNs.map((row, ri) => {
                          const maxD =
                            timing.libertySample.delaysNs[timing.libertySample.delaysNs.length - 1]?.[
                              row.length - 1
                            ] || 1;
                          return (
                            <tr key={ri}>
                              <td
                                className={`border-r border-ds-line bg-ds-draft px-3 py-2.5 text-left font-bold text-ds-muted ${
                                  hoveredLibCell?.r === ri ? 'bg-ds-mint text-ds-ink' : ''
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
                                        ? '#18211C'
                                        : `rgba(198, 230, 171, ${(0.12 + intensity * 0.72).toFixed(2)})`,
                                    }}
                                    className={`cursor-default px-3 py-2.5 transition-colors ${
                                      active ? 'font-bold text-white' : 'text-ds-ink'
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

                  <div className="ds-note mt-3 min-h-[46px] text-xs">
                    {hoveredLibCell ? (
                      <span>
                        At input slew{' '}
                        <strong className="font-ds-mono">
                          {timing.libertySample.inputSlewsNs[hoveredLibCell.r]?.toFixed(2)} ns
                        </strong>{' '}
                        and output load{' '}
                        <strong className="font-ds-mono">
                          {(timing.libertySample.outputCapsPf[hoveredLibCell.c] * 1000).toFixed(1)} fF
                        </strong>
                        , a rising transition takes{' '}
                        <strong className="font-ds-mono text-ds-mint-deep">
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
      )}

      {/* Section 4: Full-Chip Slack Health */}
      {page.slug === 'slack' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              A real chip can contain millions of endpoints. Signoff engineers summarize timing health using two
              headline numbers: <strong className="text-ds-ink">Worst Negative Slack (WNS)</strong> - the single
              most failing endpoint on the chip - and <strong className="text-ds-ink">Total Negative Slack (TNS)</strong>{' '}
              - the sum of all failing endpoints&apos; negative slacks. A large negative WNS with a small TNS means a
              few bad paths to fix; a large TNS means the entire block is overloaded or over-constrained.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              These figures cover every endpoint, including paths that enter or leave through the block&apos;s input
              and output pins, where the constraints reserve part of the clock period for the logic outside. The
              path explorer on the first page lists only flip-flop to flip-flop paths, so the worst slack here can
              be worse than the worst path listed there.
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
                <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className={`ds-meter ${timing.wnsSetupNs >= 0 ? 'ds-meter-highlight' : 'border-ds-ink-line bg-ds-rose'}`}>
                    <div className="text-xs font-semibold text-ds-muted">Worst Setup Slack</div>
                    <div
                      className={`mt-1 text-lg font-bold ${
                        timing.wnsSetupNs >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {timing.wnsSetupNs >= 0 ? '+' : ''}
                      {timing.wnsSetupNs.toFixed(4)} ns
                    </div>
                  </div>
                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Setup TNS</div>
                    <div className="mt-1 text-lg font-bold text-ds-ink">
                      {timing.tnsSetupNs.toFixed(4)} ns
                    </div>
                  </div>
                  <div className={`ds-meter ${timing.wnsHoldNs >= 0 ? 'ds-meter-highlight' : 'border-ds-ink-line bg-ds-rose'}`}>
                    <div className="text-xs font-semibold text-ds-muted">Worst Hold Slack</div>
                    <div
                      className={`mt-1 text-lg font-bold ${
                        timing.wnsHoldNs >= 0 ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {timing.wnsHoldNs >= 0 ? '+' : ''}
                      {timing.wnsHoldNs.toFixed(4)} ns
                    </div>
                  </div>
                  <div className="ds-meter">
                    <div className="text-xs font-semibold text-ds-muted">Corner Analyzed</div>
                    <div className="mt-1 text-xs font-bold text-ds-ink">
                      {timing.corner}
                    </div>
                  </div>
                </div>

                <div className="flex h-48 items-end gap-2 rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft px-4 pb-3 pt-6">
                  {timing.slackHistogram.map((bin, idx) => {
                    const pct = Math.max(4, Math.round((bin.count / maxHistCount) * 100));
                    const failing = bin.maxNs <= 0;
                    return (
                      <div key={idx} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                        <span className="font-ds-mono text-xs font-semibold tabular-nums text-ds-muted">
                          {bin.count > 0 ? bin.count : ''}
                        </span>
                        <div
                          className={`w-full rounded-t-[5px] border-[1.5px] border-ds-ink-line transition-all ${
                            failing ? 'bg-ds-rose' : 'bg-ds-mint'
                          }`}
                          style={{ height: bin.count > 0 ? `${pct}%` : '4px', opacity: bin.count > 0 ? 1 : 0.3 }}
                          title={`${bin.label} ns: ${bin.count} endpoints`}
                        />
                        <span className="font-ds-mono text-xs tabular-nums text-ds-muted">
                          {bin.minNs.toFixed(1)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2.5 text-center font-ds-mono text-xs font-semibold text-ds-muted">
                  Setup Slack Bin Lower Bound (ns) - further right means more timing margin
                </div>
              </div>
            </LabFrame>
          )}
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
