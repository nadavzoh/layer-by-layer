import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { LateFixesData, TimingReportPath } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { Code, CodeList } from '../components/course/format';
import { PathTimeline, TIMELINE_SWATCHES, type SegmentKind, type TimelineRow } from '../components/corners/PathTimeline';
import { count, ns, pathParts, ps, shortName } from '../components/corners/shared';
import { CHANGE_SWATCHES, ChangeCanvas, type ChangeView } from '../components/latefixes/ChangeCanvas';
import { CANDIDATE_SWATCHES, CandidateBars } from '../components/latefixes/CandidateBars';
import {
  CHANGE_PAGE,
  LATE_FIXES_TOPIC,
  REPAIR_PAGE,
  pathInstances,
  swappedCells,
  um,
  useLateFixes,
  widthOf,
  type LateFixesPageProps,
} from '../components/latefixes/shared';

const NEXT_LINK = 'inline-flex items-center gap-1.5 font-semibold text-ds-mint-deep underline';
const INLINE_LINK = 'font-semibold text-ds-mint-deep underline';
const HEAD_ROW = 'border-b-[1.5px] border-ds-line font-ds-mono text-xs uppercase tracking-wide text-ds-muted';

function StepControls({ steps, index, onChange }: { steps: { id: string; label: string }[]; index: number; onChange: (index: number) => void }) {
  return (
    <>
      <div className="flex gap-2.5">
        <button type="button" className="ds-btn ds-btn-compact" disabled={index === 0} onClick={() => onChange(index - 1)}>
          Previous step
        </button>
        <button type="button" className="ds-btn ds-btn-compact ds-btn-primary" disabled={index === steps.length - 1} onClick={() => onChange(index + 1)}>
          Next step
        </button>
      </div>
      <ol className="flex flex-wrap gap-1.5" aria-label="Jump to a step">
        {steps.map((s, i) => (
          <li key={s.id}>
            <button
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => onChange(i)}
              className={`rounded-[8px] border-[1.5px] px-3 py-2 text-[13px] font-semibold transition-colors ${
                i === index
                  ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
                  : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
              }`}
            >
              <span className="font-ds-mono font-bold">{i + 1}</span> {s.label}
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

function Swatch({ color, line = false, children }: { color: string; line?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[13px] text-ds-ink-body">
      <span
        className={line ? 'h-[3px] w-5 shrink-0' : 'h-3 w-5 shrink-0 rounded-[3px] border-[1.5px] border-ds-ink-line'}
        style={{ backgroundColor: color }}
        aria-hidden
      />
      {children}
    </span>
  );
}

interface StepText {
  title: string;
  body: ReactNode;
  meters: { label: string; value: string; detail?: string; highlight?: boolean }[];
}

function StepPanel({ index, total, text }: { index: number; total: number; text: StepText }) {
  return (
    <div className="space-y-4 p-5" aria-live="polite">
      <div>
        <p className="font-ds-mono text-xs font-bold text-ds-muted">
          Step {index + 1} of {total}
        </p>
        <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{text.title}</h3>
        <div className="mt-3 space-y-3 text-[14.5px] leading-relaxed text-ds-ink-body">{text.body}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {text.meters.map((m) => (
          <Meter key={m.label} label={m.label} value={m.value} detail={m.detail} highlight={m.highlight} />
        ))}
      </div>
    </div>
  );
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

/* -------------------------------------------------------------------------- */
/* 01  What an engineering change order is                                     */
/* -------------------------------------------------------------------------- */

const CHANGE_STEPS: { id: ChangeView; label: string }[] = [
  { id: 'finished', label: 'Finished' },
  { id: 'requirement', label: 'New target' },
  { id: 'change', label: 'The change' },
  { id: 'wires', label: 'New wires' },
  { id: 'disturbed', label: 'Disturbed' },
];

function describeChangeStep(data: LateFixesData, view: ChangeView): StepText {
  const c = data.layout.counts;
  const r = data.request;
  const slow = data.before.scenes.ss.setup;
  const swapped = swappedCells(data);
  const names = swapped.map((s) => s.name);
  const pushed = data.layout.moved.filter((m) => !names.includes(m.name));
  const stayed = (s: { shiftUm?: [number, number] }) => !s.shiftUm || (s.shiftUm[0] === 0 && s.shiftUm[1] === 0);
  const inPlace = swapped.filter(stayed).map((s) => s.name);
  const shifted = swapped.filter((s) => !stayed(s)).map((s) => s.name);
  const first = swapped[0];

  if (view === 'finished') {
    return {
      title: 'A finished block',
      body: (
        <>
          <p>
            This is <Code>{r.design}</Code> as the flow left it: {count(c.cells)} cells in rows, {count(c.nets)} nets
            and {um(c.wireUmBefore, 0)} of wire. It was built for a {ns(r.periodBeforeNs, 1)} clock and passes setup
            and hold in all three scenes of the Timing topic.
          </p>
          <p>
            A layout in this state has been through every check. The rest of this page is about what it costs to
            touch it.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells', value: count(c.cells), detail: `And ${count(c.fillersBefore)} fillers in the gaps` },
        { label: 'Nets', value: count(c.nets) },
        { label: 'Clock period', value: ns(r.periodBeforeNs, 1) },
        { label: 'Worst setup slack, slow', value: ns(data.original.ss.setup, 2, true), highlight: true },
      ],
    };
  }
  if (view === 'requirement') {
    return {
      title: 'The target moves',
      body: (
        <>
          <p>
            Now suppose the block is asked to run with a {ns(r.periodAfterNs, 1)} clock. One line of the
            constraints changes and nothing in the layout does. The typical and fast scenes still pass. In the
            slow scene {plural(slow.failing, 'endpoint is', 'endpoints are')} late, the worst by {ns(-slow.worst)}.
          </p>
          <p>
            The cells of the slowest path are drawn in rose. It starts at one flip-flop, passes{' '}
            {pathInstances(data).length - 2} cells and ends at another.
          </p>
        </>
      ),
      meters: [
        { label: 'Clock period', value: ns(r.periodAfterNs, 1), detail: `Was ${ns(r.periodBeforeNs, 1)}` },
        { label: 'Worst setup slack, slow', value: ns(slow.worst, 2, true) },
        { label: 'Endpoints that fail', value: `${count(slow.failing)} of ${count(slow.endpoints)}`, detail: 'Slow scene only' },
        { label: 'Typical and fast', value: 'Pass', detail: `${ns(data.before.scenes.tt.setup.worst, 2, true)} and ${ns(data.before.scenes.ff.setup.worst, 2, true)}` },
      ],
    };
  }
  if (view === 'change') {
    return {
      title: 'The change order',
      body: (
        <>
          <p>
            The repair is {plural(swapped.length, 'line')} long: swap <CodeList items={names} conjunction="and" /> for
            a stronger version of the same cell, <Code>{first.to}</Code> for <Code>{first.cell}</Code>. The next page
            shows how they were chosen. A stronger cell has wider transistors and is a wider cell,{' '}
            {um(widthOf(first.after ?? first.box))} instead of {um(widthOf(first.box))}.
          </p>
          <p>
            {inPlace.length > 0 && (
              <>
                <CodeList items={inPlace} conjunction="and" /> had free space beside it and grew into it.{' '}
              </>
            )}
            {shifted.length > 0 && (
              <>
                <CodeList items={shifted} conjunction="and" /> did not, and shifted {um(c.maxShiftUm)} along its row.{' '}
              </>
            )}
            {pushed.length > 0 ? (
              <>
                To make room, <CodeList items={pushed.map((p) => p.name)} conjunction="and" /> next to it was pushed
                along as well, and is drawn in amber.{' '}
              </>
            ) : (
              'No other cell had to move. '
            )}
            Dashed outlines show where cells were.
          </p>
        </>
      ),
      meters: [
        { label: 'Cells swapped', value: `${count(c.swapped)} of ${count(c.cells)}` },
        { label: 'Cells moved', value: count(c.moved), detail: `By ${um(c.maxShiftUm)} at most` },
        { label: 'Cell width', value: um(widthOf(first.after ?? first.box)), detail: `Was ${um(widthOf(first.box))}` },
        { label: 'Fillers', value: count(c.fillersAfter), detail: 'Placed after the change, in the gaps that are left' },
      ],
    };
  }
  if (view === 'wires') {
    return {
      title: 'Wires follow',
      body: (
        <>
          <p>
            Pins have moved, so wires must follow. The global router gave {plural(data.change.reroutedNets, 'net')} a
            new corridor. The detailed router then laid the new wires, and to fit them it also changed nets
            nobody had asked it to touch.
          </p>
          <p>
            In the end {count(c.rewired)} of {count(c.nets)} nets have different wires, drawn dark. The other{' '}
            {count(c.nets - c.rewired)} are where they were, to the nanometre.
          </p>
        </>
      ),
      meters: [
        { label: 'Nets given a new corridor', value: count(data.change.reroutedNets) },
        { label: 'Nets with different wires', value: `${count(c.rewired)} of ${count(c.nets)}` },
        { label: 'Wire', value: um(c.wireUmAfter, 0), detail: `Was ${um(c.wireUmBefore, 0)}` },
        { label: 'Vias', value: count(c.viasAfter), detail: `Was ${count(c.viasBefore)}` },
      ],
    };
  }
  return {
    title: 'What the change disturbed',
    body: (
      <>
        <p>
          The capacitance of a wire depends on the wires next to it. Extraction of the new layout finds a
          different capacitance on {count(c.recapped)} of {count(c.extractedNets)} nets, by up to{' '}
          {c.largestCapChangePct.toFixed(0)}%, although only {count(c.rewired)} were rerouted. Those nets are drawn
          in amber.
        </p>
        <p>
          So every delay near the change is slightly different, and every timing number of the block has to be
          computed again. This is the shape of every late change: a few lines of intent, a small patch of
          layout, and a wider ring of things to check again.
        </p>
      </>
    ),
    meters: [
      { label: 'Cells swapped', value: count(c.swapped) },
      { label: 'Cells moved', value: count(c.moved) },
      { label: 'Nets with different wires', value: count(c.rewired) },
      { label: 'Nets with a different capacitance', value: `${count(c.recapped)} of ${count(c.extractedNets)}` },
    ],
  };
}

function ChangeLab({ data }: { data: LateFixesData }) {
  const [index, setIndex] = useState(0);
  const step = CHANGE_STEPS[index];
  const text = describeChangeStep(data, step.id);
  const c = data.layout.counts;
  const summary: Record<ChangeView, string> = {
    finished: `Layout of ${data.request.design}: ${c.cells} cells in rows with ${c.nets} nets of wire between them.`,
    requirement: `The same layout with the ${pathInstances(data).length} cells of the slowest path marked.`,
    change: `The same layout with ${c.swapped} swapped cells marked and ${c.moved} cells shown at their new position, their old outlines dashed.`,
    wires: `The layout after the change with the ${c.rewired} nets that have different wires drawn dark.`,
    disturbed: `The layout after the change with ${c.rewired} rerouted nets drawn dark and the other nets whose capacitance changed in amber.`,
  };
  const changed = index >= 2;
  return (
    <LabFrame
      title="One late change, followed through the layout"
      subtitle={`${data.request.design}, asked to run with a ${ns(data.request.periodAfterNs, 1)} clock after it was finished for ${ns(data.request.periodBeforeNs, 1)}`}
      provenance="Flow Output"
      provenanceDetail="The new clock period is invented for this page. Everything else is tool output: the layout is the one this course's run of the flow finished, the change list was written by the open-source timer, and the cells and wires after the change are read from the layout the place and route tool wrote when it applied that list. Cell and net counts compare the two layouts object by object. Capacitances are from extracting both."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={CHANGE_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="flex justify-center overflow-x-auto">
            <ChangeCanvas layout={data.layout} view={step.id} late={pathInstances(data)} summary={summary[step.id]} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            <Swatch color={CHANGE_SWATCHES.cell}>Cell</Swatch>
            <Swatch color={CHANGE_SWATCHES.wire} line>
              Wire
            </Swatch>
            {step.id === 'requirement' && <Swatch color={CHANGE_SWATCHES.late}>On the late path</Swatch>}
            {changed && <Swatch color={CHANGE_SWATCHES.swapped}>Swapped</Swatch>}
            {changed && <Swatch color={CHANGE_SWATCHES.moved}>Moved to make room</Swatch>}
            {index >= 3 && (
              <Swatch color={CHANGE_SWATCHES.newWire} line>
                Different wires
              </Swatch>
            )}
            {step.id === 'disturbed' && (
              <Swatch color={CHANGE_SWATCHES.recapped} line>
                Same wires, different capacitance
              </Swatch>
            )}
          </div>
        </div>
        <StepPanel index={index} total={CHANGE_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

const CHANGE_KINDS: { kind: string; edits: string; cause: string; then: string }[] = [
  {
    kind: 'Timing repair',
    edits: 'Cells are swapped for stronger or weaker versions, and buffers are added or removed. The logic stays the same.',
    cause: 'Violations found at signoff, a margin that was raised, a clock target that moved.',
    then: 'The design must still be equivalent to its RTL, and is checked to be.',
  },
  {
    kind: 'Functional change',
    edits: 'Gates are added, removed or reconnected. The logic is different on purpose.',
    cause: 'A bug found in simulation after the layout was done.',
    then: 'The RTL is corrected as well, and the patched netlist is checked against the new RTL.',
  },
  {
    kind: 'Metal-only change',
    edits: 'Only wires change. New logic is built from spare cells that were placed for this purpose and left unconnected.',
    cause: 'A bug found after the masks for the transistor layers were made, or on the first chips.',
    then: 'Only the masks for the metal layers are made again, which saves weeks and most of the cost.',
  },
];

function ChangeFindings({ data }: { data: LateFixesData }) {
  const c = data.layout.counts;
  const touched = new Set([...data.change.list.map((l) => l.instance), ...data.layout.moved.map((m) => m.name)]).size;
  return (
    <>
      <section className="mt-14">
        <SectionHeading>What a change order is</SectionHeading>
        <p className={PROSE}>
          An engineering change order, ECO for short, is a change made to a design after the point where changes
          were meant to stop. The term comes from manufacturing, where a released drawing may only be altered
          through a signed order. In chip design it has come to mean something narrower: edit the finished
          netlist and layout in place, by the smallest amount that solves the problem, and leave everything else
          exactly as it was.
        </p>
        <p className={PROSE}>
          The change itself is a file, a short list of edits: swap this cell, put a buffer on that net, connect
          this pin somewhere else. One tool writes the list, most often the timer. The place and route tool
          applies it. The list is kept and reviewed, because it is the only record of how the layout came to
          differ from what the flow produced.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Why not run the flow again</SectionHeading>
        <p className={PROSE}>
          Because the flow does not make small changes. Placement and routing are searches, and a different
          input sends them to a different answer: cells in other places, other wires, another clock tree. Every
          result that was signed off on the old layout would be void, and at this stage of a project the
          schedule is counted in days.
        </p>
        <p className={PROSE}>
          The change above touched {plural(touched, 'cell')} out of {count(c.cells)} and {plural(c.rewired, 'net')}{' '}
          out of {count(c.nets)}. That is what a late fix buys: what was verified
          stays verified, and what has to be checked again is small enough to check.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Kinds of late change</SectionHeading>
        <p className={PROSE}>
          The change on this page is the most common kind. The other two change what the circuit does, and
          are rarer and more closely watched.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <caption className="sr-only">Three kinds of late change, what each one edits, what causes it and what follows</caption>
            <thead>
              <tr className={`${HEAD_ROW} bg-ds-draft`}>
                {['Kind', 'What is edited', 'Typical cause', 'What follows'].map((h) => (
                  <th key={h} scope="col" className="px-5 py-3 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {CHANGE_KINDS.map((k) => (
                <tr key={k.kind} className="align-top">
                  <th scope="row" className="w-[17%] px-5 py-4 text-[15px] font-bold leading-snug text-ds-ink">
                    {k.kind}
                  </th>
                  <td className="w-[31%] px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{k.edits}</td>
                  <td className="w-[24%] px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{k.cause}</td>
                  <td className="px-5 py-4 text-[14.5px] leading-relaxed text-ds-ink-body">{k.then}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={PROSE}>
          <Link to={`/learn/${LATE_FIXES_TOPIC.id}/${REPAIR_PAGE.slug}`} className={NEXT_LINK}>
            Next: how the two cells were chosen, and whether the repair worked <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function LateFixesChangePage({ completedChapters, onChapterCompleted }: LateFixesPageProps) {
  const { data, error } = useLateFixes();
  return (
    <TopicShell
      topic={LATE_FIXES_TOPIC}
      page={CHANGE_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          By the time a layout has been timed at every corner it is finished: placed, routed, extracted and
          checked. Then something changes. A violation turns up, a margin is raised, a target moves. This page
          follows one such change through a real layout and counts what it touches.
        </p>
      }
    >
      {data ? (
        <>
          <ChangeLab data={data} />
          <ChangeFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="late fix data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(LATE_FIXES_TOPIC.id, CHANGE_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why-eco',
            prompt: 'A finished block needs a small repair. Why is it changed in place instead of running the flow again with the new requirement?',
            options: [
              { id: 'a', label: 'The flow cannot take a changed constraint.' },
              { id: 'b', label: 'A rerun places and routes everything differently, so every check already passed would have to be repeated on a new layout.' },
              { id: 'c', label: 'A change made in place always gives better timing than the flow does.' },
            ],
            correctId: 'b',
            explanation:
              'The flow would accept the new constraint, and might well find a better layout. But it would be a different layout everywhere, and nothing verified on the old one would carry over.',
          },
          {
            id: 'ring',
            prompt: 'In the lab, far more nets ended up with a different extracted capacitance than were given different wires. Why?',
            options: [
              { id: 'a', label: 'Extraction gives a slightly different answer each time it runs.' },
              { id: 'b', label: 'The capacitance of a net depends on the wires beside it, so the neighbours of a rerouted net change too.' },
              { id: 'c', label: 'A stronger cell adds capacitance to every net of the design.' },
            ],
            correctId: 'b',
            explanation:
              'Much of a wire\'s capacitance is to its neighbours. Move one wire and the nets that ran beside it, or now do, are different nets electrically, though their own wires never moved.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Repairing a timing violation in place                                   */
/* -------------------------------------------------------------------------- */

type RepairStepId = 'violation' | 'candidates' | 'chosen' | 'measured';

const REPAIR_STEPS: { id: RepairStepId; label: string }[] = [
  { id: 'violation', label: 'Violation' },
  { id: 'candidates', label: 'Try swaps' },
  { id: 'chosen', label: 'Change list' },
  { id: 'measured', label: 'Measured' },
];

/**
 * Segments of a path laid end to end so that the bar ends exactly at the reported arrival time.
 * The cells of the change list get the darkest tone, every other cell the middle one.
 */
function dataSegments(path: TimingReportPath, swapped: string[]): { length: number; kind: SegmentKind }[] {
  const parts = pathParts(path);
  const segments: { length: number; kind: SegmentKind }[] = [];
  if (parts.launchAt > 0) segments.push({ length: parts.launchAt, kind: 'clock' });
  parts.data.forEach((cell) =>
    segments.push({ length: cell.delay, kind: swapped.includes(cell.what.slice(0, cell.what.lastIndexOf('/'))) ? 'logic' : 'flop' }),
  );
  const drawn = segments.reduce((s, seg) => s + seg.length, 0);
  if (segments.length > 0) segments[segments.length - 1].length += path.arrival - drawn;
  return segments;
}

/** Delay, on a path, of the cells a change list names. */
function delayOf(path: TimingReportPath, instances: string[]): number {
  return pathParts(path)
    .data.filter((l) => instances.includes(l.what.slice(0, l.what.lastIndexOf('/'))))
    .reduce((s, l) => s + l.delay, 0);
}

function describeRepairStep(data: LateFixesData, id: RepairStepId): StepText {
  const before = data.before.path;
  const after = data.after.path;
  const names = data.change.list.map((c) => c.instance);
  const w = data.whatIf;
  const better = w.candidates.filter((c) => c.worstNs > w.base.worstNs + 0.0005);
  const best = w.candidates.reduce((a, b) => (b.worstNs > a.worstNs ? b : a));
  const strongest = w.candidates.filter((c) => c.instance === best.instance).reduce((a, b) => (b.worstNs < a.worstNs ? b : a));
  const flopBefore = pathParts(before).data[0];
  const flopAfter = pathParts(after).data[0];
  const second = data.targets[1];

  if (id === 'violation') {
    return {
      title: 'The violation',
      body: (
        <>
          <p>
            The slow scene with the new clock. The slowest path leaves flip-flop{' '}
            <Code>{shortName(before.start)}</Code>, passes {pathParts(before).data.length - 1} cells and reaches{' '}
            <Code>{shortName(before.end)}</Code> at {ns(before.arrival)}. It had to be there by {ns(before.required)}.
          </p>
          <p>
            Of its {ns(before.arrival - pathParts(before).launchAt)}, the {names.length} cells that will be swapped
            take {ns(delayOf(before, names))}. A repair has to find {ns(-before.slack)} somewhere along this bar.
          </p>
        </>
      ),
      meters: [
        { label: 'Slack', value: ns(before.slack, 3, true) },
        { label: 'Arrives', value: ns(before.arrival), detail: `Required by ${ns(before.required)}` },
        { label: `${shortName(before.start)}, clock to output`, value: ns(flopBefore.delay) },
        ...(second ? [{ label: `Second late endpoint, ${second}`, value: ns(data.before.targets[1], 3, true) }] : []),
      ],
    };
  }
  if (id === 'candidates') {
    return {
      title: 'Try it in the timer first',
      body: (
        <>
          <p>
            A timer can swap a cell in its own memory and time the design again in a fraction of a second,
            without touching the layout. Here every cell on the path is swapped for every stronger version of
            itself, one at a time. A shorter bar is a better swap.
          </p>
          <p>
            {w.candidates.length - better.length} of the {w.candidates.length} swaps make the path slower. The
            best single swap, <Code>{best.to}</Code> for <Code>{best.instance}</Code>, leaves it {ns(-best.worstNs)}{' '}
            late. The strongest version of the same cell, <Code>{strongest.to}</Code>, is worse than no change at all.
          </p>
        </>
      ),
      meters: [
        { label: 'Swaps tried', value: count(w.candidates.length) },
        { label: 'Make the path faster', value: count(better.length) },
        { label: 'Best single swap', value: ns(best.worstNs, 3, true), detail: `${best.instance}: ${best.from} to ${best.to}` },
        { label: 'Enough on their own', value: count(w.candidates.filter((c) => c.failing === 0).length) },
      ],
    };
  }
  if (id === 'chosen') {
    return {
      title: 'The change list',
      body: (
        <>
          <p>
            No single swap is enough, so the timer's repair command combines the ones that help:{' '}
            {data.change.list.map((c) => `${c.instance} to ${c.to}`).join(' and ')}. For the two together it
            expects a slack of {ns(data.change.predictedWorstNs, 3, true)}.
          </p>
          <p>
            That number is a prediction. The swapped cells are wider, so cells will move and wires will change,
            and the timer has seen none of that yet.
          </p>
        </>
      ),
      meters: [
        { label: 'Lines in the change list', value: count(data.change.list.length) },
        { label: 'Expected slack', value: ns(data.change.predictedWorstNs, 3, true), highlight: data.change.predictedWorstNs >= 0 },
        { label: 'Expected to fail', value: plural(data.change.predictedFailing, 'endpoint') },
        { label: 'Layout changed so far', value: 'Nothing' },
      ],
    };
  }
  const off = after.slack - data.change.predictedWorstNs;
  return {
    title: 'Measured on the repaired layout',
    body: (
      <>
        <p>
          The change list was applied as on the previous page: cells made legal, nets rerouted, wires extracted
          again. Timed on the new wires, the path arrives at {ns(after.arrival)}, {ns(after.slack, 3)} ahead of
          its deadline. The two swapped cells now take {ns(delayOf(after, names))}.
        </p>
        <p>
          The prediction was {ps(Math.abs(off))} {off >= 0 ? 'too cautious' : 'too hopeful'}. It can err either
          way, which is why a repair counts only once it has been measured on the layout that contains it.
        </p>
      </>
    ),
    meters: [
      { label: 'Slack', value: ns(after.slack, 3, true), detail: `Expected ${ns(data.change.predictedWorstNs, 3, true)}`, highlight: after.slack >= 0 },
      { label: 'The swapped cells', value: ns(delayOf(after, names)), detail: `Was ${ns(delayOf(before, names))}` },
      { label: `${shortName(after.start)}, clock to output`, value: ns(flopAfter.delay, 3), detail: `Was ${ns(flopBefore.delay, 3)}. It drives a larger pin now.` },
      ...(second ? [{ label: `Second endpoint, ${second}`, value: ns(data.after.targets[1], 3, true), highlight: data.after.targets[1] >= 0 }] : []),
    ],
  };
}

function RepairLab({ data }: { data: LateFixesData }) {
  const [index, setIndex] = useState(0);
  const step = REPAIR_STEPS[index];
  const text = describeRepairStep(data, step.id);
  const bars = step.id === 'candidates' || step.id === 'chosen';
  const swappedNames = data.change.list.map((c) => c.instance);
  const paths: { id: string; label: string; sublabel: string; path: TimingReportPath; pending: boolean }[] = [
    { id: 'before', label: 'Before', sublabel: 'as routed', path: data.before.path, pending: false },
    { id: 'after', label: 'After', sublabel: 'repaired layout', path: data.after.path, pending: step.id !== 'measured' },
  ];
  const rows: TimelineRow[] = paths.map((p) => ({
    id: p.id,
    label: p.label,
    sublabel: p.sublabel,
    pending: p.pending,
    start: 0,
    segments: dataSegments(p.path, swappedNames),
    marker: { at: p.path.required, label: p.path.required.toFixed(2) },
    verdict: { pass: p.path.slack >= 0, label: `slack ${ns(p.path.slack, 3, true)}` },
    note: `${shortName(p.path.start)} to ${shortName(p.path.end)}`,
  }));
  const maxNs = Math.max(...paths.flatMap((p) => [p.path.arrival, p.path.required]));
  const w = data.whatIf;
  const timelineSummary = paths
    .filter((p) => !p.pending)
    .map((p) => `${p.label}: the slowest path arrives at ${p.path.arrival.toFixed(2)} ns, required at ${p.path.required.toFixed(2)} ns, slack ${p.path.slack.toFixed(3)} ns`)
    .join('. ');
  const barsSummary = `Worst slack the timer expects for each of ${w.candidates.length} single swaps. With no swap it is ${w.base.worstNs.toFixed(2)} ns. ${w.candidates
    .map((c) => `${c.instance} from ${c.from} to ${c.to}: ${c.worstNs.toFixed(2)} ns`)
    .join('; ')}.`;

  return (
    <LabFrame
      title="From violation to measured repair"
      subtitle={`${data.request.design}, slow scene, ${ns(data.request.periodAfterNs, 1)} clock`}
      provenance="Flow Output"
      provenanceDetail="The new clock period is invented for this page. The paths are the timer's reports for the layout before and after the change, read with the slow library. The single swaps were tried in the timer one at a time on the extracted wires of the unchanged layout. The expected slack is what the timer's repair command printed when it wrote the change list."
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
        <StepControls steps={REPAIR_STEPS} index={index} onChange={setIndex} />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <p className="mb-2 px-2 text-[13px] font-semibold text-ds-ink">
            {bars ? 'Each cell on the path, swapped for a stronger version of itself' : 'Slowest path against its deadline, slow scene'}
          </p>
          <div className="overflow-x-auto">
            {bars ? (
              <CandidateBars candidates={w.candidates} nowNs={w.base.worstNs} showChosen={step.id === 'chosen'} summary={barsSummary} />
            ) : (
              <PathTimeline rows={rows} maxNs={maxNs} summary={timelineSummary} idPrefix="repair-lab" />
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 px-2">
            {bars ? (
              <>
                <Swatch color={CANDIDATE_SWATCHES.fail}>Still late by this much</Swatch>
                <Swatch color={CANDIDATE_SWATCHES.pass}>On time</Swatch>
              </>
            ) : (
              <>
                <Swatch color={TIMELINE_SWATCHES.clock}>Before the data sets off</Swatch>
                <Swatch color={TIMELINE_SWATCHES.flop}>Cells left as they are</Swatch>
                <Swatch color={TIMELINE_SWATCHES.logic}>The {swappedNames.length} cells of the change list</Swatch>
                <Swatch color={TIMELINE_SWATCHES.pass}>Slack to spare</Swatch>
                <Swatch color={TIMELINE_SWATCHES.fail}>Slack missing</Swatch>
              </>
            )}
          </div>
        </div>
        <StepPanel index={index} total={REPAIR_STEPS.length} text={text} />
      </div>
    </LabFrame>
  );
}

function RepairFindings({ data }: { data: LateFixesData }) {
  const first = swappedCells(data)[0];
  return (
    <>
      <section className="mt-14">
        <SectionHeading>Multi-corner balance and drive-strength cost</SectionHeading>
        <p className={PROSE}>
          A late fix aimed at one slow setup path is always judged across every corner and mode. Speeding up a path
          can push it into a fast-corner hold violation, and a stronger drive-strength cell is not always faster:
          each swap grows cell width (here from {um(widthOf(first.box))} to {um(widthOf(first.after ?? first.box))}),
          adds input capacitance to the gate driving it, and may displace neighboring cells if the row is full.
          Hold violations are repaired in the opposite direction by inserting small delay buffers close to the
          capturing flip-flop.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>When an ECO is the wrong tool, and what must rerun</SectionHeading>
        <p className={PROSE}>
          Engineering Change Orders close the last few percent of slack or patch an isolated late logic bug using
          reserved spare cells. When hundreds of paths fail by a large fraction of the clock period, local swaps
          only shuffle congestion around; the fix belongs back in RTL, constraints, or full place and route.
        </p>
        <p className={PROSE}>
          Even a two-cell swap triggers a disciplined mini-signoff chain: incremental legalization and local
          rerouting, re-extraction of updated SPEF parasitics, multi-corner STA + SI verification,{' '}
          <Link to="/learn/equivalence/miter" className={INLINE_LINK}>
            equivalence checking (LEC)
          </Link>{' '}
          against golden RTL, and fresh DRC/LVS before stream-out.
        </p>
      </section>

      <IndustryStandards
        intro="An ECO patches the same standard handoff files produced by place and route rather than introducing a separate output format."
        standards={[
          {
            name: 'Patched Netlist & DEF / DB',
            format: '.v, .def / OA DB',
            role: 'Updated circuit & incremental layout',
            contains: (
              <p>
                The incrementally updated gate-level Verilog netlist (with resized cells, hold delay buffers, or
                rewired spare cells) paired with the incrementally legalized and rerouted physical layout database.
              </p>
            ),
            writtenBy: 'Physical implementation ECO flow',
            readBy: 'Parasitic extraction, LEC, LVS, stream-out',
          },
          {
            name: 'Re-extracted SPEF & Re-merged OASIS / GDSII',
            format: '.spef, .oas, .gds',
            role: 'Refreshed signoff & tapeout views',
            contains: (
              <p>
                Freshly extracted wire R and C on the modified nets so timing signoff measures real post-ECO silicon
                delay rather than pre-route predictions, followed by updated mask geometry for DRC/LVS and tapeout.
              </p>
            ),
            writtenBy: 'Incremental extraction & stream-out',
            readBy: 'Multi-corner STA, SI, DRC, LVS, and the foundry',
          },
        ]}
        notStandardized="ECO change scripts (such as size_cell / insert_buffer Tcl commands), spare-cell selection recipes, metal-only ECO mask rules, and apply logs are vendor- and flow-specific."
      />

      <DependsOnThis
        intro="Every ECO loops back through verification so a last-minute fix cannot introduce a hidden failure."
        items={[
          {
            consumer: 'Equivalence checking (LEC)',
            reads: 'Golden RTL (or patched functional ECO spec) vs. the post-ECO gate netlist.',
            rerun: 'Proves sizing, buffering, or functional spare-cell rewiring did not accidentally break logic.',
          },
          {
            consumer: 'Extraction, timing & noise signoff',
            reads: 'Re-extracted SPEF from the incrementally rerouted layout across every corner.',
            rerun: 'Confirms the measured post-ECO layout actually closed timing without creating new hold or crosstalk bugs.',
          },
          {
            consumer: 'Physical verification (DRC / LVS)',
            reads: 'Re-merged OASIS/GDSII polygons after local rerouting.',
            rerun: 'Ensures local reroutes and moved cells remain DRC- and LVS-clean before tapeout.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Late-fix and ECO vocabulary you will hear during tapeout convergence."
        terms={[
          { term: 'ECO', said: '"Engineering Change Order"', meaning: 'A surgical late patch to a finished netlist and layout to avoid restarting full place and route.' },
          { term: 'Timing ECO vs. functional ECO', meaning: 'Timing ECOs preserve exact logic (sizing, Vt swap, buffering); functional ECOs patch an RTL bug using spare gates.' },
          { term: 'Metal-only ECO', said: '"base-frozen ECO"', meaning: 'A late fix made after base silicon masks are frozen, rewiring only upper metal layers to pre-placed spare cells.' },
          { term: 'Spare cells / ECO cells', meaning: 'Extra unused logic gates sprinkled across the die during placement specifically to enable late metal-only bug fixes.' },
          { term: 'Vt swap', said: '"same-footprint swap"', meaning: 'Swapping a cell to a faster (LVT) or less leaky (HVT) twin with identical size and pin locations so zero wires move.' },
          { term: 'ECO legalization & incremental route', meaning: 'Locally nudging cells onto legal sites and ripping up/rerouting only touched nets while keeping 99% of the chip frozen.' },
          { term: 'Signoff loop', meaning: 'The repeating cycle of signoff analysis -> ECO change list -> incremental layout -> re-extraction -> fresh signoff.' },
          { term: 'Freeze / tapeout lock', meaning: 'Milestone where RTL and then base layers lock so only small verified ECOs are allowed before mask release.' },
        ]}
      />
    </>
  );
}

export function LateFixesRepairPage({ completedChapters, onChapterCompleted }: LateFixesPageProps) {
  const { data, error } = useLateFixes();
  return (
    <TopicShell
      topic={LATE_FIXES_TOPIC}
      page={REPAIR_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          How does a timing engine pick which few cells to swap without disturbing the rest of a finished layout,
          and why do measured post-ECO numbers sometimes disagree with predictions? Walk through a real repair
          candidate sweep and the verification loop every late fix must rerun.
        </p>
      }
    >
      {data ? (
        <>
          <RepairLab data={data} />
          <RepairFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="late fix data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(LATE_FIXES_TOPIC.id, REPAIR_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'stronger',
            prompt: 'In the lab, swapping an adder for its strongest version made the path slower than leaving it alone. How can a stronger cell hurt?',
            options: [
              { id: 'a', label: 'Stronger cells are always slower. They only save power.' },
              { id: 'b', label: 'It is built for heavy loads. On a light net its own larger transistors cost more than they give, and its larger input pins slow the cell in front of it.' },
              { id: 'c', label: 'The timer refuses swaps of more than one size.' },
            ],
            correctId: 'b',
            explanation:
              'Strength pays when the load is large. Otherwise the cell mostly drives itself, and loads its driver more. This is why candidates are tried in the timer before anything is changed.',
          },
          {
            id: 'measured',
            prompt: 'The timer expected one slack for the change list, and the repaired layout measured another. Which one counts?',
            options: [
              { id: 'a', label: 'The expected one. The timer is the reference.' },
              { id: 'b', label: 'The measured one. Before the change is in the layout, the moved cells and new wires can only be estimated.' },
              { id: 'c', label: 'Neither, until the flow has been rerun from the start.' },
            ],
            correctId: 'b',
            explanation:
              'The estimate chooses the change. Only timing on the legalized, rerouted and extracted layout says whether it worked, and on the second design of this page it did not.',
          },
        ]}
      />
    </TopicShell>
  );
}
