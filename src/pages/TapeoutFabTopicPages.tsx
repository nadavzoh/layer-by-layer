import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { TapeoutData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import {
  Choice,
  INLINE_LINK,
  LAB_GRID,
  LAB_LEGEND,
  LAB_STAGE,
  LAB_TOOLBAR,
  LabPanel,
  NEXT_LINK,
  Swatch,
  count,
  type StepText,
} from '../components/course/LabParts';
import { PrintModel } from '../components/tapeout/PrintModel';
import { WAFER_SWATCHES, WaferMap, dieLuck, dieYield, diesOnWafer } from '../components/tapeout/WaferMap';
import {
  FILES_PAGE,
  IMPLANT_LAYERS,
  MASKS_PAGE,
  STREAM_LAYERS,
  TAPEOUT_TOPIC,
  WAFER_PAGE,
  streamOf,
  useTapeout,
  type TapeoutPageProps,
} from '../components/tapeout/shared';

/* -------------------------------------------------------------------------- */
/* 02  From drawing to mask to silicon                                         */
/* -------------------------------------------------------------------------- */

const PRINT_LAYERS = [
  { id: 'poly', label: 'Polysilicon' },
  { id: 'licon1', label: 'Contacts' },
  { id: 'li1', label: 'Local wire' },
  { id: 'met1', label: 'Metal 1' },
];

const BLUR_MAX = 130;

/** In the model a long line of width w still prints while the blur is below w / LINE, and a lone square while it is below w / SQUARE. */
const LINE = 1.349;
const SQUARE = 2.103;

/** The error function, to about seven digits (Abramowitz and Stegun, 7.1.26). */
function erf(x: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return x < 0 ? -y : y;
}

/** How wide the model prints a lone line, or a lone square, that was drawn `drawn` wide. Zero when it does not print. */
function printedWidth(drawn: number, blur: number, square: boolean): number {
  if (blur === 0) return drawn;
  const k = Math.SQRT2 * blur;
  // The light left at a distance x from the centre of the shape, along the line through its middle.
  const light = (x: number) => 0.5 * (erf((drawn / 2 - x) / k) + erf((drawn / 2 + x) / k)) * (square ? erf(drawn / (2 * k)) : 1);
  if (light(0) < 0.5) return 0;
  let inside = 0;
  let outside = drawn;
  for (let i = 0; i < 40; i += 1) {
    const middle = (inside + outside) / 2;
    if (light(middle) >= 0.5) inside = middle;
    else outside = middle;
  }
  return 2 * inside;
}

function describePrint(layer: string, narrowestNm: number, blurNm: number): StepText {
  const square = layer === 'licon1';
  const limit = Math.floor(narrowestNm / (square ? SQUARE : LINE));
  const what = square ? 'a lone square contact' : 'a long line at the least width';
  const printed = Math.round(printedWidth(narrowestNm, blurNm, square));
  const meters = [
    { label: 'Blur', value: `${blurNm} nm`, highlight: true },
    { label: 'Narrowest drawn here', value: `${narrowestNm} nm`, detail: square ? 'A square contact' : 'The width of a line' },
    { label: 'Prints in this model as', value: printed ? `${printed} nm` : 'Nothing', detail: square ? 'A lone square of that size, across its middle' : 'A lone line of that width' },
    { label: 'Gone in this model at', value: `${limit} nm of blur`, detail: square ? 'A lone square' : 'A lone line that narrow' },
  ];
  if (blurNm === 0) {
    return {
      title: 'A perfect print',
      body: (
        <>
          <p>
            With no blur the print is the drawing. Every corner is square and every line ends where it was
            drawn to end. No real machine does this.
          </p>
          <p>Raise the blur to see what goes first.</p>
        </>
      ),
      meters,
    };
  }
  if (blurNm < limit * 0.55) {
    if (square) {
      return {
        title: 'Squares print as circles',
        body: (
          <>
            <p>
              The dashed outline is the drawing and the filled shape is the print. A corner has less of the
              shape around it to hold the light up, and a contact is nothing but corners. Every one prints as
              a circle, a little smaller than it was drawn.
            </p>
            <p>
              That is why every contact on this layer is drawn at one fixed size. The process is tuned to
              print that one square well.
            </p>
          </>
        ),
        meters,
      };
    }
    return {
      title: 'Corners round and ends pull back',
      body: (
        <>
          <p>
            The dashed outline is the drawing and the filled shape is the print. Wide shapes keep their edges
            where they were. Corners round off, because a corner has less of the shape around it to hold the
            light up. Line ends pull back for the same reason.
          </p>
          <p>
            A contact drawn exactly at the end of a line would now be partly uncovered. This is why the rules
            make a line reach past its contact.
          </p>
        </>
      ),
      meters,
    };
  }
  if (blurNm < limit) {
    return {
      title: square ? 'The squares have become dots' : 'Narrow shapes shrink',
      body: (
        <>
          <p>
            {square
              ? 'Every contact now prints smaller than it was drawn, and a smaller contact carries less current through more resistance.'
              : `The narrowest lines now print thinner than drawn and end well short of the drawing. ${layer === 'poly' ? 'A thinner gate is a different transistor' : 'A thinner wire has more resistance'}, and a line that ends short can miss its contact.`}{' '}
            Neither can be left to chance.
          </p>
          <p>
            In this model {what} disappears at {limit} nm of blur.
          </p>
        </>
      ),
      meters,
    };
  }
  return {
    title: 'Shapes are missing',
    body: (
      <>
        <p>
          Past {limit} nm of blur, {what} gets less than half the light even at its centre, and does not print
          at all. What is left of this layer would not make a working circuit.
        </p>
        <p>
          The least widths and spacings in the rule book of a process sit a safe distance on the working side
          of this cliff.
        </p>
      </>
    ),
    meters,
  };
}

function PrintLab({ data }: { data: TapeoutData }) {
  const [layer, setLayer] = useState('poly');
  const [blur, setBlur] = useState(40);
  const narrowestNm = data.window.layers.find((l) => l.name === layer)?.narrowestNm ?? 0;
  const style = STREAM_LAYERS.find((l) => l.name === layer) ?? STREAM_LAYERS[0];
  const label = PRINT_LAYERS.find((l) => l.id === layer)?.label ?? '';
  const summary = `Part of gcd on the layer ${label.toLowerCase()}: the drawn shapes as dashed outlines, and filled inside them what a blur of ${blur} nm leaves printed.`;
  return (
    <LabFrame
      title="What light makes of a drawing"
      subtitle="One flip-flop of gcd and its neighbours, one layer at a time"
      provenance="Educational Model"
      provenanceDetail="The outlines are real shapes from the layout stream of gcd. The print is a model: the drawing is blurred by the chosen amount, and a point counts as printed where more than half the light is left. Real optics, resist and etching are more involved, and a factory fits its own models to measured wafers."
    >
      <div className={LAB_TOOLBAR}>
        <Choice label="Layer" options={PRINT_LAYERS} value={layer} onChange={setLayer} />
        <label className="ml-auto flex items-center gap-3 text-[13px] font-semibold text-ds-ink">
          Blur
          <input
            type="range"
            className="ds-slider w-48"
            min={0}
            max={BLUR_MAX}
            step={5}
            value={blur}
            onChange={(e) => setBlur(Number(e.target.value))}
            aria-valuetext={`${blur} nanometers`}
          />
          <span className="w-16 font-ds-mono text-[13px] tabular-nums text-ds-ink-body">{blur} nm</span>
        </label>
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <PrintModel window={data.window} layer={layer} blurNm={blur} summary={summary} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color="transparent" dashed>
              As drawn
            </Swatch>
            <Swatch color={style.fill}>As printed in the model</Swatch>
          </div>
        </div>
        <LabPanel kicker={label} text={describePrint(layer, narrowestNm, blur)} />
      </div>
    </LabFrame>
  );
}

function MaskFindings({ data }: { data: TapeoutData }) {
  const gcd = streamOf(data, 'gcd');
  const patterned = new Set(gcd.layers.filter((l) => l.purpose === 'drawing' && (STREAM_LAYERS.some((s) => s.name === l.name) || IMPLANT_LAYERS.includes(l.name))).map((l) => l.name));
  const gate = data.window.layers.find((l) => l.name === 'poly')?.narrowestNm ?? 0;
  return (
    <>
      <section className="mt-14">
        <SectionHeading>One layer at a time</SectionHeading>
        <p className={PROSE}>
          A chip is built the way{' '}
          <Link to="/learn/transistors/build" className={INLINE_LINK}>
            the transistor of the second topic
          </Link>{' '}
          was: from the bottom up, one layer after another. Each layer takes the same few steps. The wafer is
          coated with a film that light changes. Light is shone through a mask, a plate of glass that carries
          the pattern of this one layer. The film is washed away where the light did, or did not, reach it.
          What the film no longer covers is then etched away, or doped, or filled with metal. The rest of the
          film is stripped, and the wafer goes on to the next layer.
        </p>
        <p className={PROSE}>
          The stream of gcd draws on {patterned.size} layers that shape something on the wafer. The factory
          works out its masks from them, and the count does not have to match one for one: a mask can be
          computed from several drawn layers, and a drawn layer can feed several masks. Either way a chip takes
          some tens of masks and several hundred steps, and a wafer spends weeks in the factory.
        </p>
        <p className={PROSE}>
          A set of masks is made once for a design and is one of the large fixed costs of a chip. That is why{' '}
          <Link to="/learn/late-fixes/change-orders" className={INLINE_LINK}>
            a late fix
          </Link>{' '}
          that needs new wires only is so much cheaper than one that moves transistors: only the masks of the
          metal layers are made again.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>The mask is not the drawing</SectionHeading>
        <p className={PROSE}>
          The gates of this kit are {gate} nm wide. Most layers of most chips are printed with light of 193 nm,
          and at the leading edge the shapes are a small fraction of that. The lab shows what follows when a
          shape is no wider than the blur of the light that prints it.
        </p>
        <p className={PROSE}>
          So the factory does not put the drawing on the mask. It computes mask shapes that will print as the
          drawing: it lengthens line ends, adds bumps on outside corners, takes notches out of inside ones, and
          lays thin bars beside lone lines, too thin to print, that help the line print. This happens after
          tapeout, in the factory's own software, and takes a great deal of computing. The design team never
          sees the result.
        </p>
        <p className={PROSE}>
          Where that is still not enough, a layer is split between several masks or printed with light of a
          far shorter wavelength.{' '}
          <Link to="/learn/modern-processes/rules" className={INLINE_LINK}>
            Modern Processes
          </Link>{' '}
          showed what both do to the rule book.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>What the rules promised</SectionHeading>
        <p className={PROSE}>
          This is where the rules of{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          come from. A least width is the narrowest line the factory will promise to print. A least spacing
          is the narrowest gap it will promise to keep open. And because each mask is lined up with the layers
          already on the wafer, and never perfectly, a wire has to overlap its contact by a margin on every
          side.
        </p>
        <p className={PROSE}>
          The rule book is a contract. The designer draws only what the rules allow. The factory, in return,
          takes it on itself to make whatever passes come out as drawn, closely enough to work. A layout that
          has passed the checks is one the factory has agreed to build.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${TAPEOUT_TOPIC.id}/${WAFER_PAGE.slug}`} className={NEXT_LINK}>
            Next: {WAFER_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TapeoutMasksPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  const { data, error } = useTapeout();
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={MASKS_PAGE}
      completedChapters={completedChapters}
      lead="A factory builds a chip one layer at a time, and prints each layer with light through a mask. What lands on the wafer is close to the drawing and never equal to it."
    >
      {data ? (
        <>
          <PrintLab data={data} />
          <MaskFindings data={data} />
        </>
      ) : (
        <LoadingNote error={error} what="the layout data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TAPEOUT_TOPIC.id, MASKS_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'line-end',
            prompt: 'Why do design rules make a wire extend past the contact at its end?',
            options: [
              { id: 'a', label: 'To lower the resistance of the wire.' },
              { id: 'b', label: 'Printed line ends pull back and masks are never lined up perfectly, so a contact drawn right at the end could be left partly uncovered.' },
              { id: 'c', label: 'So that the router has room to add a second contact later.' },
            ],
            correctId: 'b',
            explanation:
              'The extension is margin for two things the factory cannot avoid: the end of a printed line is shorter and rounder than the drawing, and each layer lands a little off the one below.',
          },
          {
            id: 'mask-shapes',
            prompt: 'Do the shapes on a mask match the shapes in the layout stream?',
            options: [
              { id: 'a', label: 'Yes. The mask is the drawing, made larger.' },
              { id: 'b', label: 'No. The factory computes mask shapes that will print as the drawing, after the design team has handed the stream over.' },
              { id: 'c', label: 'No. The router changes them during stream-out.' },
            ],
            correctId: 'b',
            explanation:
              'The stream says what should end up on the wafer. Working out what the mask must carry for that to happen is the job of the factory, done after tapeout.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 03  From wafer to packaged chip                                             */
/* -------------------------------------------------------------------------- */

const WAFER_MM = 300;

const DIE_SIZES = [
  { id: 5, label: '5 mm' },
  { id: 10, label: '10 mm' },
  { id: 20, label: '20 mm' },
];

const DENSITY_MAX = 50;

function WaferLab() {
  const [dieMm, setDieMm] = useState(10);
  const [hundredths, setHundredths] = useState(10);
  const density = hundredths / 100;
  const expected = dieYield(dieMm, density);
  const dies = diesOnWafer(dieMm, WAFER_MM);
  const good = dies.filter(([x, y]) => dieLuck(x / dieMm, y / dieMm) < expected).length;
  const areaCm2 = (dieMm * dieMm) / 100;
  const text: StepText = {
    title: density === 0 ? 'Every die works' : expected > 0.8 ? 'Most dies work' : expected > 0.4 ? 'A large die pays twice' : 'Most of the wafer is lost',
    body: (
      <>
        <p>
          {count(dies.length)} whole dies of {dieMm} by {dieMm} mm fit on a wafer {WAFER_MM} mm across. With{' '}
          {density.toFixed(2)} fatal defects on each square centimeter, a die of {areaCm2} cm2 has a{' '}
          {Math.round(expected * 100)}% chance of holding none.
        </p>
        <p>
          A wafer costs about the same whatever is printed on it, so the cost of a good die is the cost of the
          wafer divided by the number of good dies. Double the side of the die: a quarter as many fit, and
          each is more likely to be hit.
        </p>
      </>
    ),
    meters: [
      { label: 'Good dies', value: count(good), detail: `of ${count(dies.length)} on this wafer`, highlight: true },
      { label: 'Expected yield', value: `${(expected * 100).toFixed(expected < 0.1 ? 1 : 0)}%`, detail: 'Share of dies with no defect' },
      { label: 'Die area', value: `${areaCm2} cm2` },
      { label: 'Defects on one die', value: (areaCm2 * density).toFixed(2), detail: 'On average' },
    ],
  };
  const summary = `A round wafer ${WAFER_MM} mm across, covered by a grid of ${count(dies.length)} square dies of ${dieMm} mm. ${count(good)} are marked good and ${count(dies.length - good)} defective, scattered at random.`;
  return (
    <LabFrame
      title="Good dies on one wafer"
      subtitle="Choose the size of the die and how clean the factory is"
      provenance="Educational Model"
      provenanceDetail="The yield is the simplest model in use: defects fall at random, any one of them kills a die, so the share of good dies is e to the power of minus die area times defect density. Which dies are drawn as defective is fixed in advance and is not a measurement. Real yield models add the clustering of defects and the dies lost at the edge."
    >
      <div className={LAB_TOOLBAR}>
        <Choice label="Side of the die" options={DIE_SIZES} value={dieMm} onChange={setDieMm} />
        <label className="ml-auto flex items-center gap-3 text-[13px] font-semibold text-ds-ink">
          Defects on each cm2
          <input
            type="range"
            className="ds-slider w-44"
            min={0}
            max={DENSITY_MAX}
            step={1}
            value={hundredths}
            onChange={(e) => setHundredths(Number(e.target.value))}
            aria-valuetext={`${density.toFixed(2)} defects on each square centimeter`}
          />
          <span className="w-10 font-ds-mono text-[13px] tabular-nums text-ds-ink-body">{density.toFixed(2)}</span>
        </label>
      </div>
      <div className={LAB_GRID}>
        <div className={LAB_STAGE}>
          <div className="flex justify-center overflow-x-auto">
            <WaferMap dieMm={dieMm} waferMm={WAFER_MM} yieldShare={expected} summary={summary} />
          </div>
          <div className={LAB_LEGEND}>
            <Swatch color={WAFER_SWATCHES.good}>Good die</Swatch>
            <Swatch color={WAFER_SWATCHES.bad}>Die with a defect</Swatch>
            <Swatch color={WAFER_SWATCHES.wafer}>Wafer with no whole die on it</Swatch>
          </div>
        </div>
        <LabPanel kicker={`Die of ${dieMm} mm, ${density.toFixed(2)} defects on each cm2`} text={text} />
      </div>
    </LabFrame>
  );
}

function WaferFindings({ data }: { data: TapeoutData }) {
  const usable = Math.PI * (WAFER_MM / 2) ** 2;
  const copies = (dieUm: number) => usable / (dieUm / 1000) ** 2;
  const gcd = streamOf(data, 'gcd');
  const core = streamOf(data, 'core');
  return (
    <>
      <section className="mt-14">
        <SectionHeading>The two designs of this course on that wafer</SectionHeading>
        <p className={PROSE}>
          gcd is {gcd.dieUm.toFixed(0)} um on a side. By area alone, about {Math.round(copies(gcd.dieUm) / 1e6)}{' '}
          million copies would fit on one such wafer, and about {count(Math.round(copies(core.dieUm) / 1e4) * 10)}{' '}
          thousand of the processor core. At that size nearly every copy would work: the chance that a defect
          lands on so small a die is close to nothing. Yield is a worry of large chips. The die of 20 mm in
          the lab has {count(Math.round(400 / (gcd.dieUm / 1000) ** 2 / 1000))} thousand times the area of gcd.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Test on the wafer</SectionHeading>
        <p className={PROSE}>
          The dies are tested before the wafer is cut. A card of fine needles is lowered onto the pads of one
          die, the tester runs the patterns of{' '}
          <Link to="/learn/test/scan-chains" className={INLINE_LINK}>
            Design for Test
          </Link>{' '}
          through it, and the card steps on to the next die. The result is a map of the wafer with every die
          marked pass or fail, much like the one above.
        </p>
        <p className={PROSE}>
          The reason to test this early is cost. A package and the work of putting a die into it can cost more
          than the die did, and a defective die is cheapest to throw away before either is spent on it.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Cut, package, test again</SectionHeading>
        <p className={PROSE}>
          The wafer is sawn along the empty lanes between the dies. Each good die is mounted in a package,
          which does three jobs: it connects the tiny pads of the die to pins or solder balls large enough for
          a circuit board, it protects the die, and it carries the heat away. The pads are joined to the
          package by fine wires around the edge of the die, or by solder bumps spread over its whole face
          with the die turned upside down.
        </p>
        <p className={PROSE}>
          Then every chip is tested once more, in its package, because packaging can break things too. This is
          usually the more thorough test: at high and low temperature, at full speed, across the range of
          supply voltages. Chips from one wafer do not all run at the same speed, for the reasons the corners
          of{' '}
          <Link to="/learn/timing/corners" className={INLINE_LINK}>
            Timing
          </Link>{' '}
          exist. Some products are sorted at this point into faster and slower grades.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading>Why signoff is so careful</SectionHeading>
        <p className={PROSE}>
          From tapeout to the first packaged chips takes months. A mistake found then costs a new set of masks,
          or part of one, and the same months again. A piece of software with a bug gets a patch. A chip with a
          bug gets a second tapeout.
        </p>
        <p className={PROSE}>
          Every check in the Signoff part of this course exists because of that. Timing at every corner,
          noise, power, reliability, physical verification and equivalence are all ways of finding on a
          computer, in days, what would otherwise be found on silicon, in months.
        </p>
        <p className="mt-8">
          <Link to={`/learn/${TAPEOUT_TOPIC.id}/${FILES_PAGE.slug}`} className={NEXT_LINK}>
            Next: {FILES_PAGE.title} <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </p>
      </section>
    </>
  );
}

export function TapeoutWaferPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  const { data, error } = useTapeout();
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={WAFER_PAGE}
      completedChapters={completedChapters}
      lead="A finished wafer holds many copies of the chip, and some of them do not work. What is left is to find the good ones, cut them out and put each in a package."
    >
      <WaferLab />
      {data ? <WaferFindings data={data} /> : <LoadingNote error={error} what="the layout data" />}

      <CheckYourself
        chapterId={topicPageCheckId(TAPEOUT_TOPIC.id, WAFER_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'big-die',
            prompt: 'At the same defect density, why does a die of four times the area cost more than four times as much?',
            options: [
              { id: 'a', label: 'Larger dies need more masks.' },
              { id: 'b', label: 'A quarter as many fit on the wafer, and each one is more likely to hold a defect.' },
              { id: 'c', label: 'Larger dies take longer to print.' },
            ],
            correctId: 'b',
            explanation:
              'The wafer costs the same. Fewer dies fit on it, and a smaller share of them is good, so the cost of the wafer is spread over far fewer good dies.',
          },
          {
            id: 'wafer-test',
            prompt: 'Why are dies tested while they are still on the wafer, when they will be tested again in the package?',
            options: [
              { id: 'a', label: 'So that a defective die is thrown away before a package is spent on it.' },
              { id: 'b', label: 'Because a packaged chip cannot be tested with scan.' },
              { id: 'c', label: 'Because the wafer test is the more thorough of the two.' },
            ],
            correctId: 'a',
            explanation:
              'Packaging costs money for every die that goes into it. Testing on the wafer keeps that money from being spent on dies that are already known to be bad.',
          },
        ]}
      />
    </TopicShell>
  );
}
