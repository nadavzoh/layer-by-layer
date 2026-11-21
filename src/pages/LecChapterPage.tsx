import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, Crosshair } from 'lucide-react';
import type { YosysLecData } from '../types/chip';
import { loadYosysLec } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface LecChapterPageProps {
  onChapterCompleted: (chapterId: string) => void;
}

const LEC_QUESTIONS: CheckQuestion[] = [
  {
    id: 'lec-q1',
    prompt:
      'Why do chip teams run formal Logical Equivalence Checking (LEC) instead of relying purely on RTL and gate-level simulation testbenches after synthesis and physical optimization?',
    options: [
      {
        id: 'a',
        label: 'Simulation can only test a tiny fraction of all 2^N input states. Formal LEC uses a miter circuit and Boolean SAT/BDD solvers to mathematically prove 100% equivalence for EVERY possible input vector - or immediately print a counterexample.',
      },
      { id: 'b', label: 'LEC measures metal wire resistance and setup timing slack.' },
      { id: 'c', label: 'Gate-level simulation cannot read Verilog files.' },
    ],
    correctId: 'a',
    explanation:
      'A 64-bit datapath has more input combinations than atoms in the observable universe. Formal LEC breaks the chip at flip-flop boundaries ("key points") and mathematically proves every combinational logic cone identical across all 2^N combinations without writing a single test vector.',
  },
  {
    id: 'lec-q2',
    prompt:
      'In a miter circuit comparing a Golden netlist output G and a Revised post-route output R via an XOR gate (M = G XOR R), what does it mean when the SAT solver returns "UNSAT" for the query M == 1?',
    options: [
      { id: 'a', label: 'The solver timed out and could not decide.' },
      {
        id: 'b',
        label: 'No input assignment exists anywhere that makes G differ from R - the two circuits are 100% logically equivalent.',
      },
      { id: 'c', label: 'A counterexample bug was found.' },
    ],
    correctId: 'b',
    explanation:
      'The SAT solver tries its hardest to make the miter XOR output equal 1 (meaning Gold != Revised). When it proves that M == 1 is UNSATISFIABLE (UNSAT), no disagreement can ever occur for any input bit pattern.',
  },
];

type VariantId = 'valid_nand' | 'valid_eco' | 'bug_xnor' | 'bug_stuck_en';

interface VariantSpec {
  id: VariantId;
  label: string;
  formula: string;
  description: string;
  evalFn: (a: number, b: number, en: number) => number;
}

const VARIANTS: VariantSpec[] = [
  {
    id: 'valid_nand',
    label: 'Valid Rewrite: De Morgan NAND/INV',
    formula: '!( !(a ^ b) | !en )',
    description:
      'Synthesis replaced AND2 with inverted-input NOR/NAND standard cells for better drive strength. Structure changed, truth table is identical.',
    evalFn: (a, b, en) => ((a ^ b) & en) & 1,
  },
  {
    id: 'valid_eco',
    label: 'Valid Timing ECO: Inserted Buffer Chain',
    formula: 'buf(buf((a ^ b) & en))',
    description:
      'Physical optimization inserted double inverters / repeater buffers on a long routed wire to fix slew and hold time without changing logic.',
    evalFn: (a, b, en) => ((a ^ b) & en) & 1,
  },
  {
    id: 'bug_xnor',
    label: 'Injected Bug: XOR Flipped to XNOR',
    formula: '(!(a ^ b)) & en',
    description:
      'A bad manual ECO or library cell swap replaced sky130_fd_sc_hd__xor2_1 with xnor2_1. Only fails when en = 1.',
    evalFn: (a, b, en) => ((~(a ^ b) & 1) & en) & 1,
  },
  {
    id: 'bug_stuck_en',
    label: 'Injected Bug: Broken Enable Tie-Low',
    formula: '(a ^ b) & 0',
    description:
      'A mis-wired tie cell tied the enable pin to VSS (0). Passes half of all random tests where en = 0 or a == b, yet fails silently otherwise!',
    evalFn: () => 0,
  },
];

function evalGold(a: number, b: number, en: number): number {
  return ((a ^ b) & en) & 1;
}

export function LecChapterPage({ onChapterCompleted }: LecChapterPageProps) {
  const [yosys, setYosys] = useState<YosysLecData | null>(null);
  const [yosysTab, setYosysTab] = useState<'pass' | 'fail'>('pass');

  // Miter interactive lab state
  const [variantId, setVariantId] = useState<VariantId>('bug_xnor');
  const [inA, setInA] = useState(1);
  const [inB, setInB] = useState(0);
  const [inEn, setInEn] = useState(1);

  useEffect(() => {
    let cancelled = false;
    loadYosysLec().then((d) => {
      if (!cancelled) setYosys(d);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const variant = VARIANTS.find((v) => v.id === variantId) ?? VARIANTS[0];

  const truthTable = useMemo(() => {
    const rows: { a: number; b: number; en: number; gold: number; rev: number; miter: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i >> 2) & 1;
      const b = (i >> 1) & 1;
      const en = i & 1;
      const gold = evalGold(a, b, en);
      const rev = variant.evalFn(a, b, en);
      rows.push({ a, b, en, gold, rev, miter: gold ^ rev });
    }
    return rows;
  }, [variant]);

  const firstCounterexample = truthTable.find((r) => r.miter === 1) ?? null;
  const goldOut = evalGold(inA, inB, inEn);
  const revOut = variant.evalFn(inA, inB, inEn);
  const miterOut = goldOut ^ revOut;
  const isEquivalent = firstCounterexample === null;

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
          Logical Equivalence Checking (LEC)
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          Between RTL and final routed silicon, automated synthesis, clock-tree insertion, buffer cloning,
          and manual timing ECOs rewrite your circuit thousands of times.{' '}
          <strong className="text-[#17191C]">Logical Equivalence Checking (LEC)</strong> uses mathematical
          Boolean proof engines (SAT solvers) to guarantee that the final post-route gate netlist still
          computes the exact same Boolean function as your golden RTL for every possible input state.
        </p>
      </header>

      <DomainDossier
        question="After synthesis, scan insertion, clock tree synthesis, and timing ECOs have reshaped the gates, is our final gate-level netlist 100% mathematically equivalent to the golden RTL?"
        flowPosition="Runs twice: first right after Logic Synthesis (RTL vs. Synthesized Netlist), and again at Signoff after final Routing & ECOs (RTL vs. Post-Route Netlist)."
        inputsOutputs={{
          inputs: [
            'Golden Reference Design (RTL .v or Pre-ECO Netlist)',
            'Revised Implementation (Post-Route Gate Netlist 6_final.v)',
            'Standard-Cell Functional Models (sky130_fd_sc_hd.v)',
          ],
          outputs: [
            'Formal Equivalence Proof Verdict (PROVEN / NON-EQUIVALENT)',
            'Matched Key-Point Map (Flip-Flops & Primary Outputs)',
            'Exact SAT Counterexample Input Vector (when failing)',
          ],
        }}
        tools={{
          category: 'Formal Logical Equivalence Checker (SAT / BDD)',
          openSource: 'Yosys (equiv_make / equiv_induct / miter + sat), SymbiYosys',
          commercialExamples: 'Formality (Synopsys), Conformal LEC (Cadence)',
        }}
        realResults="A proof log certifying that every state-holding register and primary output cone is formally UNSAT on the miter XOR - or an exact failing bit vector pinpointing the broken gate."
      />

      {/* Section 1: Interactive Miter Circuit & SAT Counterexample Lab */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            How Formal Proof Works: The Miter XOR Circuit
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            How do you prove two totally different gate networks compute the exact same logic? LEC ties the
            same inputs into both the <strong className="text-[#17191C]">Golden</strong> and{' '}
            <strong className="text-[#17191C]">Revised</strong> circuits, and feeds their outputs into a single{' '}
            <strong className="text-[#17191C]">Miter XOR</strong> gate. If a SAT solver proves the XOR can never
            output <span className="font-mono text-[14px]">1</span> (<strong className="text-[#15803D]">UNSAT</strong>),
            the designs are 100% equivalent. If even one combination produces <span className="font-mono text-[14px]">1</span>,
            that exact vector is your bug's counterexample!
          </p>
        </div>

        <LabFrame
          title="Interactive Miter Circuit & SAT Counterexample Explorer"
          subtitle="Choose a Revised Netlist variant, flip input bits a/b/en, or click Jump to Counterexample to watch the Miter XOR trip."
          provenance="Educational Model"
          provenanceDetail="Interactive 3-input Boolean cone (out = (a ^ b) & en) showing how a Miter XOR + SAT proof separates valid synthesis rewrites from functional bugs."
        >
          <div className="border-b border-[#EAE7DF] bg-[#FAF9F6] px-5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {VARIANTS.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantId(v.id)}
                    className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      variantId === v.id
                        ? v.id.startsWith('bug')
                          ? 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]'
                          : 'border-[#15803D] bg-[#ECFDF3] text-[#15803D]'
                        : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              {firstCounterexample && (
                <button
                  type="button"
                  onClick={() => {
                    setInA(firstCounterexample.a);
                    setInB(firstCounterexample.b);
                    setInEn(firstCounterexample.en);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#DC2626] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C]"
                >
                  <Crosshair className="h-3.5 w-3.5" strokeWidth={1.8} />
                  <span>Jump to SAT Counterexample</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[1.25fr_0.75fr] lg:divide-x lg:divide-y-0">
            {/* Left: Interactive Miter Schematic + Bit Toggles */}
            <div className="p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-[#525866]">Test Input Vector:</span>
                  {[
                    { name: 'a', val: inA, toggle: () => setInA((x) => 1 - x) },
                    { name: 'b', val: inB, toggle: () => setInB((x) => 1 - x) },
                    { name: 'en', val: inEn, toggle: () => setInEn((x) => 1 - x) },
                  ].map((pin) => (
                    <button
                      key={pin.name}
                      type="button"
                      onClick={pin.toggle}
                      className={`rounded border px-2.5 py-1 font-mono text-xs font-semibold tabular-nums transition-colors ${
                        pin.val
                          ? 'border-[#1D5BFF] bg-[#1D5BFF] text-white'
                          : 'border-[#DFDCD4] bg-[#FAF9F6] text-[#525866]'
                      }`}
                    >
                      {pin.name} = {pin.val}
                    </button>
                  ))}
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 font-mono text-xs font-semibold ${
                    isEquivalent
                      ? 'bg-[#ECFDF3] text-[#15803D]'
                      : 'bg-[#FEF2F2] text-[#DC2626]'
                  }`}
                >
                  {isEquivalent ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5" />
                  )}
                  {isEquivalent ? 'PROVEN EQUIVALENT (UNSAT)' : 'NON-EQUIVALENT (SAT BUG FOUND)'}
                </span>
              </div>

              {/* SVG Miter Diagram */}
              <svg viewBox="0 0 640 230" className="block w-full rounded-md border border-[#E5E2DC] bg-[#FAF9F6]">
                {/* Shared Inputs Box */}
                <rect x={18} y={56} width={96} height={116} rx={6} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
                <text x={66} y={76} textAnchor="middle" fill="#757C8A" fontSize="9.5" fontFamily="JetBrains Mono">
                  SHARED INPUTS
                </text>
                <text x={66} y={104} textAnchor="middle" fill="#17191C" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono">
                  a = {inA}
                </text>
                <text x={66} y={128} textAnchor="middle" fill="#17191C" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono">
                  b = {inB}
                </text>
                <text x={66} y={152} textAnchor="middle" fill="#17191C" fontSize="12" fontWeight="700" fontFamily="JetBrains Mono">
                  en = {inEn}
                </text>

                {/* Fanout wires to Golden & Revised */}
                <path d="M 114 96 L 154 96 L 154 64 L 186 64" fill="none" stroke="#64748B" strokeWidth="1.8" />
                <path d="M 114 134 L 154 134 L 154 166 L 186 166" fill="none" stroke="#64748B" strokeWidth="1.8" />

                {/* Golden Reference Cone */}
                <rect x={186} y={28} width={210} height={72} rx={6} fill="#FFFFFF" stroke="#1D5BFF" strokeWidth="1.8" />
                <text x={200} y={48} fill="#1D5BFF" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono">
                  GOLDEN RTL CONE
                </text>
                <text x={200} y={68} fill="#17191C" fontSize="11.5" fontFamily="JetBrains Mono">
                  out_g = (a ^ b) &amp; en
                </text>
                <text x={200} y={87} fill="#525866" fontSize="10" fontFamily="JetBrains Mono">
                  Current output: <tspan fontWeight="700" fill="#1D5BFF">{goldOut}</tspan>
                </text>

                {/* Revised Gate Cone */}
                <rect
                  x={186}
                  y={130}
                  width={210}
                  height={72}
                  rx={6}
                  fill="#FFFFFF"
                  stroke={isEquivalent ? '#15803D' : '#DC2626'}
                  strokeWidth="1.8"
                />
                <text
                  x={200}
                  y={150}
                  fill={isEquivalent ? '#15803D' : '#DC2626'}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono"
                >
                  REVISED POST-ROUTE CONE
                </text>
                <text x={200} y={170} fill="#17191C" fontSize="11" fontFamily="JetBrains Mono">
                  {variant.formula}
                </text>
                <text x={200} y={189} fill="#525866" fontSize="10" fontFamily="JetBrains Mono">
                  Current output:{' '}
                  <tspan fontWeight="700" fill={miterOut ? '#DC2626' : '#15803D'}>
                    {revOut}
                  </tspan>
                </text>

                {/* Wires into Miter XOR */}
                <path
                  d="M 396 64 L 446 64 L 446 102 L 478 102"
                  fill="none"
                  stroke={goldOut ? '#1D5BFF' : '#94A3B8'}
                  strokeWidth="2.2"
                />
                <path
                  d="M 396 166 L 446 166 L 446 128 L 478 128"
                  fill="none"
                  stroke={miterOut ? '#DC2626' : revOut ? '#15803D' : '#94A3B8'}
                  strokeWidth="2.2"
                />

                {/* Miter XOR Box */}
                <rect
                  x={478}
                  y={84}
                  width={142}
                  height={62}
                  rx={8}
                  fill={miterOut ? '#FEF2F2' : '#ECFDF3'}
                  stroke={miterOut ? '#DC2626' : '#15803D'}
                  strokeWidth="2"
                />
                <text
                  x={549}
                  y={106}
                  textAnchor="middle"
                  fill={miterOut ? '#DC2626' : '#15803D'}
                  fontSize="10"
                  fontWeight="700"
                  fontFamily="JetBrains Mono"
                >
                  MITER XOR
                </text>
                <text
                  x={549}
                  y={131}
                  textAnchor="middle"
                  fill={miterOut ? '#DC2626' : '#15803D'}
                  fontSize="15"
                  fontWeight="700"
                  fontFamily="JetBrains Mono"
                >
                  M = {miterOut} {miterOut ? '(BUG!)' : '(MATCH)'}
                </text>
              </svg>

              <p className="mt-3 text-xs leading-relaxed text-[#525866]">{variant.description}</p>
            </div>

            {/* Right: Exhaustive Truth Table Proof */}
            <div className="bg-[#FAF9F6] p-5">
              <div className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#525866]">
                All 2^3 = 8 Input States (Click any row to drive circuit)
              </div>
              <div className="overflow-hidden rounded-md border border-[#E5E2DC] bg-white">
                <table className="w-full border-collapse text-center font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#EAE7DF] bg-[#FAF9F6] text-[10.5px] text-[#525866]">
                      <th className="py-2">a</th>
                      <th className="py-2">b</th>
                      <th className="py-2">en</th>
                      <th className="py-2">Gold</th>
                      <th className="py-2">Rev</th>
                      <th className="py-2">Miter</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE6]">
                    {truthTable.map((r, idx) => {
                      const active = r.a === inA && r.b === inB && r.en === inEn;
                      return (
                        <tr
                          key={idx}
                          onClick={() => {
                            setInA(r.a);
                            setInB(r.b);
                            setInEn(r.en);
                          }}
                          className={`cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EDF2FF] font-semibold'
                              : r.miter
                                ? 'bg-[#FEF2F2]/70 hover:bg-[#FEF2F2]'
                                : 'hover:bg-[#FAF9F6]'
                          }`}
                        >
                          <td className="py-1.5">{r.a}</td>
                          <td className="py-1.5">{r.b}</td>
                          <td className="py-1.5">{r.en}</td>
                          <td className="py-1.5 text-[#1D5BFF]">{r.gold}</td>
                          <td className="py-1.5 text-[#17191C]">{r.rev}</td>
                          <td
                            className={`py-1.5 font-semibold ${
                              r.miter ? 'text-[#DC2626]' : 'text-[#15803D]'
                            }`}
                          >
                            {r.miter ? '1 FAIL' : '0'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </LabFrame>
      </section>

      {/* Section 2: Real Yosys Formal Proof on our SKY130 micro_pipe */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Real Yosys Formal Proof on Our SKY130 Micro-Circuit
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            We ran Yosys formal equivalence directly on our actual SKY130{' '}
            <span className="font-mono text-[14px]">micro_pipe</span> design: first proving our handwritten
            Verilog RTL (<span className="font-mono text-[14px]">micro_pipe.v</span>) formally equivalent to the
            actual 56-cell post-route SKY130 netlist (<span className="font-mono text-[14px]">6_final.v</span>),
            and then injecting a single gate bug (swapping one{' '}
            <span className="font-mono text-[14px]">sky130_fd_sc_hd__xor2_1</span> cell to{' '}
            <span className="font-mono text-[14px]">xnor2_1</span>) to watch the SAT solver catch it instantly.
          </p>
        </div>

        <LabFrame
          title="Real Yosys Formal LEC Proof & SAT Counterexample Log"
          subtitle="Toggle between the clean post-route formal proof and the 1-gate injected bug run."
          provenance="Flow Output"
          provenanceDetail={`Executed directly in ${yosys?.tool ?? 'Yosys'} comparing micro_pipe.v against post-route 6_final.v with SKY130 standard-cell functional Verilog models.`}
          dark
        >
          {!yosys ? (
            <div className="p-8 text-center font-mono text-xs text-[#94A3B8]">
              Loading Yosys formal proof transcript...
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] bg-[#0F1521] px-5 py-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setYosysTab('pass')}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      yosysTab === 'pass'
                        ? 'border-[#15803D] bg-[#15803D]/25 text-[#86EFAC]'
                        : 'border-[#263148] bg-[#141C2B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Run 1: Golden RTL vs. Post-Route 6_final.v (PROVEN)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setYosysTab('fail')}
                    className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      yosysTab === 'fail'
                        ? 'border-[#DC2626] bg-[#DC2626]/25 text-[#FCA5A5]'
                        : 'border-[#263148] bg-[#141C2B] text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>Run 2: 1-Gate Bug Injected (SAT COUNTEREXAMPLE)</span>
                  </button>
                </div>

                <span className="font-mono text-[11px] text-[#94A3B8]">
                  {yosysTab === 'pass'
                    ? 'equiv_induct: 8 / 8 $equiv cells PROVEN'
                    : 'minisat: FAIL counterexample discovered in < 0.1s'}
                </span>
              </div>

              <div className="p-5">
                <pre className="silicon-scroll max-h-96 overflow-auto rounded border border-[#1E293B] bg-[#070A10] p-4 font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                  {yosysTab === 'pass' ? yosys.passLog : yosys.failLog}
                </pre>
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      <CheckYourself
        chapterId="lec"
        questions={LEC_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/physical"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Physical Verification (DRC, LVS, Antenna)</span>
        </Link>
        <Link
          to="/explorer"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Explore the Full 2D &amp; 3D Silicon Workbench</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
