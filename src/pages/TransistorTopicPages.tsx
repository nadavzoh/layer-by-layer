import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { ManifestData, MosfetSweepsData } from '../types/chip';
import { loadMosfetSweeps } from '../data/loader';
import { findTopic } from '../data/course';
import { formatCurrentUa } from '../lib/mosfet';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { DeepDive } from '../components/course/TopicElements';
import { MathFormula } from '../components/course/format';
import { TransistorLesson, type LessonStep } from '../components/transistor/TransistorLesson';
import {
  InverterTransferChart,
  InverterTransientChart,
  OutputCurveChart,
  TransferLogChart,
} from '../components/transistor/DeviceCharts';
import { InverterSchematic, SwitchCircuit, type Conduction } from '../components/transistor/Schematics';
import { classifyRegime, interpolateIdUa, kneeVdsV, outputCurveUa } from '../lib/mosfet';

interface TopicPageProps {
  manifest: ManifestData;
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

const TOPIC = findTopic('transistors');
const [SWITCH_PAGE, BUILD_PAGE, OPERATE_PAGE, CMOS_PAGE] = TOPIC.pages;

function useMosfetSweeps(): { sweeps: MosfetSweepsData | null; error: string | null } {
  const [sweeps, setSweeps] = useState<MosfetSweepsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadMosfetSweeps()
      .then((d) => {
        if (!cancelled) setSweeps(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load transistor simulation data');
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return { sweeps, error };
}

function LoadingNote({ error }: { error: string | null }) {
  return (
    <p className="mt-10 font-ds-mono text-xs font-semibold text-ds-muted">
      {error ?? 'Loading SKY130 transistor simulation data...'}
    </p>
  );
}

function simulatorName(sweeps: MosfetSweepsData): string {
  return sweeps.simulator.split(':')[0].trim();
}

function Fact({ label, value, detail }: { label: string; value: ReactNode; detail: string }) {
  return (
    <div className="ds-meter">
      <div className="text-xs font-semibold text-ds-muted">{label}</div>
      <div className="mt-1 text-[19px] font-bold text-ds-ink">{value}</div>
      <p className="mt-1 font-ds-sans text-[13px] leading-snug text-ds-muted">{detail}</p>
    </div>
  );
}

function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="font-ds-display text-[28px] font-extrabold text-ds-ink">{children}</h2>;
}

const prose = 'prose-measure mt-3 text-[16px] leading-[1.7] text-ds-ink-body';

/* -------------------------------------------------------------------------- */
/* 01  The Switch                                                              */
/* -------------------------------------------------------------------------- */

export function TransistorSwitchPage({ manifest, completedChapters, onChapterCompleted }: TopicPageProps) {
  const [inputHigh, setInputHigh] = useState(false);
  const largest = useMemo(
    () => manifest.specimens.reduce((a, b) => (b.metrics.cellCount > a.metrics.cellCount ? b : a)),
    [manifest],
  );
  const vdd = 1.8;

  return (
    <TopicShell
      topic={TOPIC}
      page={SWITCH_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Strip away the software, the architecture, and the logic, and a digital chip is one idea repeated: a
          switch that is flipped by electricity instead of a finger. Get that one component right and everything
          else in this guide, from logic gates to timing signoff, is a consequence.
        </p>
      }
    >
      <section className="mt-12">
        <SectionHeading>What makes a switch useful for computing</SectionHeading>
        <p className={prose}>
          A light switch will not do. To compute, a switch needs three properties. It must be controlled by a
          voltage, so one switch can flip another. Its output must be a clean voltage too, either high or low,
          so chains of switches do not blur the signal. And it must be tiny, fast, and nearly free, because a
          useful chip needs millions of them.
        </p>
        <p className={prose}>
          Chips agree on just two voltages. In the SKY130 process used throughout this guide, logic 0 is 0 V
          and logic 1 is {vdd.toFixed(1)} V. Flip the input below and watch what the output does.
        </p>
      </section>

      <LabFrame
        title="A switch that another switch can flip"
        subtitle="The input voltage closes or opens the switch. The output is always the opposite of the input."
        provenance="Educational Model"
        provenanceDetail="An idealized switch with a resistor load. A real transistor is not a perfect switch; the next pages show how close it gets."
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="border-b-[1.5px] border-ds-line bg-ds-draft p-4 lg:border-b-0 lg:border-r-[1.5px]">
            <SwitchCircuit inputHigh={inputHigh} vddV={vdd} />
          </div>
          <div className="space-y-4 p-6">
            <div>
              <p className="text-[14px] font-semibold text-ds-ink">Set the input</p>
              <div className="ds-segmented mt-2" role="tablist" aria-label="Input voltage">
                <button type="button" role="tab" aria-selected={!inputHigh} className="ds-segmented-item" onClick={() => setInputHigh(false)}>
                  0.0 V (logic 0)
                </button>
                <button type="button" role="tab" aria-selected={inputHigh} className="ds-segmented-item" onClick={() => setInputHigh(true)}>
                  {vdd.toFixed(1)} V (logic 1)
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="ds-meter">
                <div className="text-xs font-semibold text-ds-muted">Input</div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{inputHigh ? '1' : '0'}</div>
              </div>
              <div className="ds-meter">
                <div className="text-xs font-semibold text-ds-muted">Switch</div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{inputHigh ? 'Closed' : 'Open'}</div>
              </div>
              <div className={`ds-meter ${inputHigh ? '' : 'ds-meter-highlight'}`}>
                <div className="text-xs font-semibold text-ds-muted">Output</div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{inputHigh ? '0' : '1'}</div>
              </div>
            </div>
            <p className="text-[15px] leading-relaxed text-ds-ink-body">
              {inputHigh
                ? 'Input high: the switch closes and connects the output straight to ground. The output is dragged down to 0 V.'
                : 'Input low: the switch is open, so nothing pulls the output down. The load lifts it to the supply voltage.'}
            </p>
            <div className="ds-note">
              You just built a NOT gate, also called an inverter. Because its output is a voltage, it can drive
              the input of the next switch. That is the whole trick behind digital logic.
            </div>
          </div>
        </div>
      </LabFrame>

      <section className="mt-12">
        <SectionHeading>The switch is a transistor</SectionHeading>
        <p className={prose}>
          On a chip, that switch is a transistor: a patch of silicon whose ability to conduct is controlled by a
          voltage on a terminal called the gate. It has no moving parts, so it can be made almost unimaginably
          small and can flip billions of times per second.
        </p>
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
          <Fact
            label="Shortest gate in SKY130"
            value="150 nm"
            detail="Roughly 500 times narrower than a human hair. Leading-edge chips are far smaller still."
          />
          <Fact
            label={`Standard cells in the ${largest.name}`}
            value={largest.metrics.cellCount.toLocaleString()}
            detail="Each cell holds a handful of transistors. This is the largest real design in this guide."
          />
          <Fact
            label="Voltages that matter"
            value={`0 V and ${vdd.toFixed(1)} V`}
            detail="Everything in between is a signal in transit. How long that transit takes becomes timing."
          />
        </div>
      </section>

      <section className="mt-12">
        <SectionHeading>Where this topic goes</SectionHeading>
        <div className="ds-sheet mt-5 overflow-hidden">
          <div className="divide-y-[1.5px] divide-ds-line">
            {TOPIC.pages.slice(1).map((p, i) => (
              <Link
                key={p.slug}
                to={p.path}
                className="group grid grid-cols-1 items-center gap-3 px-5 py-4 text-ds-ink no-underline transition-colors hover:bg-ds-draft md:grid-cols-[220px_1fr_auto]"
              >
                <span className="font-ds-display text-[18px] font-bold group-hover:text-ds-mint-deep">
                  <span className="mr-2.5 font-ds-mono text-xs font-bold text-ds-muted">{String(i + 2).padStart(2, '0')}</span>
                  {p.label}
                </span>
                <span className="text-[15px] text-ds-ink-body">{p.summary}</span>
                <span className="font-ds-mono text-xs font-semibold text-ds-muted">{p.minutes} min</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <CheckYourself
        chapterId={topicPageCheckId(TOPIC.id, SWITCH_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'why-voltage',
            prompt: 'Why must the switch be controlled by a voltage and also produce a voltage?',
            options: [
              { id: 'a', label: 'So the output of one switch can directly control the next one, letting switches be chained into logic.' },
              { id: 'b', label: 'Because voltages travel faster than currents inside silicon.' },
              { id: 'c', label: 'So the chip can run without a power supply.' },
            ],
            correctId: 'a',
            explanation:
              'Logic is built by chaining. If outputs and inputs speak the same language (high or low voltage), any switch can drive any other.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 02  Build One                                                               */
/* -------------------------------------------------------------------------- */

const BUILD_STEPS: LessonStep[] = [
  {
    id: 'wafer',
    tab: 'Wafer',
    title: 'Start with a slab of P-type silicon',
    body: (
      <>
        <p>
          Pure silicon barely conducts. Each atom shares its four outer electrons with its neighbors, so almost
          none are free to move.
        </p>
        <p>
          Chipmakers mix in a trace of boron, which has one electron too few. Every boron atom leaves a mobile
          gap called a hole. The result is P-type silicon: a weak conductor whose moving charges are positive.
        </p>
      </>
    ),
    noteHead: 'Why it matters',
    note: 'This slab is the body of the transistor. Everything else is built into it or on top of it.',
    layers: { doped: false, oxide: false, poly: false, contacts: false },
    facts: [
      { label: 'Layer', value: 'Substrate (body)' },
      { label: 'Material', value: 'Silicon with a trace of boron' },
      { label: 'Moving charge', value: 'Holes (positive)' },
      { label: 'In SKY130', value: 'Built on 200 mm wafers' },
    ],
  },
  {
    id: 'doping',
    tab: 'Doping',
    title: 'Implant two N+ islands',
    body: (
      <>
        <p>
          Next, donor atoms are fired into two regions. Donors carry one electron too many, so these islands
          become N-type, crowded with free electrons (the + means heavily doped). One will be the source of
          electrons, the other the drain.
        </p>
        <p>
          Electrons cannot cross between the islands yet. The P-type gap has no free electrons to carry them,
          and each island is wrapped in a barrier zone, drawn as a dashed halo, called a depletion region.
        </p>
      </>
    ),
    noteHead: 'So far',
    note: 'An open switch: two conductors separated by a gap that will not conduct.',
    layers: { doped: true, oxide: false, poly: false, contacts: false },
    facts: [
      { label: 'Layer', value: 'Source and drain' },
      { label: 'Material', value: 'Silicon with donor atoms (N+)' },
      { label: 'Moving charge', value: 'Electrons (negative)' },
      { label: 'In SKY130', value: 'Layout layers diff + nsdm' },
    ],
  },
  {
    id: 'oxide',
    tab: 'Oxide',
    title: 'Grow a skin of glass',
    body: (
      <>
        <p>
          Heat the wafer in oxygen and its surface turns into silicon dioxide: glass, an excellent insulator.
          Over the gap, the film is kept only about 4 nm thick, a dozen or so molecular layers.
        </p>
        <p>
          That is thin enough for an electric field to reach through, yet it blocks current from flowing into
          the silicon below.
        </p>
      </>
    ),
    noteHead: 'The key trick',
    note: 'The gate will control the silicon without touching it. Holding the switch on or off therefore costs almost no power.',
    layers: { doped: true, oxide: true, poly: false, contacts: false },
    facts: [
      { label: 'Layer', value: 'Gate oxide' },
      { label: 'Material', value: 'Silicon dioxide (glass)' },
      { label: 'Job', value: 'Insulate the gate' },
      { label: 'In SKY130', value: 'About 4.1 nm thick' },
    ],
  },
  {
    id: 'gate',
    tab: 'Gate',
    title: 'Lay down the polysilicon gate',
    body: (
      <>
        <p>
          A strip of polysilicon, a conductor, goes on top of the glass. Gate, glass, and silicon body now form
          a tiny capacitor sitting directly over the gap.
        </p>
        <p>
          The gate length, measured from the source side to the drain side, is the headline dimension of any
          chip process. SKY130 is called a 130 nm process, and its shortest drawn gate is 150 nm.
        </p>
      </>
    ),
    noteHead: 'How fabs really do it',
    note: 'In production the gate is built first and the source and drain are implanted afterwards. The gate shields the gap, so the islands line up with its edges automatically. This is called self-alignment.',
    layers: { doped: true, oxide: true, poly: true, contacts: false },
    facts: [
      { label: 'Layer', value: 'Gate' },
      { label: 'Material', value: 'Polysilicon' },
      { label: 'Job', value: 'Control electrode' },
      { label: 'In SKY130', value: '150 nm minimum length' },
    ],
  },
  {
    id: 'contacts',
    tab: 'Contacts',
    title: 'Land contacts on the terminals',
    body: (
      <>
        <p>
          Finally, metal plugs land on the source, the gate, and the drain so wires can reach them. A fourth
          connection, not drawn here, ties the body to ground.
        </p>
        <p>
          That is a complete NMOS transistor: three terminals you can wire, sitting on one shared slab. Switch
          to the Front Cross-Section to see the stack the way process engineers draw it.
        </p>
      </>
    ),
    noteHead: 'Next',
    note: 'On the next page you put voltages on these terminals and watch what the silicon does.',
    layers: { doped: true, oxide: true, poly: true, contacts: true },
    facts: [
      { label: 'Layer', value: 'Contacts' },
      { label: 'Material', value: 'Metal plugs' },
      { label: 'Job', value: 'Wire up the terminals' },
      { label: 'In SKY130', value: 'Layer licon, up to li1' },
    ],
  },
];

export function TransistorBuildPage({ completedChapters, onChapterCompleted }: TopicPageProps) {
  const { sweeps, error } = useMosfetSweeps();
  return (
    <TopicShell
      topic={TOPIC}
      page={BUILD_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          A transistor is not assembled from parts. It is grown and patterned in layers, straight into a wafer
          of silicon. Step through the five layers of an NMOS transistor, the workhorse switch of digital logic.
        </p>
      }
    >
      {sweeps ? <TransistorLesson mode="build" steps={BUILD_STEPS} sweeps={sweeps} /> : <LoadingNote error={error} />}

      <CheckYourself
        chapterId={topicPageCheckId(TOPIC.id, BUILD_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'oxide-role',
            prompt: 'What is the job of the thin glass layer under the gate?',
            options: [
              { id: 'a', label: 'It carries the current from the source to the drain.' },
              { id: 'b', label: 'It insulates the gate, so the gate can influence the silicon through an electric field without current flowing into it.' },
              { id: 'c', label: 'It supplies the free electrons for the channel.' },
            ],
            correctId: 'b',
            explanation:
              'The oxide is an insulator. The gate acts on the silicon purely through its electric field, which is why holding a transistor on or off takes almost no power.',
          },
          {
            id: 'why-open',
            prompt: 'With no voltage on the gate, why can current not flow from source to drain?',
            options: [
              { id: 'a', label: 'The two N+ islands are separated by P-type silicon, which has no free electrons to bridge them.' },
              { id: 'b', label: 'The metal contacts are not connected yet.' },
              { id: 'c', label: 'Polysilicon blocks electrons from leaving the source.' },
            ],
            correctId: 'a',
            explanation:
              'Source and drain are full of electrons, but the gap between them is P-type. Until something changes that gap, the path is open.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 03  Switch It On                                                            */
/* -------------------------------------------------------------------------- */

function buildOperateSteps(sweeps: MosfetSweepsData): LessonStep[] {
  const nfet = sweeps.nfet;
  const vdd = sweeps.vddV;
  const vth = nfet.metrics.vthV ?? 0.7;
  const kneeFull = kneeVdsV(nfet.vdsAxisV, outputCurveUa(nfet, vdd));
  const all = { doped: true, oxide: true, poly: true, contacts: true };
  return [
    {
      id: 'off',
      tab: 'Off',
      title: 'Gate at 0 V: the switch is open',
      body: (
        <>
          <p>
            The drain sits at the full {vdd.toFixed(1)} V supply, pulling hard. Yet almost nothing flows,
            because the P-type gap under the gate has no free electrons to carry a current.
          </p>
          <p>
            Look closely at the current meter, though. It does not read zero. A few picoamps always sneak
            across.
          </p>
        </>
      ),
      noteHead: 'Remember this',
      note: 'Off is not zero. Multiplied by millions of transistors, this trickle becomes the leakage power of a chip.',
      layers: all,
      vgs: 0,
      vds: vdd,
    },
    {
      id: 'threshold',
      tab: 'Threshold',
      title: 'Raise the gate: a channel appears',
      body: (
        <>
          <p>
            A positive gate voltage sends an electric field through the glass (the amber arrows). The field
            pushes holes away and pulls electrons up against the oxide.
          </p>
          <p>
            Past about {vth.toFixed(2)} V, the threshold voltage, enough electrons gather to form a continuous
            sheet: the channel. The source and drain are now bridged.
          </p>
        </>
      ),
      noteHead: 'Try it',
      note: `Drag Vgs back and forth across ${vth.toFixed(2)} V and watch the green channel appear and vanish.`,
      layers: all,
      vgs: Math.min(vdd, Math.round((vth + 0.2) * 20) / 20),
      vds: 0.1,
    },
    {
      id: 'linear',
      tab: 'Linear',
      title: 'Small drain voltage: a tunable resistor',
      body: (
        <>
          <p>
            With a channel in place and a small drain voltage, electrons drift from source to drain. The
            current rises in step with Vds, exactly like a resistor.
          </p>
          <p>
            A higher gate voltage thickens the channel and lowers that resistance. This is the linear region.
          </p>
        </>
      ),
      noteHead: 'Try it',
      note: 'Keep Vds near 0.15 V and sweep Vgs. You are tuning the resistance of the switch.',
      layers: all,
      vgs: vdd,
      vds: 0.15,
    },
    {
      id: 'saturation',
      tab: 'Saturation',
      title: 'Large drain voltage: the current levels off',
      body: (
        <>
          <p>
            Push Vds higher and the current stops keeping up. Near the drain, the voltage between gate and
            channel shrinks, the channel thins, and finally it pinches off before reaching the drain.
          </p>
          <p>
            Past that knee, each extra volt on the drain adds only a little current. This is saturation, where
            a transistor spends its time while a logic gate is switching.
          </p>
        </>
      ),
      noteHead: 'Detail that matters',
      note: `Textbooks place the knee at Vgs minus Vth (${(vdd - vth).toFixed(2)} V here). In this 150 nm device the simulated knee arrives near ${kneeFull.toFixed(2)} V, because electrons hit a speed limit in the strong field. Engineers call it velocity saturation.`,
      layers: all,
      vgs: vdd,
      vds: vdd,
    },
  ];
}

function formatRatio(ratio: number): string {
  if (ratio >= 1e9) return `${(ratio / 1e9).toFixed(1)} billion to 1`;
  if (ratio >= 1e6) return `${Math.round(ratio / 1e6)} million to 1`;
  return `${Math.round(ratio).toLocaleString()} to 1`;
}

function OperateLabs({ sweeps }: { sweeps: MosfetSweepsData }) {
  const nfet = sweeps.nfet;
  const vdd = sweeps.vddV;
  const vth = nfet.metrics.vthV ?? 0.7;
  const [curveVgs, setCurveVgs] = useState(1.2);
  const [curveVds, setCurveVds] = useState(0.9);
  const [leakVgs, setLeakVgs] = useState(0);

  const knee = kneeVdsV(nfet.vdsAxisV, outputCurveUa(nfet, curveVgs));
  const idUa = interpolateIdUa(nfet, curveVgs, curveVds);
  const regime = classifyRegime(curveVgs, curveVds, vth, knee);
  const leak = formatCurrentUa(interpolateIdUa(nfet, leakVgs, vdd));
  const swing = nfet.metrics.subthresholdSwingMvPerDecade;

  return (
    <>
      <section className="mt-14">
        <SectionHeading>The whole picture in one chart</SectionHeading>
        <p className={prose}>
          Every transistor datasheet draws the same family of curves: drain current against drain voltage, one
          curve per gate voltage. Steep on the left (linear), nearly flat on the right (saturation). These are
          not textbook curves. They are simulated from the SKY130 foundry model of a real transistor.
        </p>
      </section>

      <LabFrame
        title="Output curves of a real SKY130 transistor"
        subtitle={`${nfet.device}, ${nfet.widthUm} um wide, ${nfet.lengthUm} um long`}
        provenance="Physics Simulation"
        provenanceDetail={`${simulatorName(sweeps)} DC sweep of the ${nfet.device} BSIM4 model from the open SKY130 PDK (typical corner, 27 C), on a ${nfet.gridStepV} V bias grid.`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="border-b-[1.5px] border-ds-line p-4 lg:border-b-0 lg:border-r-[1.5px]">
            <OutputCurveChart nfet={nfet} vgs={curveVgs} vds={curveVds} kneeV={knee} idUa={idUa} />
          </div>
          <div className="space-y-3.5 bg-ds-draft p-5">
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
              <label htmlFor="curve-vgs" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">
                  Gate voltage, <MathFormula tex="V_{\text{gs}}" />
                </span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums">{curveVgs.toFixed(2)} V</span>
              </label>
              <input id="curve-vgs" type="range" min={0} max={vdd} step={0.05} value={curveVgs} onChange={(e) => setCurveVgs(Number(e.target.value))} className="ds-slider ds-slider-amber mt-2.5 w-full" />
            </div>
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
              <label htmlFor="curve-vds" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">
                  Drain voltage, <MathFormula tex="V_{\text{ds}}" />
                </span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums">{curveVds.toFixed(2)} V</span>
              </label>
              <input id="curve-vds" type="range" min={0} max={vdd} step={0.05} value={curveVds} onChange={(e) => setCurveVds(Number(e.target.value))} className="ds-slider mt-2.5 w-full" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="ds-meter ds-meter-highlight !bg-ds-mint-tint">
                <div className="text-xs font-semibold text-ds-muted">Drain current</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">
                  {formatCurrentUa(idUa).value} {formatCurrentUa(idUa).unit}
                </div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">Region</div>
                <div className="mt-1 text-[18px] font-bold capitalize text-ds-ink">{regime}</div>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-ds-muted">
              The solid curve is your gate voltage. The dashed line marks its knee. Dotted curves show four
              reference gate voltages.
            </p>
          </div>
        </div>
      </LabFrame>

      <section className="mt-14">
        <SectionHeading>Off is not zero</SectionHeading>
        <p className={prose}>
          Plot the same current on a logarithmic axis and the region below threshold comes into view. The
          current does not stop at the threshold. It falls off a cliff, dropping by a factor of ten for every{' '}
          {swing !== null ? `${swing.toFixed(0)} mV` : 'fraction of a volt'} the gate is lowered, but it never
          reaches zero. That residual trickle is why an idle chip still drains a battery, and it returns later
          in the Power topic as leakage.
        </p>
      </section>

      <LabFrame
        title="Leakage below the threshold"
        subtitle="Drain current against gate voltage, logarithmic axis, drain held at the full supply"
        provenance="Physics Simulation"
        provenanceDetail={`${simulatorName(sweeps)} DC sweep of ${nfet.device} with Vds = ${nfet.transfer.vdsSatV} V. Threshold extracted by the constant-current method: ${nfet.metrics.vthMethod}.`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="border-b-[1.5px] border-ds-line p-4 lg:border-b-0 lg:border-r-[1.5px]">
            <TransferLogChart nfet={nfet} vgs={leakVgs} />
          </div>
          <div className="space-y-3.5 bg-ds-draft p-5">
            <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
              <label htmlFor="leak-vgs" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">
                  Gate voltage, <MathFormula tex="V_{\text{gs}}" />
                </span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums">{leakVgs.toFixed(2)} V</span>
              </label>
              <input id="leak-vgs" type="range" min={0} max={vdd} step={0.05} value={leakVgs} onChange={(e) => setLeakVgs(Number(e.target.value))} className="ds-slider ds-slider-amber mt-2.5 w-full" />
              <p className="mt-2.5 font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">
                Id = {leak.value} {leak.unit}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">On current</div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{nfet.metrics.ionUa.toFixed(0)} uA</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">Off current</div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{nfet.metrics.ioffPa.toFixed(1)} pA</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">On / off ratio</div>
                <div className="mt-1 font-ds-sans text-[15px] font-bold text-ds-ink">{formatRatio(nfet.metrics.onOffRatio)}</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">
                  Threshold, <MathFormula tex="V_{\text{th}}" />
                </div>
                <div className="mt-1 text-[17px] font-bold text-ds-ink">{vth.toFixed(2)} V</div>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-ds-muted">
              Currents are per micrometer of gate width. A wider transistor carries proportionally more, on
              and off.
            </p>
          </div>
        </div>
      </LabFrame>

      <DeepDive
        title="Operating regions and the 60 mV/decade thermal limit"
        summary="How cutoff, linear, and saturation regimes arise, and why Boltzmann physics sets a floor on how sharply any MOSFET can turn off."
      >
        <p>
          A MOSFET moves through three regimes as gate voltage (<MathFormula tex="V_{\text{gs}}" />) and drain voltage
          (<MathFormula tex="V_{\text{ds}}" />) vary against its threshold voltage (<MathFormula tex="V_{\text{th}}" />):
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-ds-ink">
              Cutoff (<MathFormula tex="V_{\text{gs}} < V_{\text{th}}" />):
            </strong>{' '}
            no continuous inversion channel forms, but thermal energy still kicks a small tail of electrons over the
            barrier, causing exponential subthreshold leakage.
          </li>
          <li>
            <strong className="text-ds-ink">
              Linear / triode (<MathFormula tex="V_{\text{gs}} > V_{\text{th}},\; V_{\text{ds}} < V_{\text{gs}} - V_{\text{th}}" />):
            </strong>{' '}
            the channel spans source to drain like a voltage-controlled resistor, so drain current rises roughly
            linearly with <MathFormula tex="V_{\text{ds}}" />.
          </li>
          <li>
            <strong className="text-ds-ink">
              Saturation (<MathFormula tex="V_{\text{gs}} > V_{\text{th}},\; V_{\text{ds}} \ge V_{\text{gs}} - V_{\text{th}}" />):
            </strong>{' '}
            the channel pinches off near the drain, and current levels out (roughly proportional to{' '}
            <MathFormula tex="W / L" /> and overdrive <MathFormula tex="V_{\text{gs}} - V_{\text{th}}" />). In short
            modern transistors, carrier velocity saturates even earlier, flattening the curve sooner.
          </li>
        </ul>
        <p>
          In cutoff, electron energies follow a Boltzmann thermal distribution, which puts a hard physical limit on
          subthreshold slope: at room temperature (<MathFormula tex="300\text{ K}" />), a MOSFET cannot drop current
          by a factor of 10 in less than roughly <MathFormula tex="60\text{ mV/decade}" /> of gate voltage (often 70
          to 100 mV/decade in real planar devices). That thermal floor is why chip designers cannot lower supply
          voltage and threshold voltage arbitrarily without leakage exploding, and why 3D FinFET and gate-all-around
          transistors were invented to tighten gate control.
        </p>
      </DeepDive>
    </>
  );
}

export function TransistorOperatePage({ completedChapters, onChapterCompleted }: TopicPageProps) {
  const { sweeps, error } = useMosfetSweeps();
  const steps = useMemo(() => (sweeps ? buildOperateSteps(sweeps) : null), [sweeps]);
  return (
    <TopicShell
      topic={TOPIC}
      page={OPERATE_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          The transistor is built. Now drive it. Two voltages decide everything: the gate voltage opens the
          channel, and the drain voltage pulls electrons through it. Every current reading on this page is
          simulated from the foundry model of a real SKY130 transistor.
        </p>
      }
    >
      {sweeps && steps ? (
        <>
          <TransistorLesson mode="operate" steps={steps} sweeps={sweeps} />
          <OperateLabs sweeps={sweeps} />
        </>
      ) : (
        <LoadingNote error={error} />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TOPIC.id, OPERATE_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'threshold',
            prompt: 'What happens when the gate voltage rises above the threshold voltage?',
            options: [
              { id: 'a', label: 'The oxide starts conducting current from the gate into the channel.' },
              { id: 'b', label: 'The gate field gathers enough electrons under the oxide to form a conducting channel between source and drain.' },
              { id: 'c', label: 'The source and drain islands physically grow until they touch.' },
            ],
            correctId: 'b',
            explanation:
              'The gate never conducts. Its field attracts electrons to the surface, and above threshold they form a continuous sheet that bridges source and drain.',
          },
          {
            id: 'leakage',
            prompt: 'A transistor has its gate at 0 V. How much current flows from drain to source?',
            options: [
              { id: 'a', label: 'Exactly zero, because the channel is gone.' },
              { id: 'b', label: 'The full on current, because the drain is still at the supply voltage.' },
              { id: 'c', label: 'A tiny but nonzero leakage current, which adds up across millions of transistors.' },
            ],
            correctId: 'c',
            explanation:
              'Below threshold the current falls exponentially but never reaches zero. That leakage is a real line item in the power budget of every chip.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 04  The CMOS Pair                                                           */
/* -------------------------------------------------------------------------- */

function sampleAt(xs: readonly number[], ys: readonly number[], x: number): number {
  let idx = 0;
  for (let i = 0; i < xs.length; i += 1) if (xs[i] <= x) idx = i;
  const next = Math.min(xs.length - 1, idx + 1);
  if (next === idx) return ys[idx];
  const t = (x - xs[idx]) / (xs[next] - xs[idx]);
  return ys[idx] + (ys[next] - ys[idx]) * t;
}

function CmosLabs({ sweeps }: { sweeps: MosfetSweepsData }) {
  const inv = sweeps.inverter;
  const vdd = inv.vddV;
  const [vin, setVin] = useState(0);

  const vout = sampleAt(inv.vtc.vinV, inv.vtc.voutV, vin);
  const supplyUa = sampleAt(inv.vtc.vinV, inv.vtc.supplyUa, vin);
  const crowbar = supplyUa / inv.metrics.peakCrowbarUa;
  const both = crowbar > 0.05;
  const outHigh = vout > vdd / 2;
  const pmos: Conduction = outHigh ? 'on' : both ? 'partial' : 'off';
  const nmos: Conduction = outHigh ? (both ? 'partial' : 'off') : 'on';
  const supply = formatCurrentUa(supplyUa);
  const ratio = sweeps.nfet.metrics.ionUa / sweeps.pfet.metrics.ionUa;

  return (
    <>
      <LabFrame
        title="The inverter inside every SKY130 chip"
        subtitle={`${inv.cell}: NMOS ${inv.nfetWidthUm} um wide, PMOS ${inv.pfetWidthUm} um wide, both ${inv.lengthUm} um long`}
        provenance="Physics Simulation"
        provenanceDetail={`${simulatorName(sweeps)} DC sweep of the two transistors inside ${inv.cell} (${sweeps.nfet.device} and ${sweeps.pfet.device}), using the open SKY130 device models at the typical corner.`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="border-b-[1.5px] border-ds-line bg-ds-draft p-4 lg:border-b-0 lg:border-r-[1.5px]">
            <InverterSchematic vin={vin} vout={vout} vddV={vdd} pmos={pmos} nmos={nmos} />
            <div className="mt-2 rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
              <label htmlFor="inv-vin" className="flex items-baseline justify-between gap-3">
                <span className="text-[14px] font-semibold text-ds-ink">Input voltage, Vin</span>
                <span className="font-ds-mono text-[14px] font-bold tabular-nums">{vin.toFixed(2)} V</span>
              </label>
              <input id="inv-vin" type="range" min={0} max={vdd} step={0.02} value={vin} onChange={(e) => setVin(Number(e.target.value))} className="ds-slider ds-slider-amber mt-2.5 w-full" />
            </div>
          </div>
          <div className="p-4">
            <InverterTransferChart inverter={inv} vin={vin} />
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="ds-meter">
                <div className="text-xs font-semibold text-ds-muted">Output</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">{vout.toFixed(2)} V</div>
              </div>
              <div className={`ds-meter ${both ? '' : 'ds-meter-highlight'}`}>
                <div className="text-xs font-semibold text-ds-muted">Current from supply</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">
                  {supply.value} {supply.unit}
                </div>
              </div>
              <div className="ds-meter">
                <div className="text-xs font-semibold text-ds-muted">Who is conducting</div>
                <div className="mt-1 font-ds-sans text-[14.5px] font-bold leading-snug text-ds-ink">
                  {both ? 'Both, briefly' : outHigh ? 'PMOS only' : 'NMOS only'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </LabFrame>

      <section className="mt-12">
        <SectionHeading>Read the curve</SectionHeading>
        <p className={prose}>
          At either end, one transistor is fully on and the other is off. The output sits firmly at the supply
          or at ground, and the only current is leakage, measured in picoamps. That is the reason CMOS won:
          a gate that is not switching burns almost nothing.
        </p>
        <p className={prose}>
          In the middle, the output snaps from high to low over a narrow input range
          {inv.metrics.vilV !== null && inv.metrics.vihV !== null
            ? ` (about ${inv.metrics.vilV.toFixed(2)} V to ${inv.metrics.vihV.toFixed(2)} V)`
            : ''}
          {inv.metrics.switchingThresholdV !== null
            ? `, crossing the Vout = Vin line at ${inv.metrics.switchingThresholdV.toFixed(2)} V`
            : ''}
          . This steepness cleans up signals: a slightly sagging 1 or a slightly noisy 0 at the input still
          produces a crisp output. The amber hump is the price. While the input passes through the middle,
          both transistors conduct at once and current runs straight from supply to ground, peaking at{' '}
          {inv.metrics.peakCrowbarUa.toFixed(1)} uA. Slow input edges linger in that zone and waste power.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Switching takes time</SectionHeading>
        <p className={prose}>
          The output of a gate drives wires and the gates of other transistors, and all of them behave like
          small capacitors that must be charged or drained. A transistor delivers only so much current, so the
          output cannot follow the input instantly.
        </p>
      </section>

      <LabFrame
        title="One inverter, one switching event"
        subtitle={`${inv.cell} driving a ${inv.transient.loadCapFf} fF load`}
        provenance="Physics Simulation"
        provenanceDetail={`${simulatorName(sweeps)} transient simulation of ${inv.cell} transistors with a ${inv.transient.loadCapFf} fF capacitor on the output and 40 ps input edges. Delays are measured between the 50% crossings.`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <div className="border-b-[1.5px] border-ds-line p-4 lg:border-b-0 lg:border-r-[1.5px]">
            <InverterTransientChart inverter={inv} />
          </div>
          <div className="space-y-3 bg-ds-draft p-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">Output falls in</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">
                  {inv.transient.tphlPs !== null ? `${inv.transient.tphlPs.toFixed(0)} ps` : 'n/a'}
                </div>
                <div className="mt-0.5 text-xs text-ds-muted">NMOS pulls down</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">Output rises in</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">
                  {inv.transient.tplhPs !== null ? `${inv.transient.tplhPs.toFixed(0)} ps` : 'n/a'}
                </div>
                <div className="mt-0.5 text-xs text-ds-muted">PMOS pulls up</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">NMOS on current</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">{sweeps.nfet.metrics.ionUa.toFixed(0)} uA</div>
                <div className="mt-0.5 text-xs text-ds-muted">per um of width</div>
              </div>
              <div className="ds-meter !bg-ds-sheet">
                <div className="text-xs font-semibold text-ds-muted">PMOS on current</div>
                <div className="mt-1 text-[18px] font-bold text-ds-ink">{sweeps.pfet.metrics.ionUa.toFixed(0)} uA</div>
                <div className="mt-0.5 text-xs text-ds-muted">per um of width</div>
              </div>
            </div>
            <p className="text-[14px] leading-relaxed text-ds-ink-body">
              Width for width, the PMOS carries about {ratio.toFixed(1)} times less current than the NMOS,
              because its moving charges are holes, which travel through silicon more slowly than electrons.
              That is why the cell draws its PMOS wider ({inv.pfetWidthUm} um against {inv.nfetWidthUm} um),
              and why the rising edge is still the slower one.
            </p>
          </div>
        </div>
      </LabFrame>

      <section className="mt-12">
        <SectionHeading>Where this leads</SectionHeading>
        <p className={prose}>
          Those few tens of picoseconds are the raw material of everything downstream. Chain gates together
          and their delays add up into a path. Check every path against the clock and you have static timing
          analysis. Sum the leakage and the switching current of every gate and you have the power budget.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/learn/gates/pairs" className="ds-btn ds-btn-compact no-underline">
            <span>Build gates from pairs like this</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
          <Link to="/learn/timing/paths" className="ds-btn ds-btn-compact no-underline">
            <span>See delay become Timing (STA)</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
          <Link to="/learn/power/breakdown" className="ds-btn ds-btn-compact no-underline">
            <span>See leakage become Power</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
          </Link>
        </div>
        <p className="prose-measure mt-5 text-[14.5px] leading-relaxed text-ds-muted">
          Next in the course: Logic Gates and Standard Cells, where pairs like this one are combined into NAND
          and NOR gates, then into the flip-flop that remembers a bit, then packaged as the cells a chip is
          assembled from.
        </p>
      </section>
    </>
  );
}

export function TransistorCmosPage({ completedChapters, onChapterCompleted }: TopicPageProps) {
  const { sweeps, error } = useMosfetSweeps();
  return (
    <TopicShell
      topic={TOPIC}
      page={CMOS_PAGE}
      completedChapters={completedChapters}
      lead={
        <>
          <p>
            An NMOS transistor is good at pulling an output down to ground. Its mirror image, the PMOS, is
            built with the doping reversed: it turns on when its gate is low, and it is good at pulling an
            output up to the supply.
          </p>
          <p className="mt-3">
            Wire one of each to the same input and exactly one of them conducts at a time. The resistor load
            from the first page is gone, and so is the current it wasted. This pairing is the C in CMOS:
            complementary.
          </p>
        </>
      }
    >
      {sweeps ? <CmosLabs sweeps={sweeps} /> : <LoadingNote error={error} />}

      <CheckYourself
        chapterId={topicPageCheckId(TOPIC.id, CMOS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'static',
            prompt: 'Why does a CMOS inverter draw almost no current while its input is held steady?',
            options: [
              { id: 'a', label: 'Because one of its two transistors is always off, so there is no path from supply to ground.' },
              { id: 'b', label: 'Because both transistors are off whenever the input is not changing.' },
              { id: 'c', label: 'Because the supply voltage is disconnected between clock edges.' },
            ],
            correctId: 'a',
            explanation:
              'With a steady input, exactly one transistor conducts. The other blocks the path between supply and ground, leaving only leakage.',
          },
          {
            id: 'wider-pmos',
            prompt: 'Why is the PMOS in a standard cell usually drawn wider than the NMOS?',
            options: [
              { id: 'a', label: 'PMOS transistors need more area to dissipate heat.' },
              { id: 'b', label: 'Holes move more slowly than electrons, so a PMOS needs extra width to deliver comparable current.' },
              { id: 'c', label: 'A wider PMOS reduces the leakage of the NMOS below it.' },
            ],
            correctId: 'b',
            explanation:
              'Per micrometer of width a PMOS delivers less current. Widening it brings the rising edge closer to the speed of the falling edge.',
          },
        ]}
      />
    </TopicShell>
  );
}
