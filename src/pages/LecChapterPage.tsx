import { useMemo, useState } from 'react';
import { CheckCircle2, AlertTriangle, Crosshair } from 'lucide-react';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { PROSE, SectionHeading } from '../components/course/prose';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code, Equation, MathFormula } from '../components/course/format';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../design-system';

interface LecChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

const LEC_QUESTIONS: CheckQuestion[] = [
  {
    id: 'lec-q1',
    prompt:
      'Why do chip teams run formal Logical Equivalence Checking (LEC) instead of relying purely on simulation tests after synthesis and place and route?',
    options: [
      {
        id: 'a',
        label: 'Simulation tests only a tiny fraction of all possible inputs. Formal LEC proves Boolean identity across every possible input, or returns a concrete counterexample.',
      },
      { id: 'b', label: 'LEC measures metal wire resistance and setup timing slack.' },
      { id: 'c', label: 'Simulators cannot read gate-level Verilog files.' },
    ],
    correctId: 'a',
    explanation:
      'A 64-bit datapath has more input combinations than simulation could ever exhaust. Formal LEC splits the circuit at flip-flops and proves every combinational cone identical for all inputs without test vectors.',
  },
  {
    id: 'lec-q2',
    prompt:
      'An equivalence run finishes with 499 compare points proven and 1 point marked unproven (aborted). What should the team conclude?',
    options: [
      { id: 'a', label: '499 out of 500 is close enough to sign off.' },
      {
        id: 'b',
        label: 'Equivalence is not established. An unproven point could hide a real bug or a solver timeout and must be resolved before signoff.',
      },
      { id: 'c', label: 'One flip-flop was harmlessly optimized away.' },
    ],
    correctId: 'b',
    explanation:
      'Formal signoff requires every compare point to be proven equivalent. Unproven points are treated as open blockers until debugged or restructured so the solver can finish.',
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
    label: 'Valid Rewrite: De Morgan NOR',
    formula: '!( !(a ^ b) | !en )',
    description:
      "Synthesis replaced the AND gate with a NOR gate fed by inverted inputs, which De Morgan's rule says is the same function. The gate structure changed; the truth table is identical.",
    evalFn: (a, b, en) => ((a ^ b) & en) & 1,
  },
  {
    id: 'valid_eco',
    label: 'Valid Timing ECO: Inserted Buffers',
    formula: 'buf(buf((a ^ b) & en))',
    description:
      'Physical optimization inserted repeater buffers on a long routed wire to fix slew and hold time without changing the Boolean function.',
    evalFn: (a, b, en) => ((a ^ b) & en) & 1,
  },
  {
    id: 'bug_xnor',
    label: 'Injected Bug: XOR Flipped to XNOR',
    formula: '(!(a ^ b)) & en',
    description:
      'A bad manual late edit swapped an XOR gate for an XNOR gate. It matches whenever en = 0 and fails whenever en = 1.',
    evalFn: (a, b, en) => ((~(a ^ b) & 1) & en) & 1,
  },
  {
    id: 'bug_stuck_en',
    label: 'Injected Bug: Broken Enable Tie-Low',
    formula: '(a ^ b) & 0',
    description:
      'A mis-wired tie cell tied enable to ground (0). It still agrees with the golden circuit on 6 of the 8 input combinations, so casual testing could miss it.',
    evalFn: () => 0,
  },
];

function evalGold(a: number, b: number, en: number): number {
  return ((a ^ b) & en) & 1;
}

export function LecChapterPage({ pageSlug, completedChapters, onChapterCompleted }: LecChapterPageProps) {
  const [variantId, setVariantId] = useState<VariantId>('bug_xnor');
  const [inA, setInA] = useState(1);
  const [inB, setInB] = useState(0);
  const [inEn, setInEn] = useState(1);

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

  const { topic, page } = findTopicPage('equivalence', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        <p>
          Between RTL and tapeout, tools rewrite a circuit over and over: synthesis maps logic into foundry gates,
          place and route adds clock trees and buffers, and late fixes patch cells in place.{' '}
          <strong className="text-ds-ink">Logical Equivalence Checking (LEC)</strong> mathematically proves that a
          revised gate netlist computes the exact same Boolean function as the golden design for every possible input.
        </p>
      }
    >
      <LabFrame
        title="Interactive Miter circuit & counterexample explorer"
        subtitle="Pick a revised netlist variant, flip inputs a/b/en, or jump straight to the counterexample that trips the Miter XOR."
        provenance="Educational Model"
        provenanceDetail="Interactive 3-input Boolean cone (out = (a ^ b) & en) showing how a Miter XOR separates valid synthesis rewrites from functional bugs."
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
                className="inline-flex items-center gap-1.5 rounded-[10px] border-[1.5px] border-ds-ink-line bg-ds-rose px-3.5 py-2 font-ds-mono text-xs font-bold text-ds-ink shadow-ds-chip hover:opacity-90"
              >
                <Crosshair className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Jump to counterexample</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[1.25fr_0.75fr] lg:divide-x-[1.5px] lg:divide-y-0">
          <div className="p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-ds-mono font-bold text-ds-muted">Test input vector:</span>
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

              <span className={`ds-badge ${isEquivalent ? 'bg-ds-mint text-ds-ink' : 'bg-ds-rose text-ds-ink'}`}>
                {isEquivalent ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-ds-mint-deep" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-ds-ink" />
                )}
                {isEquivalent ? 'PROVEN EQUIVALENT (UNSAT)' : 'NON-EQUIVALENT (BUG)'}
              </span>
            </div>

            <svg viewBox="0 0 660 244" className="block w-full rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft" role="img" aria-label={`Miter circuit comparing golden output ${goldOut} against revised output ${revOut}, miter XOR is ${miterOut}.`}>
              <rect x={18} y={56} width={104} height={128} rx={10} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth="1.6" />
              <text x={70} y={80} textAnchor="middle" fill={INK.muted} fontSize="11.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                INPUTS
              </text>
              <text x={70} y={110} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                a = {inA}
              </text>
              <text x={70} y={136} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                b = {inB}
              </text>
              <text x={70} y={162} textAnchor="middle" fill={INK.primary} fontSize="12.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                en = {inEn}
              </text>

              <path d="M 122 100 L 160 100 L 160 66 L 190 66" fill="none" stroke={SURFACES.inkLine} strokeWidth="1.8" />
              <path d="M 122 140 L 160 140 L 160 174 L 190 174" fill="none" stroke={SURFACES.inkLine} strokeWidth="1.8" />

              <rect x={190} y={28} width={224} height={78} rx={10} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth="1.8" />
              <rect x={190} y={28} width={224} height={24} rx={8} fill={ACCENTS.sky} stroke={SURFACES.inkLine} strokeWidth="1.4" />
              <text x={204} y={44} fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                GOLDEN RTL CONE
              </text>
              <text x={204} y={72} fill={INK.primary} fontSize="12" fontFamily={TYPOGRAPHY.mono}>
                out_g = (a ^ b) &amp; en
              </text>
              <text x={204} y={94} fill={INK.muted} fontSize="11.5" fontFamily={TYPOGRAPHY.mono}>
                Output: <tspan fontWeight="700" fill={INK.skyLabel}>{goldOut}</tspan>
              </text>

              <rect x={190} y={134} width={224} height={78} rx={10} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth="1.8" />
              <rect x={190} y={134} width={224} height={24} rx={8} fill={isEquivalent ? ACCENTS.mint : ACCENTS.rose} stroke={SURFACES.inkLine} strokeWidth="1.4" />
              <text x={204} y={150} fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                REVISED NETLIST CONE
              </text>
              <text x={204} y={178} fill={INK.primary} fontSize="11.5" fontFamily={TYPOGRAPHY.mono}>
                {variant.formula}
              </text>
              <text x={204} y={200} fill={INK.muted} fontSize="11.5" fontFamily={TYPOGRAPHY.mono}>
                Output:{' '}
                <tspan fontWeight="700" fill={miterOut ? ACCENTS.amberDeep : ACCENTS.mintDeep}>
                  {revOut}
                </tspan>
              </text>

              <path d="M 414 66 L 460 66 L 460 106 L 492 106" fill="none" stroke={goldOut ? INK.skyLabel : SURFACES.line} strokeWidth="2.4" />
              <path d="M 414 174 L 460 174 L 460 134 L 492 134" fill="none" stroke={miterOut ? ACCENTS.amberDeep : revOut ? ACCENTS.mintDeep : SURFACES.line} strokeWidth="2.4" />

              <rect x={492} y={84} width={150} height={72} rx={12} fill={miterOut ? ACCENTS.rose : ACCENTS.mint} stroke={SURFACES.inkLine} strokeWidth="2" />
              <text x={567} y={110} textAnchor="middle" fill={INK.primary} fontSize="11.5" fontWeight="700" fontFamily={TYPOGRAPHY.mono}>
                MITER XOR
              </text>
              <text x={567} y={138} textAnchor="middle" fill={miterOut ? INK.primary : ACCENTS.mintDeep} fontSize="15" fontWeight="800" fontFamily={TYPOGRAPHY.mono}>
                M = {miterOut} {miterOut ? '(BUG)' : '(OK)'}
              </text>
            </svg>

            <div className="ds-note mt-4 text-[13.5px] leading-relaxed">{variant.description}</div>
          </div>

          <div className="bg-ds-draft p-5">
            <div className="mb-2.5 font-ds-mono text-xs font-bold uppercase tracking-wider text-ds-muted">
              All 2^3 = 8 input states (click row)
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
                        <td className={`py-2 font-bold ${r.miter ? 'text-ds-ink' : 'text-ds-mint-deep'}`}>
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

      <section className="mt-12">
        <SectionHeading>Why teams run LEC twice</SectionHeading>
        <p className={PROSE}>
          Formal equivalence runs at two major milestones: first right after synthesis (proving the synthesized gate
          netlist matches golden RTL), and again after routing and late fixes (proving that buffers, clock trees,
          scan chains, and manual ECO edits did not break logic). Every compare point must finish{' '}
          <strong className="text-ds-ink">proven</strong>: a single non-equivalent or unproven (timed-out) point
          blocks tapeout until resolved.
        </p>
      </section>

      <DeepDive
        title="Key points, combinational cones, and how SAT proves identity"
        summary={
          <>
            How formal checkers scale to millions of gates without testing <MathFormula tex="2^N" /> patterns.
          </>
        }
      >
        <p>
          Checking an entire sequential chip across all clock cycles at once is intractable. Instead, LEC matches the
          flip-flops and primary outputs of the Golden and Revised designs one-to-one (called{' '}
          <strong className="text-ds-ink">key points</strong> or <strong className="text-ds-ink">compare points</strong>)
          and cuts the circuit at every register boundary.
        </p>
        <Equation
          label="Combinational miter check"
          tex={String.raw`M(\mathbf{x}) = G(\mathbf{x}) \oplus R(\mathbf{x})`}
        />
        <p>
          Each register input or output port now depends only on a combinational cone of gates driven by upstream
          registers and inputs. The tool pairs each Golden cone with its Revised cone into a{' '}
          <strong className="text-ds-ink">Miter XOR</strong> and asks a Boolean SAT (or BDD) solver to find any input
          vector <MathFormula tex="\mathbf{x}" /> making <MathFormula tex="M(\mathbf{x}) = 1" />. If the solver
          proves <Code>UNSAT</Code>, no mismatch exists for any possible input vector; if <Code>SAT</Code>, the solver
          prints the exact failing input bits so engineers can trace the broken gate immediately.
        </p>
      </DeepDive>

      <IndustryStandards
        intro="Equivalence checking reuses standard design, library, and power-intent files rather than defining a new format of its own."
        standards={[
          {
            name: 'SystemVerilog / Verilog',
            format: '.sv, .v',
            role: 'Golden & revised designs',
            contains: (
              <p>
                The golden RTL (or pre-ECO gate netlist) paired with the revised synthesized or post-route gate-level
                netlist being proved equivalent.
              </p>
            ),
            writtenBy: 'RTL design, synthesis, and place and route',
            readBy: 'Formal equivalence checkers',
          },
          {
            name: 'Liberty & UPF',
            format: '.lib, .upf',
            role: 'Cell logic & power-aware checks',
            contains: (
              <p>
                Standard-cell functional models (from Liberty or Verilog behavioral cell views) tell the solver each
                gate&apos;s truth table, while UPF enables low-power equivalence checking of isolation cells, level
                shifters, and retention registers.
              </p>
            ),
            writtenBy: 'Library team and low-power design team',
            readBy: 'Formal equivalence and low-power verification tools',
          },
        ]}
        notStandardized="Key-point mapping directives, black-box declarations, pin constraints (such as tying scan enable to 0 for functional checks), and equivalence proof logs are tool-specific."
      />

      <DependsOnThis
        intro="Equivalence signoff is the functional safety net protecting every physical optimization and late edit."
        items={[
          {
            consumer: 'Physical implementation',
            reads: 'Confirmation that the synthesized and DFT-inserted netlist is functionally clean before layout begins.',
            rerun: 'If synthesis or scan insertion breaks logic, layout must pause until the netlist is fixed.',
          },
          {
            consumer: 'Late fixes (ECO) & tapeout signoff',
            reads: 'Final RTL-to-post-route equivalence signoff across every compare point.',
            rerun: 'Any netlist edit, cell swap, or functional ECO must rerun LEC before stream-out.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Formal equivalence terms you will hear during synthesis handoff and late signoff."
        terms={[
          { term: 'LEC / FEV', said: '"formal", "conformal", "formality"', meaning: 'Logical Equivalence Checking (or Formal Equivalence Verification): mathematical proof that two circuit views match.' },
          { term: 'Golden vs. revised', meaning: 'The trusted reference design (such as RTL) compared against the transformed netlist.' },
          { term: 'Key point / compare point', meaning: 'Matched flip-flops, latches, black-box pins, and primary outputs where the two designs are compared.' },
          { term: 'Miter circuit', meaning: 'Two circuits driven by identical inputs whose outputs feed an XOR gate that outputs 1 only when they disagree.' },
          { term: 'SAT / UNSAT', meaning: 'SAT means the solver found a failing counterexample input; UNSAT means no disagreement is mathematically possible.' },
          { term: 'Aborted / unproven point', meaning: 'A compare point where the solver hit its complexity or time limit; treated as failing until resolved.' },
          { term: 'Pin constraint', said: '"tie-off"', meaning: <>Telling LEC to hold test-mode pins inactive (such as <Code>scan_en = 0</Code>) when proving functional equivalence against original RTL.</> },
          { term: 'Low-power LEC', said: '"CLP", "UPF equivalence"', meaning: 'Checking that power switches, isolation clamps, and level shifters match the UPF intent.' },
        ]}
      />

      <CheckYourself
        key={checkId}
        chapterId={checkId}
        questions={LEC_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />
    </TopicShell>
  );
}
