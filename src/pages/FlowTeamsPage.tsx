import { useState } from 'react';
import { Link } from 'react-router-dom';
import { findTopicPage } from '../data/course';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { PROSE, SectionHeading } from '../components/course/prose';
import { CAPTION, HEAD_ROW, INLINE_LINK, LAB_GRID, LAB_STAGE } from '../components/course/LabParts';
import { WordsYoullHear } from '../components/course/TopicElements';

interface FlowTeamsPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

/* -------------------------------------------------------------------------- */
/* The teams, what each receives and produces, and whom it hands to            */
/* -------------------------------------------------------------------------- */

type TeamId =
  | 'architecture'
  | 'logic'
  | 'synthesis'
  | 'physical'
  | 'timing'
  | 'pv'
  | 'integration'
  | 'factory'
  | 'verification'
  | 'test'
  | 'libraries'
  | 'kit'
  | 'flow';

type GroupId = 'line' | 'alongside' | 'base';

interface Team {
  id: TeamId;
  group: GroupId;
  name: string;
  /** What people call the team or its work */
  said: string;
  does: string;
  receives: string[];
  produces: string[];
  handsTo: TeamId[];
  /** Pages of this course that show the team's work, as [topic, page] */
  pages: [string, string][];
  /** A sentence under the links, where the course has little to show */
  gap?: string;
}

const GROUPS: { id: GroupId; label: string; note: string }[] = [
  { id: 'line', label: 'The main line', note: 'From an idea to packaged chips, in the order the work first passes through.' },
  { id: 'alongside', label: 'Alongside the main line', note: 'Teams that work on the same design at the same time.' },
  { id: 'base', label: 'What every team builds on', note: 'Made once, read by everyone.' },
];

const TEAMS: Team[] = [
  {
    id: 'architecture',
    group: 'line',
    name: 'Architecture',
    said: '"architects", "the spec", "microarchitecture"',
    does: 'Decides what the chip is: which blocks it has, how they talk to each other, and what speed, power and area each is allowed. The decisions are written down as a specification, which is a document and not yet code.',
    receives: ['What the product must do and what it may cost', 'Word from every later team on what turned out too slow, too large or too hungry'],
    produces: ['The specification: blocks, interfaces and behaviour', 'Targets for clock speed, power and area'],
    handsTo: ['logic', 'verification'],
    pages: [
      ['rtl', 'registers'],
      ['rtl', 'processor-core'],
    ],
  },
  {
    id: 'logic',
    group: 'line',
    name: 'Logic design',
    said: '"RTL design", "designers", "front end"',
    does: 'Writes the code that describes each block, register by register. It also writes the first constraints, because the designer is the one who knows which clock is which and which paths are allowed more than one cycle.',
    receives: ['The specification', 'Bug reports from verification', 'Paths from timing signoff that the layout cannot make fast enough'],
    produces: ['The code, in Verilog or a relative of it', 'The constraints file', 'The power intent file, where blocks can be switched off'],
    handsTo: ['verification', 'synthesis'],
    pages: [
      ['rtl', 'reading-verilog'],
      ['rtl', 'constraints'],
      ['low-power', 'power-domains'],
    ],
  },
  {
    id: 'synthesis',
    group: 'line',
    name: 'Synthesis',
    said: '"synth", "netlist handoff", "the netlist"',
    does: 'Turns the code into a netlist of library cells that meets the constraints, and proves that the netlist still computes what the code does. In some companies the people who do this also do physical design. In others they sit with logic design.',
    receives: ['The code', 'The constraints and the power intent', 'The timing files of the library'],
    produces: ['The netlist', 'The result of the equivalence check', 'First estimates of timing, area and power'],
    handsTo: ['test', 'physical'],
    pages: [
      ['synthesis', 'stages'],
      ['synthesis', 'netlist'],
      ['equivalence', 'miter'],
    ],
  },
  {
    id: 'physical',
    group: 'line',
    name: 'Physical design',
    said: '"PD", "place and route", "PnR", "back end"',
    does: 'Turns the netlist into a layout. It decides the shape of the block, places every cell, builds the clock tree and routes every wire, repairing timing all the way. Most of the files this course reads are written here.',
    receives: [
      'The netlist with scan, and the constraints',
      'The outline and pin positions of the block, from the level above',
      'Library and technology files: cell outlines, timing, wiring rules',
    ],
    produces: ['The layout, as a DEF file or a database', 'The final netlist, with every buffer that was added', 'The extracted wiring, as a SPEF file'],
    handsTo: ['timing', 'pv', 'integration'],
    pages: [
      ['floorplan', 'die-rows-pins'],
      ['placement', 'spreading'],
      ['clock-tree', 'tree'],
      ['routing', 'global'],
    ],
  },
  {
    id: 'timing',
    group: 'line',
    name: 'Timing and power signoff',
    said: '"STA", "the timing team", "signoff", "IR and EM"',
    does: 'Checks the finished layout on its extracted wiring: timing at every corner and in every mode, noise between wires, voltage drop on the power grid, and wear of wires and transistors. What fails goes back as a list of fixes.',
    receives: ['The final netlist and the extracted wiring', 'The constraints for every mode', 'Libraries for every corner', 'Recorded signal activity, for power'],
    produces: ['Timing, noise, power and reliability reports', 'Lists of late fixes', 'Waivers, where a violation is accepted and the reason recorded'],
    handsTo: ['physical', 'logic', 'integration'],
    pages: [
      ['extraction', 'rc-network'],
      ['timing', 'paths'],
      ['noise', 'crosstalk'],
      ['power', 'ir-drop'],
      ['reliability', 'electromigration'],
      ['late-fixes', 'change-orders'],
    ],
  },
  {
    id: 'pv',
    group: 'line',
    name: 'Physical verification',
    said: '"PV", "DRC and LVS", "the decks"',
    does: 'Checks the shapes themselves. Every polygon is measured against the manufacturing rules of the factory, and the circuit is read back out of the shapes and compared with the netlist.',
    receives: ['The merged layout stream', 'The final netlist', 'The rule files of the process'],
    produces: ['Lists of rule violations, each with its position', 'The result of comparing layout with netlist'],
    handsTo: ['physical', 'integration'],
    pages: [
      ['physical-verification', 'drc'],
      ['physical-verification', 'lvs'],
      ['physical-verification', 'antenna'],
    ],
  },
  {
    id: 'integration',
    group: 'line',
    name: 'Chip integration',
    said: '"top level", "full chip", "integration"',
    does: 'Puts the blocks together. At the start it sets the outline, the pins and the timing budget of each block. At the end it merges their layouts, runs the checks on the whole chip and writes the one file that goes to the factory.',
    receives: ['From each block: its outline and pins, its timing model and its layout stream', 'The signoff results of every block'],
    produces: ['The floorplan, pin positions and budgets of each block', 'The layout stream of the whole chip'],
    handsTo: ['physical', 'factory'],
    pages: [
      ['hierarchy', 'blocks'],
      ['hierarchy', 'budgets'],
      ['hierarchy', 'handoffs'],
      ['tapeout', 'stream-out'],
    ],
  },
  {
    id: 'factory',
    group: 'line',
    name: 'Factory, test and packaging',
    said: '"the fab", "foundry", "test engineering", "product engineering"',
    does: 'Makes the masks, builds the wafers, tests every die and packages the good ones. Its measurements of real silicon go into the next version of the process kit, and the patterns that failing dies failed go back to the test team.',
    receives: ['The layout stream of the whole chip', 'The test patterns'],
    produces: ['Masks, wafers and packaged chips', 'Yield figures, and which patterns the failing dies failed', 'Measurements of transistors and wires as they came out'],
    handsTo: ['kit', 'test'],
    pages: [
      ['tapeout', 'masks'],
      ['tapeout', 'wafer-to-package'],
    ],
  },
  {
    id: 'verification',
    group: 'alongside',
    name: 'Design verification',
    said: '"DV", "verification", "the testbench", "coverage"',
    does: 'Tries to prove the code wrong before it is built. It writes tests that drive the code in simulation, compares what comes out with what the specification says, and measures how much of the code the tests reached.',
    receives: ['The specification', 'Every release of the code'],
    produces: ['Tests and their results', 'Bug reports', 'Recordings of signal activity, which power analysis reads'],
    handsTo: ['logic', 'timing'],
    pages: [['rtl', 'processor-core']],
    gap: 'This course has no topic of its own on verification. The linked page replays one simulation.',
  },
  {
    id: 'test',
    group: 'alongside',
    name: 'Design for test',
    said: '"DFT", "scan insertion", "the test team"',
    does: 'Makes the chip testable after manufacture. It swaps flip-flops for scan flip-flops, joins them into chains, and works out the patterns that the tester will shift through them.',
    receives: ['The netlist', 'How many pins the package can spare for test', 'From the factory: which patterns failed on which dies'],
    produces: ['A netlist with scan', 'Constraints for test mode', 'The test patterns, with the answers a good chip gives'],
    handsTo: ['physical', 'factory'],
    pages: [
      ['test', 'why-test'],
      ['test', 'scan-chains'],
      ['test', 'test-cost'],
    ],
  },
  {
    id: 'libraries',
    group: 'base',
    name: 'Libraries and memories',
    said: '"the library team", "IP", "memory compiler", "characterization"',
    does: 'Designs the standard cells and the memories once, and describes each of them in every form a tool needs. Every team from synthesis on reads these files, and none of them edits one.',
    receives: ['The transistor models and the rules of the process kit'],
    produces: [
      'Liberty files: timing and power, one for each corner',
      'LEF files: the outline and pins of each cell',
      'The layout stream of each cell',
      'A transistor netlist and a simulation model of each cell',
    ],
    handsTo: ['synthesis', 'physical', 'timing', 'pv', 'flow'],
    pages: [
      ['gates', 'cell'],
      ['gates', 'library-files'],
      ['hierarchy', 'macros'],
    ],
  },
  {
    id: 'kit',
    group: 'base',
    name: 'Process design kit',
    said: '"PDK", "the kit", "tech files", "a new kit version"',
    does: 'The factory describes its process to designers as a kit of files: how its transistors behave, which shapes it can print, and how much resistance and capacitance its wires have. A new version of the kit can move any number downstream.',
    receives: ['Measurements from the factory'],
    produces: [
      'Transistor models for circuit simulation',
      'Rule files for physical verification',
      'The technology file: layers, wire widths and spacings',
      'Tables for extracting the resistance and capacitance of wires',
    ],
    handsTo: ['libraries', 'physical', 'timing', 'pv', 'flow'],
    pages: [
      ['transistors', 'operate'],
      ['modern-processes', 'rules'],
      ['modern-processes', 'tech-file'],
    ],
  },
  {
    id: 'flow',
    group: 'base',
    name: 'Flow and tools',
    said: '"CAD", "methodology", "design automation", "the flow"',
    does: 'Builds the scripts that run each step the same way for every block, and keeps tools, kit and libraries at versions that work together. It also builds what sits around the steps: checks before a handoff, tracking of runs, and the pages where reports are collected. The open-source flow scripts used all through this course play this part.',
    receives: ['The tools, from their makers', 'Each new version of the kit and of the libraries', 'Requests from every team that runs a step'],
    produces: ['The flow: scripts and settings for every step', 'The environment that fixes which versions run together', 'Checks, run tracking and collected reports'],
    handsTo: ['synthesis', 'test', 'physical', 'timing', 'pv', 'integration'],
    pages: [['flow', 'overview']],
  },
];

const TEAM: Record<TeamId, Team> = Object.fromEntries(TEAMS.map((t) => [t.id, t])) as Record<TeamId, Team>;

type Relation = 'selected' | 'gives' | 'gets' | 'both' | 'none';

function relation(team: Team, selected: Team): Relation {
  if (team.id === selected.id) return 'selected';
  const gives = team.handsTo.includes(selected.id);
  const gets = selected.handsTo.includes(team.id);
  if (gives && gets) return 'both';
  if (gives) return 'gives';
  if (gets) return 'gets';
  return 'none';
}

const RELATION_TEXT: Record<Relation, string> = {
  selected: 'Selected',
  gives: 'Hands to it',
  gets: 'Receives from it',
  both: 'Both directions',
  none: '',
};

function names(ids: TeamId[]): string {
  return ids.map((id) => TEAM[id].name).join(', ');
}

function TeamButton({ team, order, state, onSelect }: { team: Team; order: number | null; state: Relation; onSelect: () => void }) {
  const tone =
    state === 'selected'
      ? 'border-ds-ink-line bg-ds-mint text-ds-ink shadow-ds-chip'
      : state === 'none'
        ? 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
        : 'border-ds-ink-line bg-ds-sheet text-ds-ink';
  return (
    <button
      type="button"
      aria-pressed={state === 'selected'}
      onClick={onSelect}
      className={`flex min-h-[88px] w-full flex-col justify-between rounded-[11px] border-[1.5px] p-3 text-left transition-colors ${tone}`}
    >
      <span className="text-[14px] font-bold leading-tight">
        {order !== null && <span className="mr-1.5 font-ds-mono text-xs tabular-nums">{order}</span>}
        {team.name}
      </span>
      <span className="mt-2 font-ds-mono text-xs font-semibold">{RELATION_TEXT[state]}</span>
    </button>
  );
}

const PANEL_TERM = 'font-ds-mono text-xs font-bold uppercase tracking-wide text-ds-muted';
const PANEL_LIST = 'mt-1.5 space-y-1 text-[14px] leading-snug text-ds-ink-body';

function TeamPanel({ team }: { team: Team }) {
  const group = GROUPS.find((g) => g.id === team.group) ?? GROUPS[0];
  const from = TEAMS.filter((t) => t.handsTo.includes(team.id)).map((t) => t.id);
  return (
    <div className="space-y-4 p-5" aria-live="polite">
      <div>
        <p className="font-ds-mono text-xs font-bold text-ds-muted">{group.label}</p>
        <h3 className="mt-1.5 font-ds-display text-[21px] font-bold leading-snug text-ds-ink">{team.name}</h3>
        <p className="mt-1.5 font-ds-mono text-[13px] leading-snug text-ds-muted">You will hear {team.said}</p>
        <p className="mt-3 text-[14.5px] leading-relaxed text-ds-ink-body">{team.does}</p>
      </div>
      <dl className="space-y-3.5">
        <div>
          <dt className={PANEL_TERM}>Receives</dt>
          <dd>
            <ul className={PANEL_LIST}>
              {team.receives.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-[13px] leading-snug text-ds-muted">{from.length ? `From ${names(from)}.` : 'From outside these teams.'}</p>
          </dd>
        </div>
        <div>
          <dt className={PANEL_TERM}>Produces</dt>
          <dd>
            <ul className={PANEL_LIST}>
              {team.produces.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="mt-1.5 text-[13px] leading-snug text-ds-muted">For {names(team.handsTo)}.</p>
          </dd>
        </div>
        <div>
          <dt className={PANEL_TERM}>In this course</dt>
          <dd>
            <ul className={PANEL_LIST}>
              {team.pages.map(([topicId, slug]) => {
                const { topic, page } = findTopicPage(topicId, slug);
                return (
                  <li key={page.path}>
                    <Link to={page.path} className={INLINE_LINK}>
                      {topic.shortTitle}: {page.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {team.gap && <p className="mt-1.5 text-[13px] leading-snug text-ds-muted">{team.gap}</p>}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function TeamsLab() {
  const [selectedId, setSelectedId] = useState<TeamId>('physical');
  const selected = TEAM[selectedId];
  return (
    <LabFrame
      title="Who hands what to whom"
      subtitle="Select a team to see what it receives, what it produces and where its work goes"
      provenance="Educational Model"
      provenanceDetail="A general picture of how the work on a digital chip is divided, put together from public descriptions of the industry. It is not the organisation of any one company. Names and borders differ from one company to the next, and a small company gives several of these roles to the same people. The files named are the ones this course reads in its other topics."
    >
      <div className={LAB_GRID}>
        <div className={`${LAB_STAGE} space-y-5`}>
          {GROUPS.map((group) => {
            const teams = TEAMS.filter((t) => t.group === group.id);
            return (
              <div key={group.id} role="group" aria-labelledby={`teams-${group.id}`}>
                <h3 id={`teams-${group.id}`} className="px-1 text-[14px] font-bold text-ds-ink">
                  {group.label}
                  <span className="ml-2 font-normal text-ds-muted">{group.note}</span>
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 md:grid-cols-4">
                  {teams.map((team, i) => (
                    <TeamButton
                      key={team.id}
                      team={team}
                      order={group.id === 'line' ? i + 1 : null}
                      state={relation(team, selected)}
                      onSelect={() => setSelectedId(team.id)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          <p className="px-1 text-[13px] leading-relaxed text-ds-muted">
            A team with a dark outline hands work to the selected team, receives work from it, or both. The rest
            are greyed.
          </p>
        </div>
        <TeamPanel team={selected} />
      </div>
    </LabFrame>
  );
}

/* -------------------------------------------------------------------------- */
/* Text under the lab                                                          */
/* -------------------------------------------------------------------------- */

const DL = 'mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line';
const DL_ROW = 'grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]';

const BORDERS: { border: string; file: string; text: string; topic: string; slug: string }[] = [
  {
    border: 'Logic design to everyone after it',
    file: 'The constraints',
    text: 'The constraints of the processor core collect its input pins in a loop with one character too many. The list stays empty, the command that uses it constrains nothing, and no tool reports an error. Every step downstream read the same file and inherited the same gap.',
    topic: 'rtl',
    slug: 'constraints',
  },
  {
    border: 'Design for test to signoff',
    file: 'The netlist with scan',
    text: 'Scan gave gcd two inputs it did not have before. The equivalence check at the end of the flow compared the new netlist with the one from before scan, could not match the two inputs, and stopped the run. Nothing was wrong with the design. Nobody had told the checker that scan enable is held at 0.',
    topic: 'test',
    slug: 'test-cost',
  },
  {
    border: 'One block to the block beside it',
    file: 'The timing budget',
    text: 'A path that crosses from one block into another has two owners, and each checks its own half against its own share of the clock period. Both reports can be clean while the two shares add up to more than a period.',
    topic: 'hierarchy',
    slug: 'budgets',
  },
];

const RELEASES: { what: string; from: string; reruns: string }[] = [
  {
    what: 'The code',
    from: 'Logic design',
    reruns: 'Verification and synthesis, then every step after synthesis. Late in a project the change is patched into the layout as a late fix instead.',
  },
  {
    what: 'The constraints',
    from: 'Logic design first, then every team that adds to them',
    reruns: 'Synthesis, place and route, and timing signoff. The timing result can change with the layout untouched.',
  },
  {
    what: 'The netlist',
    from: 'Synthesis, design for test',
    reruns: 'Physical design from placement on, and the test patterns, which belong to one exact netlist.',
  },
  {
    what: 'The layout of a block',
    from: 'Physical design',
    reruns: 'Extraction, every signoff check, and the merge at the top level.',
  },
  {
    what: 'A library',
    from: 'Libraries and memories',
    reruns: 'Every step from synthesis on, for the blocks that use it. New timing numbers need a new analysis. A changed cell outline needs a new layout.',
  },
  {
    what: 'The process kit',
    from: 'The factory',
    reruns: 'The libraries first, then everything that reads them.',
  },
  {
    what: 'The flow, or a tool',
    from: 'Flow and tools',
    reruns: 'Nothing at once. Results from two versions of a flow cannot be compared safely, so teams move to a new version together, at a moment they agree on.',
  },
];

function TeamsFindings() {
  const lateFixes = findTopicPage('late-fixes', 'change-orders');
  return (
    <>
      <section className="mt-14">
        <SectionHeading>A loop, not a line</SectionHeading>
        <p className={PROSE}>
          The lab reads from left to right, and it is easy to picture each team finishing its work and passing
          it on. No project runs that way. Physical design starts on an early netlist while the code is still
          changing, to learn in time whether the block fits and where its wires will crowd. Signoff runs on
          whatever layout exists this week. A handoff is therefore a series of releases, each with a name, and
          the first question about any result is which release it was run on.
        </p>
        <p className={PROSE}>
          Work also travels backwards. A path that place and route cannot make fast enough goes back to logic
          design as a request to change the code. Late in a project that change arrives as a{' '}
          <Link to={lateFixes.page.path} className={INLINE_LINK}>
            late fix
          </Link>
          , patched into the layout without starting again. As the tapeout date comes closer, less and less is
          allowed to change: first the code is frozen, then the netlist, and near the end every single change
          needs approval.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Three borders this course ran into</SectionHeading>
        <p className={PROSE}>
          At a border between two teams, a file means one thing to the team that wrote it and another to the
          team that reads it. The designs of this course are small and were built by one flow, and they still
          met three such borders.
        </p>
        <dl className={DL}>
          {BORDERS.map((b) => {
            const { topic, page } = findTopicPage(b.topic, b.slug);
            return (
              <div key={b.border} className={DL_ROW}>
                <dt className="text-[15px] font-bold text-ds-ink">
                  {b.border}
                  <span className="mt-1 block font-ds-mono text-[13px] font-normal text-ds-muted">{b.file}</span>
                </dt>
                <dd className="text-[15px] leading-relaxed text-ds-ink-body">
                  {b.text}{' '}
                  <Link to={page.path} className={INLINE_LINK}>
                    {topic.shortTitle}: {page.label}
                  </Link>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="mt-14">
        <SectionHeading>When one team releases, who runs again</SectionHeading>
        <p className={PROSE}>
          This is the practical form of the lab. Each row is something a team hands over, and the work that a
          new version of it sets off.
        </p>
        <div className="ds-sheet mt-6 max-w-5xl overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left">
            <caption className={CAPTION}>What a new release sets off</caption>
            <thead>
              <tr className={`${HEAD_ROW} bg-ds-draft`}>
                {['A new version of', 'Comes from', 'Who runs again'].map((h) => (
                  <th key={h} scope="col" className="px-5 py-3 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y-[1.5px] divide-ds-line">
              {RELEASES.map((r) => (
                <tr key={r.what}>
                  <th scope="row" className="px-5 py-3.5 align-top text-[15px] font-bold text-ds-ink">
                    {r.what}
                  </th>
                  <td className="px-5 py-3.5 align-top text-[14.5px] leading-relaxed text-ds-ink-body">{r.from}</td>
                  <td className="px-5 py-3.5 align-top text-[14.5px] leading-relaxed text-ds-ink-body">{r.reruns}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function FlowTeamsPage({ completedChapters, onChapterCompleted }: FlowTeamsPageProps) {
  const { topic, page } = findTopicPage('flow', 'teams');
  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        <p>
          The flow on the last page is a chain of steps. On a real project each step belongs to a team, and
          what moves between teams is files. This page goes through the same flow by who does the work, what
          each team is handed and what it hands on.
        </p>
      }
    >
      <TeamsLab />
      <TeamsFindings />

      <WordsYoullHear
        intro="The words for the work itself are in the other topics. These are the words for who does it and for the moment it changes hands."
        terms={[
          { term: 'Front end and back end', said: '"FE", "BE", "front-end", "back-end"', meaning: 'Roughly, the work before the netlist exists and the work after it: code and verification on one side, layout and signoff on the other. Where synthesis falls depends on the company.' },
          { term: 'Handoff', said: '"handoff", "deliverable", "handoff checklist"', meaning: 'The moment one team gives its output to the next, and the list of files and checks that must be complete for it.' },
          { term: 'Release', said: '"a drop", "netlist drop", "a tag", "the latest release"', meaning: 'One named version of a team\'s output. Every result downstream belongs to the releases it was run on.' },
          { term: 'Freeze', said: '"RTL freeze", "code freeze", "netlist freeze"', meaning: 'The date after which something changes only through approved late fixes.' },
          { term: 'Owner', said: '"block owner", "who owns this path"', meaning: 'The person or team responsible for a block, a file or a failing check.' },
          { term: 'Signoff', said: '"signoff", "signoff criteria", "clean"', meaning: 'The agreed final checks, and the act of declaring them passed. Clean means no violations left, or none that are not waived.' },
          { term: 'Waiver', said: '"waiver", "waived", "a waiver list"', meaning: 'A recorded decision to accept a violation, with the reason and who approved it.' },
          { term: 'Closure', said: '"timing closure", "converging", "closing the block"', meaning: 'The last loops between layout and signoff in which the remaining violations go to zero.' },
          { term: 'Quality of results', said: '"QoR", "a QoR table"', meaning: 'The timing, area and power of one run, usually compared with an earlier run.' },
          { term: 'Flow', said: '"the flow", "flow version", "methodology"', meaning: 'The scripts and settings that run every step. Methodology is the set of rules for how the steps are to be used.' },
          { term: 'Design automation', said: '"CAD", "the CAD team", "EDA"', meaning: 'The team that builds and maintains the flow and the tools around it. EDA is the name for the tools and for the industry that sells them.' },
          { term: 'Process design kit', said: '"PDK", "the kit", "kit version"', meaning: 'The files in which the factory describes its process: transistor models, rules and technology files.' },
          { term: 'IP', said: '"IP", "hard IP", "soft IP", "third-party IP"', meaning: 'A block made by another team or bought from another company. Soft IP is delivered as code. Hard IP is delivered as a finished layout.' },
        ]}
      />

      <CheckYourself
        chapterId={topicPageCheckId(topic.id, page.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'which-release',
            prompt: 'A timing report for a block looks much better than the one from last week. What is the first thing to ask?',
            options: [
              { id: 'a', label: 'Which release of the netlist, the constraints and the libraries each of the two runs used.' },
              { id: 'b', label: 'How many engineers worked on the block.' },
              { id: 'c', label: 'Whether the report was written in the morning or at night.' },
            ],
            correctId: 'a',
            explanation:
              'A result belongs to the exact versions of its inputs. A better number can be a better layout. It can also be a constraint that was loosened or lost, or a different library.',
          },
          {
            id: 'new-kit',
            prompt: 'The factory sends a new version of its process kit. Which team has to act first?',
            options: [
              { id: 'a', label: 'Chip integration, because it writes the final layout stream.' },
              { id: 'b', label: 'Libraries and memories, because every cell is described from the models and rules in the kit, and the later teams read those descriptions.' },
              { id: 'c', label: 'Design verification, because the code has to be simulated again.' },
            ],
            correctId: 'b',
            explanation:
              'The kit feeds the libraries, and the libraries feed every step from synthesis on. The code and its simulation do not depend on the process at all.',
          },
        ]}
      />
    </TopicShell>
  );
}
