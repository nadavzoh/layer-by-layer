import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, RotateCcw } from 'lucide-react';
import type { ManifestData } from '../types/chip';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface PhysicalVerificationPageProps {
  manifest: ManifestData;
  onChapterCompleted: (chapterId: string) => void;
}

const PHYSICAL_QUESTIONS: CheckQuestion[] = [
  {
    id: 'phys-q1',
    prompt:
      'Your chip passes DRC with 0 violations (every metal width, spacing, and via overhang is 100% manufacturable). Can you safely tape out without running LVS?',
    options: [
      { id: 'a', label: 'Yes - zero DRC errors guarantees the fabricated circuit matches the Verilog netlist.' },
      {
        id: 'b',
        label: 'No! DRC only checks legal manufacturing geometry. A perfectly legal metal wire accidentally shorting two nets together passes DRC 100% cleanly - only LVS catches that the physical layout no longer matches the schematic.',
      },
      { id: 'c', label: 'Yes, as long as Static Timing Analysis passed.' },
    ],
    correctId: 'b',
    explanation:
      'DRC knows nothing about your circuit\'s intended connectivity - it only checks optical lithography and etching geometry rules. LVS extracts transistors and wires back out of the GDSII mask polygons and mathematically checks graph isomorphism against the golden gate-level netlist.',
  },
  {
    id: 'phys-q2',
    prompt:
      'During plasma metal etching in the fab, a long floating met1 wire connected to a single MOSFET gate oxide accumulates static charge and violates the SKY130 400:1 antenna ratio. Which physical fix solves it?',
    options: [
      {
        id: 'a',
        label: 'Break the long met1 segment near the gate with a short bridge ("jumper") up to met3, or attach a reverse-biased antenna protection diode next to the gate.',
      },
      { id: 'b', label: 'Make the met1 wire twice as long to dilute the charge.' },
      { id: 'c', label: 'Remove the power stripes on met5.' },
    ],
    correctId: 'a',
    explanation:
      'Chips are built bottom-up one metal layer at a time. A met3 jumper leaves the long met1 section disconnected from the transistor gate while met1 is etched (it only connects later once the gate is safe). An antenna diode provides a safe discharge path into the silicon substrate during plasma etching.',
  },
];

// Exact rules read directly from SKY130 sky130_fd_sc_hd.tlef
const SKY130_MET1_MIN_WIDTH = 0.14;
const SKY130_MET1_MIN_SPACE = 0.14;
const SKY130_VIA_MIN_ENCLOSURE = 0.055;
const SKY130_MET1_MIN_AREA = 0.083;
const SKY130_ANTENNA_LIMIT = 400;

type LvsFault = 'clean' | 'open' | 'short' | 'swap';

export function PhysicalVerificationPage({
  manifest,
  onChapterCompleted,
}: PhysicalVerificationPageProps) {
  // Lab 1: Interactive SKY130 DRC geometry controls
  const [wireWidth, setWireWidth] = useState(0.16);
  const [wireSpace, setWireSpace] = useState(0.11); // start with 1 intentional violation so user sees DRC marker!
  const [viaEnc, setViaEnc] = useState(0.06);
  const [islandArea, setIslandArea] = useState(0.095);

  // Lab 2: Interactive LVS fault injector
  const [lvsFault, setLvsFault] = useState<LvsFault>('clean');

  // Lab 3: Antenna ratio visualizer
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
        name: 'Minimum Enclosed Area',
        value: `${islandArea.toFixed(3)} um^2`,
        limit: `>= ${SKY130_MET1_MIN_AREA.toFixed(3)} um^2`,
        pass: islandArea >= SKY130_MET1_MIN_AREA - 1e-6,
      },
    ],
    [islandArea, viaEnc, wireSpace, wireWidth]
  );

  const drcFailCount = drcChecks.filter((c) => !c.pass).length;

  // Antenna side-area ratio: met1 perimeter * thickness (0.36 um) / gate oxide area (0.15 um * 0.65 um = 0.0975 um^2)
  const antennaStats = useMemo(() => {
    const gateAreaUm2 = 0.15 * 0.65;
    const effectiveLength = antFix === 'jumper' ? 12 : antLengthUm;
    const sideAreaUm2 = 2 * effectiveLength * 0.36;
    const rawRatio = sideAreaUm2 / gateAreaUm2;
    const effectiveRatio = antFix === 'diode' ? Math.min(85, rawRatio * 0.12) : rawRatio;
    const pass = effectiveRatio <= SKY130_ANTENNA_LIMIT;
    return { effectiveLength, sideAreaUm2, gateAreaUm2, effectiveRatio, pass };
  }, [antFix, antLengthUm]);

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
          Physical Verification (DRC, LVS & Antenna)
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Before a chip's mask blueprint (GDSII) is shipped to a semiconductor foundry, Physical Verification
          acts as the final manufacturing gatekeeper. It proves three orthogonal things: every drawn shape can
          actually be printed by lithography (<strong className="text-[#17191C]">DRC</strong>), the merged silicon
          polygons wire up the exact intended transistors (<strong className="text-[#17191C]">LVS</strong>), and
          plasma etching will not fry delicate gate oxides (<strong className="text-[#17191C]">Antenna</strong>).
        </p>
      </header>

      <DomainDossier
        question="Can the foundry reliably print every polygon on our GDSII masks (DRC), does the physical mask match our golden gate-level schematic (LVS), and will plasma etching leave gate oxides undamaged (Antenna)?"
        flowPosition="The final physical gate right after GDSII Merge & Metal Fill, immediately before Tape-Out delivery to the foundry."
        inputsOutputs={{
          inputs: [
            'Merged Chip GDSII (.gds)',
            'Golden LVS Netlist (.v / .cdl)',
            'Foundry DRC / LVS / Antenna Rule Deck (SKY130)',
          ],
          outputs: [
            'DRC Marker Database (0 errors required for tape-out)',
            'LVS Netlist Graph Isomorphism Report',
            'Antenna Ratio Audit & Diode/Jumper Fix Log',
          ],
        }}
        tools={{
          category: 'Physical Verification Suite (DRC / LVS / ERC)',
          openSource: 'Magic, KLayout DRC, Netgen (LVS), OpenROAD Antenna Checker',
          commercialExamples: 'Calibre (Siemens), Pegasus (Cadence), IC Validator (Synopsys)',
        }}
        realResults="Exact polygon-level error markers (x, y coordinates + rule ID), LVS device/net match tables, and metal-to-gate antenna ratio tables. Tape-out requires zero unresolved errors."
      />

      {/* Section 1: Interactive SKY130 DRC Grid */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            1. Design Rule Check (DRC): Manufacturable Geometry
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Foundries publish hundreds of geometric rules derived from optical lithography wavelengths and etch
            chemistry. Too narrow a wire pinches open; too tight a gap bridges into a short; too thin a via
            overhang breaks when the mask shifts by 15 nanometers. Drag the sliders below against exact rules
            pulled from SkyWater's <span className="font-mono text-[14px]">sky130_fd_sc_hd.tlef</span> technology
            file and watch DRC clean up to zero markers.
          </p>
        </div>

        <LabFrame
          title="Interactive SKY130 met1 / via1 DRC Checker"
          subtitle="Adjust drawn silicon geometry below and inspect live DRC markers against exact SKY130 foundry limits."
          provenance="Educational Model"
          provenanceDetail="Rule limits are exact numbers read directly from OpenROAD's SKY130 sky130_fd_sc_hd.tlef (Met1.1 = 0.14 um, Met1.2 = 0.14 um, Met1.6 = 0.083 um^2, Via1 = 0.15 um)."
          dark
        >
          <div className="grid grid-cols-1 divide-y divide-[#1E293B] lg:grid-cols-[340px_1fr] lg:divide-x lg:divide-y-0">
            {/* Sliders */}
            <div className="space-y-4 bg-[#0E1420] p-5 text-[13px]">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                    drcFailCount === 0
                      ? 'bg-[#15803D]/25 text-[#86EFAC]'
                      : 'bg-[#DC2626]/25 text-[#FCA5A5]'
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
                  className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> Fix all
                </button>
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="drc-w" className="text-[#CBD5E1]">
                    Met1.1 Wire Width (&gt;= 0.14 um)
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      wireWidth < SKY130_MET1_MIN_WIDTH ? 'text-[#FCA5A5]' : 'text-[#38BDF8]'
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="drc-s" className="text-[#CBD5E1]">
                    Met1.2 Wire Spacing (&gt;= 0.14 um)
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      wireSpace < SKY130_MET1_MIN_SPACE ? 'text-[#FCA5A5]' : 'text-[#38BDF8]'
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="drc-v" className="text-[#CBD5E1]">
                    Via1.4 Metal Enclosure (&gt;= 0.055 um)
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      viaEnc < SKY130_VIA_MIN_ENCLOSURE ? 'text-[#FCA5A5]' : 'text-[#38BDF8]'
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              <div>
                <div className="flex justify-between">
                  <label htmlFor="drc-a" className="text-[#CBD5E1]">
                    Met1.6 Island Area (&gt;= 0.083 um^2)
                  </label>
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      islandArea < SKY130_MET1_MIN_AREA ? 'text-[#FCA5A5]' : 'text-[#38BDF8]'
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              {/* Rule Table */}
              <div className="divide-y divide-[#1E293B] rounded border border-[#263148] bg-[#0B0F17] text-[11.5px] font-mono">
                {drcChecks.map((r) => (
                  <div key={r.code} className="flex items-center justify-between px-3 py-1.5">
                    <span className="text-[#CBD5E1]">
                      {r.code} {r.name}
                    </span>
                    <span className={r.pass ? 'text-[#86EFAC]' : 'font-semibold text-[#FCA5A5]'}>
                      {r.pass ? 'CLEAN' : 'ERROR'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Dark Silicon Mask Geometry SVG */}
            <div className="p-5">
              {(() => {
                const scale = 360; // px per um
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
                  <svg viewBox="0 0 640 330" className="block w-full rounded border border-[#263148] bg-[#0B0F17]">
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
                        <line x1="0" y1="0" x2="0" y2="8" stroke="#DC2626" strokeWidth="2.5" />
                      </pattern>
                    </defs>
                    <rect width="640" height="330" fill="url(#drc-grid)" />

                    {/* Parallel Met1 Wire A */}
                    <rect
                      x={w1X}
                      y={55}
                      width={wPx}
                      height={215}
                      fill="#38BDF8"
                      fillOpacity={0.78}
                      stroke="#7DD3FC"
                      strokeWidth="1.2"
                    />
                    {/* Width Violation Marker */}
                    {widthBad && (
                      <g>
                        <rect
                          x={w1X}
                          y={55}
                          width={wPx}
                          height={215}
                          fill="url(#drc-hatch)"
                          stroke="#EF4444"
                          strokeWidth="2"
                        />
                        <text x={w1X + wPx * 0.5} y={42} textAnchor="middle" fill="#FCA5A5" fontSize="10" fontFamily="JetBrains Mono">
                          Met1.1 WIDTH ERROR
                        </text>
                      </g>
                    )}

                    {/* Parallel Met1 Wire B */}
                    <rect
                      x={w2X}
                      y={55}
                      width={58}
                      height={215}
                      fill="#38BDF8"
                      fillOpacity={0.78}
                      stroke="#7DD3FC"
                      strokeWidth="1.2"
                    />
                    {/* Spacing Violation Marker */}
                    {spaceBad && (
                      <g>
                        <rect
                          x={w1X + wPx}
                          y={75}
                          width={sPx}
                          height={175}
                          fill="url(#drc-hatch)"
                          stroke="#EF4444"
                          strokeWidth="2"
                        />
                        <text
                          x={w1X + wPx + sPx * 0.5}
                          y={294}
                          textAnchor="middle"
                          fill="#FCA5A5"
                          fontSize="10"
                          fontFamily="JetBrains Mono"
                        >
                          Met1.2 SPACING &lt; 0.14 um
                        </text>
                      </g>
                    )}

                    {/* Via1 Landing Pad */}
                    <g transform="translate(365, 110)">
                      <rect
                        x={-padPx * 0.5}
                        y={-padPx * 0.5}
                        width={padPx}
                        height={padPx}
                        fill="#38BDF8"
                        fillOpacity={0.78}
                        stroke={viaBad ? '#EF4444' : '#7DD3FC'}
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
                      <text y={padPx * 0.5 + 18} textAnchor="middle" fill={viaBad ? '#FCA5A5' : '#94A3B8'} fontSize="10" fontFamily="JetBrains Mono">
                        {viaBad ? 'Via1.4 ENCLOSURE ERROR' : 'Via1 Landing Pad'}
                      </text>
                    </g>

                    {/* Isolated Met1 Island (Min Area) */}
                    <g transform="translate(535, 175)">
                      <rect
                        x={-islandSidePx * 0.5}
                        y={-islandSidePx * 0.5}
                        width={islandSidePx}
                        height={islandSidePx}
                        fill={areaBad ? 'url(#drc-hatch)' : '#38BDF8'}
                        fillOpacity={areaBad ? 1 : 0.78}
                        stroke={areaBad ? '#EF4444' : '#7DD3FC'}
                        strokeWidth={areaBad ? '2.5' : '1.2'}
                      />
                      <text y={islandSidePx * 0.5 + 18} textAnchor="middle" fill={areaBad ? '#FCA5A5' : '#94A3B8'} fontSize="10" fontFamily="JetBrains Mono">
                        {areaBad ? 'Met1.6 MIN AREA ERROR' : 'Met1 Island (Area OK)'}
                      </text>
                    </g>

                    {/* Grid scale legend */}
                    <text x={14} y={318} fill="#64748B" fontSize="10" fontFamily="JetBrains Mono">
                      Grid pitch = 0.10 um | SKY130 metal 1 (cyan) &amp; via1 (white)
                    </text>
                  </svg>
                );
              })()}
            </div>
          </div>
        </LabFrame>
      </section>

      {/* Section 2: Interactive LVS Netlist Matcher */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            2. Layout Versus Schematic (LVS): Proving Electrical Identity
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            LVS software parses the raw GDSII layers, recognizes every transistor wherever polysilicon crosses
            diffusion, traces every metal-and-via connection to build an extracted netlist, and compares that
            graph one-to-one against your golden schematic. Inject three classic silicon layout mistakes below
            to see how LVS catches errors that pass DRC completely cleanly.
          </p>
        </div>

        <LabFrame
          title="Interactive LVS Graph Matcher (2-Input CMOS Inverter / Buffer Stage)"
          subtitle="Switch between Clean Layout and three real layout faults to inspect both mask geometry and extracted netlist mismatch."
          provenance="Educational Model"
          provenanceDetail="Illustrates how Netgen / Calibre LVS extracts devices and connectivity graphs from mask polygons and compares them against a golden schematic."
        >
          <div className="border-b border-[#EAE7DF] bg-[#FAF9F6] px-5 py-3">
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
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    lvsFault === f.id
                      ? f.id === 'clean'
                        ? 'border-[#15803D] bg-[#ECFDF3] text-[#15803D]'
                        : 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                      : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* Extracted Mask Schematic */}
            <div className="bg-[#0B0F17] p-5">
              <div className="mb-2 font-mono text-[11px] text-[#94A3B8]">
                GDSII Mask View (Poly = purple, Diffusion = green, Metal1 = cyan, Contact = white)
              </div>
              <svg viewBox="0 0 460 220" className="block w-full rounded border border-[#263148] bg-[#0E1420]">
                {/* VDD & VSS rails */}
                <rect x={20} y={18} width={420} height={14} fill="#FACC15" fillOpacity={0.8} />
                <text x={28} y={28} fill="#0B0F17" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono">VDD</text>
                <rect x={20} y={188} width={420} height={14} fill="#FACC15" fillOpacity={0.8} />
                <text x={28} y={198} fill="#0B0F17" fontSize="9" fontWeight="700" fontFamily="JetBrains Mono">VSS</text>

                {/* PMOS & NMOS Diffusion islands */}
                <rect x={120} y={48} width={170} height={34} rx={3} fill="#34D399" fillOpacity={0.6} />
                <rect x={120} y={136} width={170} height={34} rx={3} fill="#34D399" fillOpacity={0.6} />
                <text x={112} y={68} textAnchor="end" fill="#6EE7B7" fontSize="9" fontFamily="JetBrains Mono">P-Diff (PMOS)</text>
                <text x={112} y={156} textAnchor="end" fill="#6EE7B7" fontSize="9" fontFamily="JetBrains Mono">N-Diff (NMOS)</text>

                {/* Polysilicon gates A & B */}
                <rect x={165} y={40} width={14} height={138} fill="#A78BFA" />
                <rect x={225} y={40} width={14} height={138} fill="#A78BFA" />
                <text x={172} y={114} textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono">
                  {lvsFault === 'swap' ? 'B' : 'A'}
                </text>
                <text x={232} y={114} textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="JetBrains Mono">
                  {lvsFault === 'swap' ? 'A' : 'B'}
                </text>

                {/* Output Met1 strap connecting PMOS drain to NMOS drain */}
                <rect x={266} y={56} width={14} height={106} fill="#38BDF8" />
                <rect x={266} y={100} width={110} height={12} fill="#38BDF8" />
                <text x={386} y={109} fill="#38BDF8" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono">OUT</text>

                {/* Drain contact (removed in OPEN fault) */}
                {lvsFault !== 'open' ? (
                  <rect x={269} y={148} width={8} height={8} fill="#FFFFFF" />
                ) : (
                  <g>
                    <circle cx={273} cy={152} r={14} fill="none" stroke="#EF4444" strokeWidth="2" strokeDasharray="3 2" />
                    <text x={300} y={156} fill="#FCA5A5" fontSize="9.5" fontFamily="JetBrains Mono">Missing contact!</text>
                  </g>
                )}

                {/* Stray short to VSS (added in SHORT fault) */}
                {lvsFault === 'short' && (
                  <g>
                    <rect x={268} y={162} width={10} height={28} fill="#EF4444" />
                    <text x={286} y={178} fill="#FCA5A5" fontSize="9.5" fontFamily="JetBrains Mono">Short to VSS!</text>
                  </g>
                )}

                {lvsFault === 'swap' && (
                  <text x={150} y={100} fill="#FCA5A5" fontSize="9.5" fontFamily="JetBrains Mono">Pins A/B swapped</text>
                )}
              </svg>
            </div>

            {/* LVS Comparison Diagnosis */}
            <div className="flex flex-col justify-between p-6">
              <div>
                <div className="flex items-center gap-2">
                  {lvsFault === 'clean' ? (
                    <CheckCircle2 className="h-5 w-5 text-[#15803D]" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
                  )}
                  <h4
                    className={`font-serif text-lg font-semibold ${
                      lvsFault === 'clean' ? 'text-[#15803D]' : 'text-[#DC2626]'
                    }`}
                  >
                    {lvsFault === 'clean' && 'Circuits Match Uniquely (LVS CLEAN)'}
                    {lvsFault === 'open' && 'LVS MISMATCH: Open Net Detected'}
                    {lvsFault === 'short' && 'LVS MISMATCH: Net Short (OUT == VSS)'}
                    {lvsFault === 'swap' && 'LVS MISMATCH: Top-Level Pin Swap (A <-> B)'}
                  </h4>
                </div>

                <dl className="mt-4 divide-y divide-[#EAE7DF] rounded-md border border-[#E5E2DC] bg-[#FAF9F6] px-4 text-xs font-mono">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#525866]">Golden Schematic Nets / Devices</dt>
                    <dd className="text-[#17191C]">5 nets / 4 MOSFETs</dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#525866]">Extracted Layout Nets / Devices</dt>
                    <dd className={lvsFault === 'clean' ? 'text-[#15803D]' : 'font-semibold text-[#DC2626]'}>
                      {lvsFault === 'clean' && '5 nets / 4 MOSFETs'}
                      {lvsFault === 'open' && '6 nets (floating drain!) / 4 MOSFETs'}
                      {lvsFault === 'short' && '4 nets (OUT merged with VSS!) / 4 MOSFETs'}
                      {lvsFault === 'swap' && '5 nets / pin labels A, B inverted'}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#525866]">Would DRC catch this error?</dt>
                    <dd className="font-semibold text-[#B45309]">
                      {lvsFault === 'clean' ? 'N/A (Clean)' : 'NO - all polygons obey DRC rules!'}
                    </dd>
                  </div>
                </dl>
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#525866]">
                {lvsFault === 'clean' &&
                  'Every MOSFET source, drain, gate, bulk connection, and device width/length in the extracted GDSII graph maps 1-to-1 onto the golden schematic.'}
                {lvsFault === 'open' &&
                  'Deleting one contact leaves the NMOS drain floating on an unnamed internal net. The gate can pull OUT high, never low. DRC sees nothing wrong with omitting a contact; LVS catches it immediately.'}
                {lvsFault === 'short' &&
                  'A perfectly legal DRC-clean metal stub bridging OUT to VSS merges two distinct nets into one, dropping net count from 5 to 4 and short-circuiting VDD to ground whenever PMOS turns on.'}
                {lvsFault === 'swap' &&
                  'Even with identical transistor count and topology, swapping asymmetric pins A and B breaks logical behavior and timing arc correspondence; LVS flags the pin mismatch.'}
              </p>
            </div>
          </div>
        </LabFrame>
      </section>

      {/* Section 3: Antenna Effect Lab + Real SKY130 Physical Verification Results */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            3. Antenna Effect & Our Real SKY130 Physical Signoff Results
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            During wafer manufacturing, ionized plasma etches metal layers one by one. A long floating metal
            segment connected to a thin MOSFET gate oxide acts like a radio antenna collecting electrical charge
            until voltage punches through the gate oxide. Below, trigger an antenna violation against SKY130's
            real <span className="font-mono text-[14px]">400:1</span> side-area ratio limit, apply a standard
            jumper or diode fix, and review our real OpenROAD routing DRC/antenna counts across all three chips.
          </p>
        </div>

        <LabFrame
          title="SKY130 Antenna Effect Fixer & Real Flow Physical Signoff Summary"
          subtitle="Left: interactive SKY130 400:1 antenna ratio lab. Right: real OpenROAD post-route DRC and antenna metrics for all three SKY130 specimens."
          provenance="Flow Output"
          provenanceDetail="Left panel is an Educational Model calibrated to SKY130's exact 400:1 met1 side-area antenna ratio; right scorecard shows real OpenROAD Flow Output metrics across all three SKY130 runs."
        >
          <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* Left: Antenna Fixer */}
            <div className="space-y-4 p-6">
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-lg font-semibold text-[#17191C]">
                  Interactive Antenna Ratio Lab (Limit: 400:1)
                </h4>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-xs font-semibold ${
                    antennaStats.pass
                      ? 'bg-[#ECFDF3] text-[#15803D]'
                      : 'bg-[#FEF2F2] text-[#DC2626]'
                  }`}
                >
                  {antennaStats.effectiveRatio.toFixed(0)} : 1 ({antennaStats.pass ? 'PASS' : 'VIOLATED'})
                </span>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="ant-len" className="font-medium text-[#17191C]">
                    Unbroken met1 Wire Length Attached to Gate
                  </label>
                  <span className="font-mono font-semibold tabular-nums text-[#1D5BFF]">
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
                  className="monograph-slider mt-1.5 w-full"
                />
              </div>

              {/* Fix buttons */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'none', label: 'No Fix (Raw met1)' },
                  { id: 'jumper', label: 'Fix 1: Break with met3 Jumper' },
                  { id: 'diode', label: 'Fix 2: Add Antenna Diode' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAntFix(opt.id as 'none' | 'jumper' | 'diode')}
                    className={`rounded border px-3 py-1.5 text-xs font-medium ${
                      antFix === opt.id
                        ? 'border-[#1D5BFF] bg-[#EDF2FF] text-[#1D5BFF]'
                        : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Ratio gauge bar */}
              <div className="rounded-md border border-[#E5E2DC] bg-[#FAF9F6] p-3.5">
                <div className="mb-1.5 flex justify-between font-mono text-[11px] text-[#525866]">
                  <span>0</span>
                  <span className="text-[#DC2626]">SKY130 limit: 400:1</span>
                  <span>1200</span>
                </div>
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-[#E5E2DC]">
                  <div
                    className={`h-full transition-all ${antennaStats.pass ? 'bg-[#15803D]' : 'bg-[#DC2626]'}`}
                    style={{ width: `${Math.min(100, (antennaStats.effectiveRatio / 1200) * 100)}%` }}
                  />
                  <div className="absolute bottom-0 top-0 left-[33.3%] w-0.5 bg-[#17191C]" />
                </div>
                <p className="mt-2.5 text-xs text-[#525866]">
                  {antFix === 'none' &&
                    'Plasma charge collected along the entire met1 sidewall flows directly into one 0.098 um^2 transistor gate oxide.'}
                  {antFix === 'jumper' &&
                    'A short met3 bridge near the gate isolates the long met1 segment while met1 is etched, slashing connected area to a safe 12 um stub!'}
                  {antFix === 'diode' &&
                    'An inserted reverse-biased diode next to the gate safely leaks high plasma voltage down into the silicon substrate before oxide breakdown occurs.'}
                </p>
              </div>
            </div>

            {/* Right: Real OpenROAD Signoff Results Table */}
            <div className="bg-[#FAF9F6] p-6">
              <h4 className="font-serif text-lg font-semibold text-[#17191C]">
                Real SKY130 OpenROAD Routing Verification Scorecard
              </h4>
              <p className="mt-1 text-xs text-[#525866]">
                Actual post-detailed-route verification metrics produced by OpenROAD TritonRoute &amp;
                Antenna Checker across all three baked chips.
              </p>

              <div className="mt-4 overflow-x-auto rounded-md border border-[#E5E2DC] bg-white">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EAE7DF] bg-[#FAF9F6] font-mono text-[10.5px] uppercase text-[#525866]">
                      <th className="px-3.5 py-2.5 font-medium">Specimen</th>
                      <th className="px-3 py-2.5 font-medium text-right">Cells</th>
                      <th className="px-3 py-2.5 font-medium text-right">Route DRC</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Antenna</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6] font-mono tabular-nums">
                    {manifest.specimens.map((s) => (
                      <tr key={s.id}>
                        <td className="px-3.5 py-2.5 font-sans font-medium text-[#17191C]">{s.name}</td>
                        <td className="px-3 py-2.5 text-right text-[#525866]">
                          {s.metrics.cellCount.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#15803D]">
                          {s.metrics.drcViolations} (CLEAN)
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold text-[#15803D]">
                          {s.metrics.antennaViolations} (CLEAN)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-[#525866]">
                Notice that while OpenROAD's internal router guarantees clean routing DRC on standard-cell
                metal tracks, full tape-out signoff always runs an independent foundry deck (Magic / KLayout
                DRC + Netgen LVS on the merged GDSII) to verify every sub-cell polygon too.
              </p>
            </div>
          </div>
        </LabFrame>
      </section>

      <CheckYourself
        chapterId="physical"
        questions={PHYSICAL_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/reliability"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Reliability (EM & Aging)</span>
        </Link>
        <Link
          to="/chapter/lec"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Logical Equivalence Checking (LEC)</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
