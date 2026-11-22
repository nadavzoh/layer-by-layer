import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Crosshair } from 'lucide-react';
import type { YosysLecData } from '../types/chip';
import { loadYosysLec } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { ACCENTS, INK, SURFACES } from '../design-system';

interface LecChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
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
        label: 'Simulation can only test a tiny fraction of all 2^N input states. Formal LEC uses a miter circuit and a Boolean solver to prove equivalence for every possible input, or to return a counterexample when one exists.',
      },
      { id: 'b', label: 'LEC measures metal wire resistance and setup timing slack.' },
      { id: 'c', label: 'Gate-level simulation cannot read Verilog files.' },
    ],
    correctId: 'a',
    explanation:
      'An adder with two 64-bit inputs has 2^128 input combinations, far more than any simulation could ever run. Formal LEC cuts the design at its flip-flops, which the tools call key points, leaving blocks of pure logic between them, and proves each block identical for every input without a single test vector. On very hard logic a solver can also run out of time and report no answer, which is treated as unproven.',
  },
  {
    id: 'lec-q2',
    prompt:
      'In a miter circuit comparing a Golden netlist output G and a Revised post-route output R via an XOR gate (M = G XOR R), what does it mean when the SAT solver returns "UNSAT" for the query M == 1?',
    options: [
      { id: 'a', label: 'The solver timed out and could not decide.' },
      {
        id: 'b',
        label: 'No input assignment exists anywhere that makes G differ from R - the two circuits are logically equivalent.',
      },
      { id: 'c', label: 'A counterexample bug was found.' },
    ],
    correctId: 'b',
    explanation:
      'The SAT solver tries its hardest to make the miter XOR output equal 1 (meaning Gold != Revised). When it proves that M == 1 is UNSATISFIABLE (UNSAT), no disagreement can ever occur for any input bit pattern.',
  },
  {
    id: 'lec-q3',
    prompt:
      'The clean run ends with "Of those cells 8 are proven and 0 are unproven." Suppose a later run of the same check ended with "7 are proven and 1 are unproven." What should the team conclude?',
    options: [
      { id: 'a', label: 'The designs are equivalent enough: 7 of 8 is a pass.' },
      {
        id: 'b',
        label: 'Equivalence is not established. Either the two designs really differ at that point or the solver could not finish, and it has to be resolved before signoff.',
      },
      { id: 'c', label: 'One flip-flop was removed from the design, which is harmless.' },
    ],
    correctId: 'b',
    explanation:
      'A formal check passes only when every compared point is proven. One unproven point means the tool has no proof there. It may have found a real difference, in which case it can print the inputs that expose it, or it may have run out of effort on hard logic. Either way the netlist is not signed off until that point is explained.',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'lec-q1': 'miter',
  'lec-q2': 'miter',
  'lec-q3': 'proof',
};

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
    label: 'Valid Rewrite: De Morgan NOR',
    formula: '!( !(a ^ b) | !en )',
    description:
      "Synthesis replaced the AND gate with a NOR gate fed by inverted inputs, which De Morgan's rule says is the same function. The structure changed; the truth table is identical.",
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
      'A mis-wired tie cell tied the enable pin to VSS (0). The result still agrees with the golden circuit on 6 of the 8 input combinations, every one where en = 0 or a equals b, so most random tests pass.',
    evalFn: () => 0,
  },
];

function evalGold(a: number, b: number, en: number): number {
  return ((a ^ b) & en) & 1;
}

export function LecChapterPage({ pageSlug, completedChapters, onChapterCompleted }: LecChapterPageProps) {
  const [yosys, setYosys] = useState<YosysLecData | null>(null);
  const [yosysTab, setYosysTab] = useState<'pass' | 'fail'>('pass');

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

  const { topic, page, isFirst } = findTopicPage('equivalence', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = LEC_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            Between the RTL and the finished chip, the tools rewrite the circuit many times over. Synthesis
            turns the RTL description into a netlist, a list of gates and the wires between them. Later steps
            add clock buffers, resize gates, and apply late hand edits called engineering change orders (ECOs).{' '}
            <strong className="text-ds-ink">Logical Equivalence Checking (LEC)</strong> proves that the final
            netlist, taken after routing, still computes the same Boolean function as the golden RTL for every
            possible input. It does so with a SAT solver, a program that either finds an input that makes a
            logic expression true or proves that no such input exists.
          </p>
        ) : undefined
      }
    >

      {isFirst && (
        <DomainDossier
          question="After synthesis, clock tree synthesis, and timing ECOs have reshaped the gates, does the final gate-level netlist still compute exactly what the golden RTL describes?"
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
      )}

      {/* Section 1: Interactive Miter Circuit & SAT Counterexample Lab */}
      {page.slug === 'miter' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              How do you prove two totally different gate networks compute the exact same logic? LEC ties the
              same inputs into both the <strong className="text-ds-ink">Golden</strong> and{' '}
              <strong className="text-ds-ink">Revised</strong> circuits, and feeds their outputs into a single{' '}
              <strong className="text-ds-ink">Miter XOR</strong> gate. If a SAT solver proves the XOR can never
              output <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">1</code> (<strong className="text-ds-mint-deep">UNSAT</strong>),
              the designs are equivalent. If even one combination produces <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">1</code>,
              that input is the counterexample that exposes the bug.
            </p>
          </div>

          <LabFrame
            title="Interactive Miter Circuit & SAT Counterexample Explorer"
            subtitle="Choose a Revised Netlist variant, flip input bits a/b/en, or click Jump to Counterexample to watch the Miter XOR trip."
            provenance="Educational Model"
            provenanceDetail="Interactive 3-input Boolean cone (out = (a ^ b) & en) showing how a Miter XOR + SAT proof separates valid synthesis rewrites from functional bugs."
          >
            <div className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {VARIANTS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setVariantId(v.id)}
                      className={`rounded-[9px] border-[1.5px] px-3.5 py-2 font-ds-mono text-xs font-bold transition-colors ${
                        variantId === v.id
                          ? v.id.startsWith('bug')
                            ? 'border-ds-ink-line bg-ds-rose text-ds-ink shadow-ds-chip'
                            : 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                          : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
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
                    className="inline-flex items-center gap-1.5 rounded-[10px] border-[1.5px] border-ds-ink-line bg-ds-rose px-3.5 py-2 font-ds-mono text-xs font-bold text-ds-ink shadow-ds-chip hover:bg-[#FCC2CB]"
                  >
                    <Crosshair className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Jump to SAT Counterexample</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[1.25fr_0.75fr] lg:divide-x-[1.5px] lg:divide-y-0">
              <div className="p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-ds-mono font-bold text-ds-muted">Test Input Vector:</span>
                    {[
                      { name: 'a', val: inA, toggle: () => setInA((x) => 1 - x) },
                      { name: 'b', val: inB, toggle: () => setInB((x) => 1 - x) },
                      { name: 'en', val: inEn, toggle: () => setInEn((x) => 1 - x) },
                    ].map((pin) => (
                      <button
                        key={pin.name}
                        type="button"
                        onClick={pin.toggle}
                        className={`rounded-[8px] border-[1.5px] px-3 py-2 font-ds-mono text-xs font-bold tabular-nums transition-colors ${
                          pin.val
                            ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                            : 'border-ds-line bg-ds-draft text-ds-muted hover:border-ds-ink-line'
                        }`}
                      >
                        {pin.name} = {pin.val}
                      </button>
                    ))}
                  </div>

                  <span
                    className={`ds-badge ${
                      isEquivalent ? 'bg-ds-mint text-ds-ink' : 'bg-ds-rose text-ds-ink'
                    }`}
                  >
                    {isEquivalent ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-ds-mint-deep" />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5 text-[#991B1B]" />
                    )}
                    {isEquivalent ? 'PROVEN EQUIVALENT (UNSAT)' : 'NON-EQUIVALENT (SAT BUG)'}
                  </span>
                </div>

                <svg viewBox="0 0 660 244" className="block w-full rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft">
                  <rect x={18} y={56} width={104} height={128} rx={10} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth="1.6" />
                  <text x={70} y={80} textAnchor="middle" fill={INK.muted} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    INPUTS
                  </text>
                  <text x={70} y={110} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    a = {inA}
                  </text>
                  <text x={70} y={136} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    b = {inB}
                  </text>
                  <text x={70} y={162} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    en = {inEn}
                  </text>

                  <path d="M 122 100 L 160 100 L 160 66 L 190 66" fill="none" stroke={SURFACES.inkLine} strokeWidth="1.8" />
                  <path d="M 122 140 L 160 140 L 160 174 L 190 174" fill="none" stroke={SURFACES.inkLine} strokeWidth="1.8" />

                  <rect x={190} y={28} width={224} height={78} rx={10} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth="1.8" />
                  <rect x={190} y={28} width={224} height={24} rx={8} fill={ACCENTS.sky} stroke={SURFACES.inkLine} strokeWidth="1.4" />
                  <text x={204} y={44} fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
                    GOLDEN RTL CONE
                  </text>
                  <text x={204} y={72} fill={INK.primary} fontSize="12" fontFamily="JetBrains Mono, monospace">
                    out_g = (a ^ b) &amp; en
                  </text>
                  <text x={204} y={94} fill={INK.muted} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                    Output: <tspan fontWeight="700" fill={INK.skyLabel}>{goldOut}</tspan>
                  </text>

                  <rect
                    x={190}
                    y={134}
                    width={224}
                    height={78}
                    rx={10}
                    fill={SURFACES.sheet}
                    stroke={SURFACES.inkLine}
                    strokeWidth="1.8"
                  />
                  <rect
                    x={190}
                    y={134}
                    width={224}
                    height={24}
                    rx={8}
                    fill={isEquivalent ? ACCENTS.mint : ACCENTS.rose}
                    stroke={SURFACES.inkLine}
                    strokeWidth="1.4"
                  />
                  <text
                    x={204}
                    y={150}
                    fill={INK.primary}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    REVISED POST-ROUTE CONE
                  </text>
                  <text x={204} y={178} fill={INK.primary} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                    {variant.formula}
                  </text>
                  <text x={204} y={200} fill={INK.muted} fontSize="11.5" fontFamily="JetBrains Mono, monospace">
                    Output:{' '}
                    <tspan fontWeight="700" fill={miterOut ? '#991B1B' : ACCENTS.mintDeep}>
                      {revOut}
                    </tspan>
                  </text>

                  <path
                    d="M 414 66 L 460 66 L 460 106 L 492 106"
                    fill="none"
                    stroke={goldOut ? INK.skyLabel : SURFACES.line}
                    strokeWidth="2.4"
                  />
                  <path
                    d="M 414 174 L 460 174 L 460 134 L 492 134"
                    fill="none"
                    stroke={miterOut ? '#991B1B' : revOut ? ACCENTS.mintDeep : SURFACES.line}
                    strokeWidth="2.4"
                  />

                  <rect
                    x={492}
                    y={84}
                    width={150}
                    height={72}
                    rx={12}
                    fill={miterOut ? ACCENTS.rose : ACCENTS.mint}
                    stroke={SURFACES.inkLine}
                    strokeWidth="2"
                  />
                  <text
                    x={567}
                    y={110}
                    textAnchor="middle"
                    fill={INK.primary}
                    fontSize="11.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    MITER XOR
                  </text>
                  <text
                    x={567}
                    y={138}
                    textAnchor="middle"
                    fill={miterOut ? '#991B1B' : ACCENTS.mintDeep}
                    fontSize="15"
                    fontWeight="800"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    M = {miterOut} {miterOut ? '(BUG)' : '(OK)'}
                  </text>
                </svg>

                <div className="ds-note mt-4 text-xs leading-relaxed">{variant.description}</div>
              </div>

              <div className="bg-ds-draft p-5">
                <div className="mb-2.5 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
                  All 2^3 = 8 Input States (Click row)
                </div>
                <div className="overflow-hidden rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet">
                  <table className="w-full border-collapse text-center font-ds-mono text-xs tabular-nums">
                    <thead>
                      <tr className="border-b-[1.5px] border-ds-line bg-ds-draft text-xs font-bold text-ds-muted">
                        <th className="py-2.5">a</th>
                        <th className="py-2.5">b</th>
                        <th className="py-2.5">en</th>
                        <th className="py-2.5">Gold</th>
                        <th className="py-2.5">Rev</th>
                        <th className="py-2.5">Miter</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ds-line">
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
                                ? 'bg-ds-mint font-bold text-ds-ink'
                                : r.miter
                                  ? 'bg-ds-rose/60 hover:bg-ds-rose'
                                  : 'hover:bg-ds-draft'
                            }`}
                          >
                            <td className="py-2">{r.a}</td>
                            <td className="py-2">{r.b}</td>
                            <td className="py-2">{r.en}</td>
                            <td className="py-2 font-bold text-ds-sky-ink">{r.gold}</td>
                            <td className="py-2 font-bold text-ds-ink">{r.rev}</td>
                            <td
                              className={`py-2 font-bold ${
                                r.miter ? 'text-[#991B1B]' : 'text-ds-mint-deep'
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
      )}

      {/* Section 2: Real Yosys Formal Proof */}
      {page.slug === 'proof' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              We ran Yosys formal equivalence directly on our actual SKY130{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">micro_pipe</code> design: first proving our handwritten
              Verilog RTL (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">micro_pipe.v</code>) formally equivalent to the
              actual 56-cell post-route SKY130 netlist (<code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">6_final.v</code>),
              and then injecting a single gate bug (swapping one{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">sky130_fd_sc_hd__xor2_1</code> cell to{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">xnor2_1</code>) to watch the SAT solver catch it.
            </p>
            <p className="mt-3 text-[16px] text-ds-ink-body">
              Two things to look for in the log. In the clean run, Yosys marks each point where the two designs
              must agree as an <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">$equiv</code> cell and reports how many are
              proven. Because flip-flops carry values from one clock cycle to the next, the proof works by
              induction over cycles, and here it needs two steps. In the bug run, the solver reports that the
              miter can be satisfied, which means it found inputs for which the two designs differ, and it
              prints them.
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
              <div className="p-8 text-center font-ds-mono text-xs text-[#B8C4D8]">
                Loading Yosys formal proof transcript...
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-scope-border bg-ds-scope-panel px-5 py-3.5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setYosysTab('pass')}
                      className={`inline-flex items-center gap-1.5 rounded-[9px] border px-3.5 py-2 font-ds-mono text-xs font-bold transition-colors ${
                        yosysTab === 'pass'
                          ? 'border-ds-mint bg-ds-mint text-ds-ink'
                          : 'border-ds-scope-border bg-ds-scope-bg text-[#B8C4D8] hover:text-white'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Run 1: Golden RTL vs. Post-Route 6_final.v (PROVEN)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setYosysTab('fail')}
                      className={`inline-flex items-center gap-1.5 rounded-[9px] border px-3.5 py-2 font-ds-mono text-xs font-bold transition-colors ${
                        yosysTab === 'fail'
                          ? 'border-[#FCA5A5] bg-ds-rose text-ds-ink'
                          : 'border-ds-scope-border bg-ds-scope-bg text-[#B8C4D8] hover:text-white'
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Run 2: 1-Gate Bug Injected (SAT COUNTEREXAMPLE)</span>
                    </button>
                  </div>

                  <span className="font-ds-mono text-xs text-[#B8C4D8]">
                    {yosysTab === 'pass'
                      ? 'equiv_induct: 8 / 8 $equiv cells PROVEN'
                      : 'minisat: FAIL counterexample discovered in < 0.1s'}
                  </span>
                </div>

                <div className="p-5">
                  <pre className="silicon-scroll max-h-96 overflow-auto rounded-[12px] border border-ds-scope-border bg-[#070A10] p-4 font-ds-mono text-xs leading-relaxed text-[#E2E8F0]">
                    {yosysTab === 'pass' ? yosys.passLog : yosys.failLog}
                  </pre>
                </div>
              </div>
            )}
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
