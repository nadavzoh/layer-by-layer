import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import type { ManifestData } from '../types/chip';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code, MathFormula } from '../components/course/format';

interface PhysicalVerificationPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  onChapterCompleted: (chapterId: string) => void;
}

const PHYSICAL_QUESTIONS: CheckQuestion[] = [
  {
    id: 'phys-q1',
    prompt:
      'Your chip passes DRC with 0 violations (every metal width, spacing, and via overhang is legal). Can you safely tape out without running LVS?',
    options: [
      { id: 'a', label: 'Yes - zero DRC errors guarantees the fabricated circuit matches the Verilog netlist.' },
      {
        id: 'b',
        label: 'No. DRC only checks legal manufacturing geometry. A perfectly legal metal wire that accidentally shorts two nets together passes DRC cleanly; only LVS catches that the physical layout no longer matches the schematic.',
      },
      { id: 'c', label: 'Yes, as long as Static Timing Analysis passed.' },
    ],
    correctId: 'b',
    explanation:
      "DRC knows nothing about your circuit's intended connectivity - it only checks optical lithography and etching geometry rules. LVS extracts transistors and wires back out of the GDSII mask polygons and mathematically checks graph isomorphism against the golden gate-level netlist.",
  },
  {
    id: 'phys-q2',
    prompt: (
      <>
        During plasma metal etching in the fab, a long floating <Code>met1</Code> wire connected to a single MOSFET
        gate oxide accumulates static charge and violates the SKY130 <Code>400:1</Code> antenna ratio. Which
        physical fix solves it?
      </>
    ),
    options: [
      {
        id: 'a',
        label: (
          <>
            Break the long <Code>met1</Code> segment near the gate with a short bridge (&ldquo;jumper&rdquo;) up to{' '}
            <Code>met3</Code>, or attach a reverse-biased antenna protection diode next to the gate.
          </>
        ),
      },
      { id: 'b', label: <>Make the <Code>met1</Code> wire twice as long to dilute the charge.</> },
      { id: 'c', label: <>Remove the power stripes on <Code>met5</Code>.</> },
    ],
    correctId: 'a',
    explanation: (
      <>
        Chips are built bottom-up one metal layer at a time. A <Code>met3</Code> jumper leaves the long{' '}
        <Code>met1</Code> section disconnected from the transistor gate while <Code>met1</Code> is etched (it only
        connects later once the gate is safe). An antenna diode provides a safe discharge path into the silicon
        substrate during plasma etching.
      </>
    ),
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'phys-q1': 'lvs',
  'phys-q2': 'antenna',
};

const SKY130_MET1_MIN_WIDTH = 0.14;
const SKY130_MET1_MIN_SPACE = 0.14;
const SKY130_VIA_MIN_ENCLOSURE = 0.055;
const SKY130_MET1_MIN_AREA = 0.083;
const SKY130_ANTENNA_LIMIT = 400;

type LvsFault = 'clean' | 'open' | 'short' | 'swap';

export function PhysicalVerificationPage({
  manifest,
  pageSlug,
  completedChapters,
  onChapterCompleted,
}: PhysicalVerificationPageProps) {
  const [wireWidth, setWireWidth] = useState(0.16);
  const [wireSpace, setWireSpace] = useState(0.11);
  const [viaEnc, setViaEnc] = useState(0.06);
  const [islandArea, setIslandArea] = useState(0.095);

  const [lvsFault, setLvsFault] = useState<LvsFault>('clean');

  const [antLengthUm, setAntLengthUm] = useState(140);
  const [antFix, setAntFix] = useState<'none' | 'jumper' | 'diode'>('none');

  const drcChecks = useMemo(
    () => [
      {
        code: 'Met1.1',
        name: 'Minimum Width',
        value: `${wireWidth.toFixed(3)} um`,
        limit: `>= ${SKY130_MET1_MIN_WIDTH.toFixed(2)} um`,
        pass: wireWidth >= SKY130_MET1_MIN_WIDTH - 1e-6,
      },
      {
        code: 'Met1.2',
        name: 'Minimum Spacing',
        value: `${wireSpace.toFixed(3)} um`,
        limit: `>= ${SKY130_MET1_MIN_SPACE.toFixed(2)} um`,
        pass: wireSpace >= SKY130_MET1_MIN_SPACE - 1e-6,
      },
      {
        code: 'Via1.4',
        name: 'Metal Overhang on Via',
        value: `${viaEnc.toFixed(3)} um`,
        limit: `>= ${SKY130_VIA_MIN_ENCLOSURE.toFixed(3)} um`,
        pass: viaEnc >= SKY130_VIA_MIN_ENCLOSURE - 1e-6,
      },
      {
        code: 'Met1.6',
        name: 'Minimum Metal Area',
        value: `${islandArea.toFixed(3)} um^2`,
        limit: `>= ${SKY130_MET1_MIN_AREA.toFixed(3)} um^2`,
        pass: islandArea >= SKY130_MET1_MIN_AREA - 1e-6,
      },
    ],
    [islandArea, viaEnc, wireSpace, wireWidth]
  );

  const drcFailCount = drcChecks.filter((c) => !c.pass).length;

  const antennaStats = useMemo(() => {
    const gateAreaUm2 = 0.15 * 0.65;
    const effectiveLength = antFix === 'jumper' ? 12 : antLengthUm;
    const sideAreaUm2 = 2 * effectiveLength * 0.36;
    const rawRatio = sideAreaUm2 / gateAreaUm2;
    const effectiveRatio = antFix === 'diode' ? Math.min(85, rawRatio * 0.12) : rawRatio;
    const pass = effectiveRatio <= SKY130_ANTENNA_LIMIT;
    return { effectiveLength, sideAreaUm2, gateAreaUm2, effectiveRatio, pass };
  }, [antFix, antLengthUm]);

  const { topic, page, isFirst } = findTopicPage('physical-verification', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = PHYSICAL_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Before a chip&apos;s mask blueprint (OASIS / GDSII) is shipped to a semiconductor foundry, Physical
            Verification acts as the final manufacturing gatekeeper. It proves three orthogonal things: every drawn
            shape can actually be printed by lithography (<strong className="text-ds-ink">DRC</strong>), the merged
            silicon polygons wire up the exact intended transistors (<strong className="text-ds-ink">LVS</strong>),
            and plasma etching will not damage the thin gate oxides (<strong className="text-ds-ink">Antenna</strong>).
          </p>
        ) : undefined
      }
    >

      {/* Section 1: Interactive SKY130 DRC Grid */}
      {page.slug === 'drc' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Foundries publish hundreds of geometric rules derived from optical lithography wavelengths and etch
              chemistry. Too narrow a wire pinches open; too tight a gap bridges into a short; too thin a via
              overhang breaks when the mask shifts by 15 nanometers. Drag the sliders below against rule values
              taken from the SKY130 technology LEF (<Code>sky130_fd_sc_hd.tlef</Code>), the router&apos;s short
              summary of the foundry rules, and watch DRC clean up to zero markers. The full rule deck that signoff
              DRC runs is far longer.
            </p>
          </div>

          <LabFrame
            title="Interactive SKY130 met1 / via1 DRC Checker"
            subtitle="Adjust drawn silicon geometry below and inspect live DRC markers against exact SKY130 foundry limits."
            provenance="Educational Model"
            provenanceDetail="Rule limits are exact numbers read directly from OpenROAD's SKY130 sky130_fd_sc_hd.tlef (Met1.1 = 0.14 um, Met1.2 = 0.14 um, Met1.6 = 0.083 um^2, Via1 = 0.15 um)."
            dark
          >
            <div className="grid grid-cols-1 divide-y divide-ds-scope-border lg:grid-cols-[360px_1fr] lg:divide-x lg:divide-y-0">
              <div className="space-y-4 bg-[#0E1420] p-5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-2 font-ds-mono text-xs font-bold ${
                      drcFailCount === 0
                        ? 'border-ds-mint bg-[#122618] text-ds-mint'
                        : 'border-[#F87171] bg-[#2D1418] text-[#FCA5A5]'
                    }`}
                  >
                    {drcFailCount === 0 ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" />
                    )}
                    {drcFailCount === 0 ? 'DRC CLEAN (0 errors)' : `${drcFailCount} DRC VIOLATION${drcFailCount > 1 ? 'S' : ''}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setWireWidth(0.16);
                      setWireSpace(0.16);
                      setViaEnc(0.06);
                      setIslandArea(0.095);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[8px] border border-ds-scope-border bg-ds-scope-panel px-3 py-2 font-ds-mono text-xs font-bold text-[#E2E8F0] hover:bg-[#1E293B]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Fix all
                  </button>
                </div>

                <div>
                  <div className="flex justify-between font-ds-mono">
                    <label htmlFor="drc-w" className="text-[#E2E8F0]">
                      Met1.1 Wire Width (&gt;= 0.14 um)
                    </label>
                    <span
                      className={`font-bold tabular-nums ${
                        wireWidth < SKY130_MET1_MIN_WIDTH ? 'text-[#FCA5A5]' : 'text-ds-mint'
                      }`}
                    >
                      {wireWidth.toFixed(3)} um
                    </span>
                  </div>
                  <input
                    id="drc-w"
                    type="range"
                    min={0.08}
                    max={0.28}
                    step={0.01}
                    value={wireWidth}
                    onChange={(e) => setWireWidth(parseFloat(e.target.value))}
                    className="silicon-slider mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-ds-mono">
                    <label htmlFor="drc-s" className="text-[#E2E8F0]">
                      Met1.2 Wire Spacing (&gt;= 0.14 um)
                    </label>
                    <span
                      className={`font-bold tabular-nums ${
                        wireSpace < SKY130_MET1_MIN_SPACE ? 'text-[#FCA5A5]' : 'text-ds-mint'
                      }`}
                    >
                      {wireSpace.toFixed(3)} um
                    </span>
                  </div>
                  <input
                    id="drc-s"
                    type="range"
                    min={0.07}
                    max={0.28}
                    step={0.01}
                    value={wireSpace}
                    onChange={(e) => setWireSpace(parseFloat(e.target.value))}
                    className="silicon-slider mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-ds-mono">
                    <label htmlFor="drc-v" className="text-[#E2E8F0]">
                      Via1.4 Enclosure (&gt;= 0.055 um)
                    </label>
                    <span
                      className={`font-bold tabular-nums ${
                        viaEnc < SKY130_VIA_MIN_ENCLOSURE ? 'text-[#FCA5A5]' : 'text-ds-mint'
                      }`}
                    >
                      {viaEnc.toFixed(3)} um
                    </span>
                  </div>
                  <input
                    id="drc-v"
                    type="range"
                    min={0.01}
                    max={0.11}
                    step={0.005}
                    value={viaEnc}
                    onChange={(e) => setViaEnc(parseFloat(e.target.value))}
                    className="silicon-slider mt-2 w-full"
                  />
                </div>

                <div>
                  <div className="flex justify-between font-ds-mono">
                    <label htmlFor="drc-a" className="text-[#E2E8F0]">
                      Met1.6 Island Area (&gt;= 0.083 um^2)
                    </label>
                    <span
                      className={`font-bold tabular-nums ${
                        islandArea < SKY130_MET1_MIN_AREA ? 'text-[#FCA5A5]' : 'text-ds-mint'
                      }`}
                    >
                      {islandArea.toFixed(3)} um^2
                    </span>
                  </div>
                  <input
                    id="drc-a"
                    type="range"
                    min={0.04}
                    max={0.16}
                    step={0.005}
                    value={islandArea}
                    onChange={(e) => setIslandArea(parseFloat(e.target.value))}
                    className="silicon-slider mt-2 w-full"
                  />
                </div>

                <div className="divide-y divide-ds-scope-border rounded-[10px] border border-ds-scope-border bg-ds-scope-bg font-ds-mono text-xs">
                  {drcChecks.map((r) => (
                    <div key={r.code} className="flex items-center justify-between px-3.5 py-2">
                      <span className="text-[#E2E8F0]">
                        {r.code} {r.name}
                      </span>
                      <span className={r.pass ? 'font-bold text-ds-mint' : 'font-bold text-[#FCA5A5]'}>
                        {r.pass ? 'CLEAN' : 'ERROR'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-5">
                {(() => {
                  const scale = 360;
                  const wPx = wireWidth * scale;
                  const sPx = wireSpace * scale;
                  const viaSizePx = 0.15 * scale;
                  const padPx = viaSizePx + 2 * viaEnc * scale;
                  const islandSidePx = Math.sqrt(islandArea) * scale;

                  const w1X = 70;
                  const w2X = w1X + wPx + sPx;
                  const widthBad = wireWidth < SKY130_MET1_MIN_WIDTH - 1e-6;
                  const spaceBad = wireSpace < SKY130_MET1_MIN_SPACE - 1e-6;
                  const viaBad = viaEnc < SKY130_VIA_MIN_ENCLOSURE - 1e-6;
                  const areaBad = islandArea < SKY130_MET1_MIN_AREA - 1e-6;

                  return (
                    <svg viewBox="0 0 640 340" className="block w-full rounded-[12px] border border-ds-scope-border bg-ds-scope-bg">
                      <defs>
                        <pattern id="drc-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                          <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#1A2233" strokeWidth="1" />
                        </pattern>
                        <pattern
                          id="drc-hatch"
                          width="8"
                          height="8"
                          patternTransform="rotate(45 0 0)"
                          patternUnits="userSpaceOnUse"
                        >
                          <line x1="0" y1="0" x2="0" y2="8" stroke="#EF4444" strokeWidth="2.5" />
                        </pattern>
                      </defs>
                      <rect width="640" height="340" fill="url(#drc-grid)" />

                      <rect
                        x={w1X}
                        y={55}
                        width={wPx}
                        height={215}
                        fill="#38BDF8"
                        fillOpacity={0.82}
                        stroke="#7DD3FC"
                        strokeWidth="1.2"
                      />
                      {widthBad && (
                        <g>
                          <rect
                            x={w1X}
                            y={55}
                            width={wPx}
                            height={215}
                            fill="url(#drc-hatch)"
                            stroke="#F87171"
                            strokeWidth="2"
                          />
                          <text x={w1X + wPx * 0.5} y={40} textAnchor="middle" fill="#FCA5A5" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                            Met1.1 WIDTH ERROR
                          </text>
                        </g>
                      )}

                      <rect
                        x={w2X}
                        y={55}
                        width={58}
                        height={215}
                        fill="#38BDF8"
                        fillOpacity={0.82}
                        stroke="#7DD3FC"
                        strokeWidth="1.2"
                      />
                      {spaceBad && (
                        <g>
                          <rect
                            x={w1X + wPx}
                            y={75}
                            width={sPx}
                            height={175}
                            fill="url(#drc-hatch)"
                            stroke="#F87171"
                            strokeWidth="2"
                          />
                          <text
                            x={w1X + wPx + sPx * 0.5}
                            y={296}
                            textAnchor="middle"
                            fill="#FCA5A5"
                            fontSize="11.5"
                            fontWeight="700"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            Met1.2 SPACE &lt; 0.14 um
                          </text>
                        </g>
                      )}

                      <g transform="translate(365, 112)">
                        <rect
                          x={-padPx * 0.5}
                          y={-padPx * 0.5}
                          width={padPx}
                          height={padPx}
                          fill="#38BDF8"
                          fillOpacity={0.82}
                          stroke={viaBad ? '#F87171' : '#7DD3FC'}
                          strokeWidth={viaBad ? '2.5' : '1.2'}
                        />
                        <rect
                          x={-viaSizePx * 0.5}
                          y={-viaSizePx * 0.5}
                          width={viaSizePx}
                          height={viaSizePx}
                          fill="#E2E8F0"
                          stroke="#0B0F17"
                          strokeWidth="1.5"
                        />
                        <text y={padPx * 0.5 + 20} textAnchor="middle" fill={viaBad ? '#FCA5A5' : '#B8C4D8'} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                          {viaBad ? 'Via1.4 ENCLOSURE' : 'Via1 Landing Pad'}
                        </text>
                      </g>

                      <g transform="translate(535, 178)">
                        <rect
                          x={-islandSidePx * 0.5}
                          y={-islandSidePx * 0.5}
                          width={islandSidePx}
                          height={islandSidePx}
                          fill={areaBad ? 'url(#drc-hatch)' : '#38BDF8'}
                          fillOpacity={areaBad ? 1 : 0.82}
                          stroke={areaBad ? '#F87171' : '#7DD3FC'}
                          strokeWidth={areaBad ? '2.5' : '1.2'}
                        />
                        <text y={islandSidePx * 0.5 + 20} textAnchor="middle" fill={areaBad ? '#FCA5A5' : '#B8C4D8'} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                          {areaBad ? 'Met1.6 MIN AREA' : 'Met1 Island OK'}
                        </text>
                      </g>

                      <text x={14} y={328} fill="#B8C4D8" fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                        Grid pitch = 0.10 um | SKY130 metal 1 (cyan) &amp; via1 (white)
                      </text>
                    </svg>
                  );
                })()}
              </div>
            </div>
          </LabFrame>
        </section>
      )}

      {/* Section 2: Interactive LVS Netlist Matcher */}
      {page.slug === 'lvs' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              LVS software parses the raw GDSII layers, recognizes every transistor wherever polysilicon crosses
              diffusion, traces every metal-and-via connection to build an extracted netlist, and compares that
              graph one-to-one against your golden schematic. Inject three classic silicon layout mistakes below
              to see how LVS catches errors that pass DRC completely cleanly.
            </p>
          </div>

          <LabFrame
            title="Interactive LVS Graph Matcher (2-Input CMOS Stage)"
            subtitle="Switch between Clean Layout and three real layout faults to inspect both mask geometry and extracted netlist mismatch."
            provenance="Educational Model"
            provenanceDetail="Illustrates how Netgen / Calibre LVS extracts devices and connectivity graphs from mask polygons and compares them against a golden schematic."
          >
            <div className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'clean', label: 'Clean Match (LVS PASS)' },
                  { id: 'open', label: 'Fault: Missing Contact (Open)' },
                  { id: 'short', label: 'Fault: Stray Metal1 Bridge (Short)' },
                  { id: 'swap', label: 'Fault: Swapped Input Pins' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setLvsFault(f.id as LvsFault)}
                    className={`rounded-[9px] border-[1.5px] px-3.5 py-2 font-ds-mono text-xs font-bold transition-colors ${
                      lvsFault === f.id
                        ? f.id === 'clean'
                          ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                          : 'border-ds-ink-line bg-ds-rose text-ds-ink shadow-ds-chip'
                        : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-2 lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="bg-ds-scope-bg p-5">
                <div className="mb-2.5 font-ds-mono text-xs text-[#B8C4D8]">
                  GDSII Mask View (Poly = violet, Diffusion = green, Metal1 = cyan, Contact = white)
                </div>
                <svg viewBox="0 0 460 228" className="block w-full rounded-[12px] border border-ds-scope-border bg-[#0E1420]">
                  <rect x={20} y={18} width={420} height={16} fill="#FAD885" fillOpacity={0.92} />
                  <text x={28} y={30} fill="#0B0F17" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">VDD</text>
                  <rect x={20} y={194} width={420} height={16} fill="#FAD885" fillOpacity={0.92} />
                  <text x={28} y={206} fill="#0B0F17" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">VSS</text>

                  <rect x={128} y={50} width={166} height={34} rx={3} fill="#34D399" fillOpacity={0.68} />
                  <rect x={128} y={140} width={166} height={34} rx={3} fill="#34D399" fillOpacity={0.68} />
                  <text x={118} y={71} textAnchor="end" fill="#86EFAC" fontSize="11.5" fontFamily="JetBrains Mono, monospace">P-Diff</text>
                  <text x={118} y={161} textAnchor="end" fill="#86EFAC" fontSize="11.5" fontFamily="JetBrains Mono, monospace">N-Diff</text>

                  <rect x={170} y={42} width={16} height={142} fill="#A78BFA" />
                  <rect x={230} y={42} width={16} height={142} fill="#A78BFA" />
                  <text x={178} y={118} textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    {lvsFault === 'swap' ? 'B' : 'A'}
                  </text>
                  <text x={238} y={118} textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    {lvsFault === 'swap' ? 'A' : 'B'}
                  </text>

                  <rect x={270} y={58} width={14} height={108} fill="#38BDF8" />
                  <rect x={270} y={102} width={104} height={14} fill="#38BDF8" />
                  <text x={384} y={114} fill="#38BDF8" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">OUT</text>

                  {lvsFault !== 'open' ? (
                    <rect x={273} y={152} width={8} height={8} fill="#FFFFFF" />
                  ) : (
                    <g>
                      <circle cx={277} cy={156} r={14} fill="none" stroke="#F87171" strokeWidth="2.2" strokeDasharray="3 2" />
                      <text x={298} y={160} fill="#FCA5A5" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">Missing contact</text>
                    </g>
                  )}

                  {lvsFault === 'short' && (
                    <g>
                      <rect x={272} y={166} width={10} height={28} fill="#EF4444" />
                      <text x={290} y={184} fill="#FCA5A5" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">Short to VSS</text>
                    </g>
                  )}

                  {lvsFault === 'swap' && (
                    <text x={144} y={104} fill="#FCA5A5" fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">Pins swapped</text>
                  )}
                </svg>
              </div>

              <div className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex items-center gap-2">
                    {lvsFault === 'clean' ? (
                      <CheckCircle2 className="h-5 w-5 text-ds-mint-deep" />
                    ) : (
                      <AlertTriangle className="h-5 w-5 text-[#991B1B]" />
                    )}
                    <h3
                      className={`font-ds-display text-lg font-bold ${
                        lvsFault === 'clean' ? 'text-ds-mint-deep' : 'text-[#991B1B]'
                      }`}
                    >
                      {lvsFault === 'clean' && 'Circuits Match Uniquely (LVS CLEAN)'}
                      {lvsFault === 'open' && 'LVS MISMATCH: Open Net Detected'}
                      {lvsFault === 'short' && 'LVS MISMATCH: Net Short (OUT == VSS)'}
                      {lvsFault === 'swap' && 'LVS MISMATCH: Top-Level Pin Swap (A <-> B)'}
                    </h3>
                  </div>

                  <dl className="mt-4 divide-y divide-ds-line rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft px-4 font-ds-mono text-xs">
                    <div className="flex justify-between gap-2 py-2.5">
                      <dt className="text-ds-muted">Golden Schematic</dt>
                      <dd className="font-semibold text-ds-ink">6 nets / 4 MOSFETs</dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2.5">
                      <dt className="text-ds-muted">Extracted Layout</dt>
                      <dd className={lvsFault === 'clean' ? 'font-bold text-ds-mint-deep' : 'font-bold text-[#991B1B]'}>
                        {lvsFault === 'clean' && '6 nets / 4 MOSFETs'}
                        {lvsFault === 'open' && '7 nets (floating drain) / 4 MOSFETs'}
                        {lvsFault === 'short' && '5 nets (OUT == VSS) / 4 MOSFETs'}
                        {lvsFault === 'swap' && '6 nets / pin labels A and B exchanged'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2 py-2.5">
                      <dt className="text-ds-muted">Would DRC catch it?</dt>
                      <dd className="font-bold text-ds-amber-deep">
                        {lvsFault === 'clean' ? 'N/A (Clean)' : 'No, all polygons obey DRC'}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="ds-note mt-4 text-xs leading-relaxed">
                  {lvsFault === 'clean' &&
                    'Every MOSFET source, drain, gate, bulk connection, and device width/length in the extracted GDSII graph maps 1-to-1 onto the golden schematic.'}
                  {lvsFault === 'open' && (
                    <>
                      Deleting one contact leaves the NMOS drain floating on an unnamed internal net. The gate can
                      pull <Code>OUT</Code> high, never low. DRC sees nothing wrong with omitting a contact; LVS
                      catches it immediately.
                    </>
                  )}
                  {lvsFault === 'short' && (
                    <>
                      A perfectly legal DRC-clean metal stub bridging <Code>OUT</Code> to <Code>VSS</Code> merges two
                      distinct nets into one, dropping net count from 6 to 5 and short-circuiting VDD to ground
                      whenever PMOS turns on.
                    </>
                  )}
                  {lvsFault === 'swap' && (
                    <>
                      A two-input gate computes the same function with <Code>A</Code> and <Code>B</Code> exchanged,
                      but the layout no longer matches the schematic pin for pin. The delay tables for each pin, and
                      every design that connects to this cell, assume the original order. LVS flags the pin mismatch.
                    </>
                  )}
                </div>
              </div>
            </div>
          </LabFrame>
        </section>
      )}

      {/* Section 3: Antenna Effect Lab + Real SKY130 Scorecard */}
      {page.slug === 'antenna' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              During wafer manufacturing, ionized plasma etches metal layers one by one. A long floating metal
              segment connected to a thin MOSFET gate oxide acts like a radio antenna collecting electrical charge
              until voltage punches through the gate oxide. Below, trigger an antenna violation against SKY130&apos;s
              real <Code>400:1</Code> side-area ratio limit, apply a standard jumper or diode fix, and review our
              real OpenROAD routing DRC/antenna counts across all three chips.
            </p>
          </div>

          <LabFrame
            title="SKY130 Antenna Effect Fixer & Real Flow Physical Signoff Summary"
            subtitle="Left: interactive SKY130 400:1 antenna ratio lab. Right: real OpenROAD post-route DRC and antenna metrics for all three SKY130 specimens."
            provenance="Flow Output"
            provenanceDetail="Left panel is an Educational Model calibrated to SKY130's exact 400:1 met1 side-area antenna ratio; right scorecard shows real OpenROAD Flow Output metrics across all three SKY130 runs."
          >
            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-2 lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="space-y-4 p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-ds-display text-lg font-bold text-ds-ink">
                    Interactive Antenna Ratio Lab (Limit: 400:1)
                  </h3>
                  <span
                    className={`ds-badge ${
                      antennaStats.pass ? 'bg-ds-mint text-ds-ink' : 'bg-ds-rose text-ds-ink'
                    }`}
                  >
                    {antennaStats.effectiveRatio.toFixed(0)} : 1 ({antennaStats.pass ? 'PASS' : 'VIOLATED'})
                  </span>
                </div>

                <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-3.5">
                  <div className="flex justify-between gap-2 font-ds-mono text-xs">
                    <label htmlFor="ant-len" className="font-bold text-ds-ink">
                      Unbroken met1 Wire Length Attached to Gate
                    </label>
                    <span className="font-bold tabular-nums text-ds-mint-deep">
                      {antLengthUm} um
                    </span>
                  </div>
                  <input
                    id="ant-len"
                    type="range"
                    min={20}
                    max={220}
                    step={10}
                    value={antLengthUm}
                    onChange={(e) => {
                      setAntLengthUm(parseInt(e.target.value, 10));
                      setAntFix('none');
                    }}
                    className="ds-slider mt-2.5 w-full"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'none', label: 'No Fix (Raw met1)' },
                    { id: 'jumper', label: 'Fix 1: met3 Jumper' },
                    { id: 'diode', label: 'Fix 2: Antenna Diode' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAntFix(opt.id as 'none' | 'jumper' | 'diode')}
                      className={`rounded-[9px] border-[1.5px] px-3.5 py-2 font-ds-mono text-xs font-bold transition-colors ${
                        antFix === opt.id
                          ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                          : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-draft p-4">
                  <div className="mb-2 flex justify-between font-ds-mono text-xs font-semibold text-ds-muted">
                    <span>0</span>
                    <span className="font-bold text-[#991B1B]">SKY130 limit: 400:1</span>
                    <span>1200</span>
                  </div>
                  <div className="relative h-4 w-full overflow-hidden rounded-full border border-ds-ink-line bg-ds-sheet">
                    <div
                      className={`h-full transition-all ${antennaStats.pass ? 'bg-ds-mint' : 'bg-ds-rose'}`}
                      style={{ width: `${Math.min(100, (antennaStats.effectiveRatio / 1200) * 100)}%` }}
                    />
                    <div className="absolute bottom-0 top-0 left-[33.3%] w-0.5 bg-ds-ink" />
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-ds-muted">
                    {antFix === 'none' && (
                      <>
                        Plasma charge collected along the entire <Code>met1</Code> sidewall flows directly into one{' '}
                        <MathFormula tex="0.098\text{ um}^2" /> transistor gate oxide.
                      </>
                    )}
                    {antFix === 'jumper' && (
                      <>
                        A short <Code>met3</Code> bridge near the gate isolates the long <Code>met1</Code> segment
                        while <Code>met1</Code> is etched, so only a 12 um stub of metal is connected to the gate
                        during that step.
                      </>
                    )}
                    {antFix === 'diode' &&
                      'An inserted reverse-biased diode next to the gate safely leaks high plasma voltage down into the silicon substrate before oxide breakdown occurs.'}
                  </p>
                </div>
              </div>

              <div className="bg-ds-draft p-6">
                <h3 className="font-ds-display text-lg font-bold text-ds-ink">
                  Real SKY130 OpenROAD Routing Verification Scorecard
                </h3>
                <p className="mt-1.5 text-xs text-ds-muted">
                  Actual post-detailed-route verification metrics produced by OpenROAD TritonRoute &amp;
                  Antenna Checker across all three specimen designs.
                </p>

                <div className="mt-4 overflow-x-auto rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b-[1.5px] border-ds-line bg-ds-draft font-ds-mono text-xs font-bold uppercase text-ds-muted">
                        <th className="px-3.5 py-3">Specimen</th>
                        <th className="px-3.5 py-3 text-right">Cells</th>
                        <th className="px-3.5 py-3 text-right">Route DRC</th>
                        <th className="px-3.5 py-3 text-right">Antenna</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ds-line font-ds-mono tabular-nums">
                      {manifest.specimens.map((s) => (
                        <tr key={s.id}>
                          <td className="px-3.5 py-3 font-ds-sans font-bold text-ds-ink">{s.name}</td>
                          <td className="px-3.5 py-3 text-right text-ds-muted">
                            {s.metrics.cellCount.toLocaleString()}
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-ds-mint-deep">
                            {s.metrics.drcViolations} (CLEAN)
                          </td>
                          <td className="px-3.5 py-3 text-right font-bold text-ds-mint-deep">
                            {s.metrics.antennaViolations} (CLEAN)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="ds-note mt-4 text-xs leading-relaxed">
                  A router checks its own abstract routing rules as it wires standard cells. Full tapeout signoff
                  always runs the foundry&apos;s independent DRC, LVS, and antenna decks on the final merged mask
                  polygons, covering every transistor and metal shape inside macros, cells, and top-level fill.
                </div>
              </div>
            </div>
          </LabFrame>

          <IndustryStandards
            intro="Physical verification compares the final mask polygon file against the golden transistor-level schematic."
            standards={[
              {
                name: 'OASIS & GDSII',
                format: '.oas, .gds',
                role: 'Final merged physical mask layout',
                contains: (
                  <p>
                    Complete polygon geometry for every diffusion, polysilicon, contact, via, and metal layer across
                    all cells, macros, I/O pads, and metal fill, serving as the exact layout checked by DRC, LVS, and
                    antenna decks.
                  </p>
                ),
                writtenBy: 'Stream-out & full-chip mask merge',
                readBy: 'DRC / LVS / Antenna signoff tools and the foundry',
              },
              {
                name: 'CDL / SPICE & Gate Verilog',
                format: '.cdl, .sp, .v',
                role: 'Golden LVS schematic reference',
                contains: (
                  <p>
                    Transistor-level circuit description (linking the structural gate Verilog netlist with each
                    standard cell&apos;s CDL/SPICE transistor subcircuit) against which LVS compares the layout
                    extracted from mask polygons.
                  </p>
                ),
                writtenBy: 'Place and route (final netlist) + library team (CDL)',
                readBy: 'LVS graph-isomorphism checkers',
              },
            ]}
            notStandardized="Foundry DRC, LVS, ERC, and antenna rule decks (such as SVRF/TVF scripts), violation marker databases, and formal waiver databases are proprietary to each foundry and verification vendor."
          />

          <DependsOnThis
            intro="Zero unresolved DRC, LVS, and antenna errors is a hard prerequisite for releasing masks to the foundry."
            items={[
              {
                consumer: 'Tapeout & mask shop',
                reads: 'Clean signoff verification reports certifying the merged OASIS/GDSII is manufacturable and wired right.',
                rerun: 'Even a tiny metal-fix ECO requires re-merging polygons and rerunning DRC, LVS, and antenna checks.',
              },
              {
                consumer: 'Foundry incoming check',
                reads: 'The exact same foundry rule decks independently rerun on the delivered OASIS/GDSII before making masks.',
                rerun: 'Any discrepancy between designer signoff and foundry incoming DRC halts mask fabrication.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Physical verification terms you will hear in the final days before tapeout."
            terms={[
              { term: 'DRC', said: '"Design Rule Check"', meaning: 'Verifying every polygon width, spacing, enclosure, density, and coloring rule against the foundry rule deck.' },
              { term: 'LVS', said: '"Layout Versus Schematic"', meaning: 'Extracting transistors and wires back out of mask polygons and proving the connectivity graph matches the golden netlist.' },
              { term: 'ERC', said: '"Electrical Rule Check"', meaning: 'Checks alongside LVS catching floating wells, unconnected substrates, or missing tie-down taps.' },
              { term: 'Antenna rule', said: '"process antenna effect"', meaning: 'Foundry limit on metal-area-to-gate-oxide ratio preventing plasma-etch charge from puncturing transistor gates.' },
              { term: 'Metal jumper / antenna diode', meaning: 'Breaking a long lower-layer wire briefly onto a higher layer, or adding a protective diode near the gate, to fix antenna errors.' },
              { term: 'CDL', said: '"Circuit Description Language"', meaning: 'SPICE-like transistor-level netlist format used as the golden schematic input to LVS.' },
              { term: 'Density / CMP fill', meaning: 'Foundry minimum/maximum metal coverage rules per window ensuring chemical-mechanical polishing stays flat.' },
              { term: 'DRC waiver', meaning: 'Formal written foundry or signoff sign-off documenting an approved exception (for example, inside an analog seal ring).' },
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
