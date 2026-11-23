import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { TapeoutData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, WordsYoullHear } from '../components/course/TopicElements';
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
  MASKS_PAGE,
  STREAM_LAYERS,
  TAPEOUT_TOPIC,
  WAFER_PAGE,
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
  const what = square ? 'a lone square contact' : 'a long line at minimum width';
  const printed = Math.round(printedWidth(narrowestNm, blurNm, square));
  const meters = [
    { label: 'Blur', value: `${blurNm} nm`, highlight: true },
    { label: 'Narrowest drawn here', value: `${narrowestNm} nm`, detail: square ? 'A square contact' : 'Line width' },
    { label: 'Prints in this model as', value: printed ? `${printed} nm` : 'Nothing', detail: square ? 'Across a lone square' : 'A lone line of that width' },
    { label: 'Gone in this model at', value: `${limit} nm of blur`, detail: square ? 'A lone square' : 'A lone minimum-width line' },
  ];
  if (blurNm === 0) {
    return {
      title: 'A perfect print',
      body: (
        <>
          <p>
            With zero blur, the printed silicon matches the drawing exactly: square corners and exact line ends. No
            real optical lithography machine can do this.
          </p>
          <p>Raise the blur slider to see which shapes distort first.</p>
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
              The dashed outline is the drawing and the filled shape is the print. A corner has less surrounding light
              to hold its edge, and a tiny square contact is all corners, so every contact prints as a smaller circle.
            </p>
            <p>
              That is why processes standardize contacts to one fixed square size tuned for reliable printing.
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
            The dashed outline is the drawing and the filled shape is the print. Wide shapes hold their edges, while
            sharp corners round off and line ends pull back shorter than drawn.
          </p>
          <p>
            A contact placed right at a drawn line end would be partly missed, which is why foundry rules require
            wires to extend past every contact.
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
              ? 'Every contact now prints well below its drawn size, increasing electrical resistance and open-circuit risk.'
              : `The narrowest lines now print thinner than drawn and pull back sharply. ${layer === 'poly' ? 'A thinner gate changes the transistor itself' : 'A thinner wire adds resistance'}, and a short line end can miss its contact.`}{' '}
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
          Past {limit} nm of blur, {what} receives less than half the light even at its center and fails to print at
          all. What remains would not form a working circuit.
        </p>
        <p>
          Minimum widths and spacings in a foundry rule book sit safely back from this printing cliff.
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
      subtitle="One flip-flop and its neighbors, blurred one layer at a time"
      provenance="Educational Model"
      provenanceDetail="The outlines are real SKY130 shapes from gcd. The printed shape blurs the drawing and thresholds at 50% light intensity. Real optical, resist, and etch models are far more detailed and calibrated to foundry wafers."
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

function MaskFindings() {
  return (
    <>
      <section className="mt-12">
        <SectionHeading>One layer at a time</SectionHeading>
        <p className={PROSE}>
          A foundry builds a chip bottom-up, the same way{' '}
          <Link to="/learn/transistors/build" className={INLINE_LINK}>
            a single transistor
          </Link>{' '}
          is stacked. For each layer, the wafer is coated with light-sensitive resist, exposed through a glass plate
          carrying that layer's pattern (a <strong className="text-ds-ink">mask</strong> or reticle), developed, and
          then etched, doped, or filled with metal. A modern chip takes tens of masks, hundreds of steps, and weeks
          in the fab.
        </p>
        <p className={PROSE}>
          A mask set is one of the largest fixed costs of a chip. That is why a{' '}
          <Link to="/learn/late-fixes/change-orders" className={INLINE_LINK}>
            metal-only late fix
          </Link>{' '}
          costs far less than moving transistors: only a few upper-layer masks have to be remade.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>The mask is not the drawing</SectionHeading>
        <p className={PROSE}>
          Most layers are printed with 193 nm deep-ultraviolet light (and leading-edge layers add 13.5 nm extreme
          ultraviolet light or multiple exposures). Because chip features are often smaller than the wavelength of
          light printing them, the foundry does not put your drawn shapes straight onto the glass.
        </p>
        <p className={PROSE}>
          Instead, after tapeout, the foundry runs compute-intensive{' '}
          <strong className="text-ds-ink">optical proximity correction (OPC)</strong> and mask data preparation in its
          own proprietary software: extending line ends, adding serifs to corners, and placing sub-resolution assist
          bars so that the blurred print lands close to what you drew. Design teams hand over the drawn target
          (OASIS or GDSII) and rarely see the distorted mask data.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Where design rules come from</SectionHeading>
        <p className={PROSE}>
          The rules checked in{' '}
          <Link to="/learn/physical-verification/drc" className={INLINE_LINK}>
            Physical Verification
          </Link>{' '}
          and{' '}
          <Link to="/learn/modern-processes/rules" className={INLINE_LINK}>
            Modern Processes
          </Link>{' '}
          are the contract behind that handoff. Minimum width is the narrowest line the foundry guarantees to print;
          minimum spacing is the narrowest gap it guarantees to keep open; enclosure margins protect against slight
          alignment error between masks. Obey the rule book, and the foundry takes responsibility for making the
          shapes print reliably.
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
      lead="A foundry prints a chip one layer at a time with light through glass masks. Because features approach or shrink below the wavelength of light, what lands on silicon is never identical to the drawn rectangle."
    >
      {data ? (
        <>
          <PrintLab data={data} />
          <MaskFindings />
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
              { id: 'b', label: 'Printed line ends pull back and masks are never aligned perfectly, so a contact drawn right at the end could be left partly uncovered.' },
              { id: 'c', label: 'So that the router has room to add a second contact later.' },
            ],
            correctId: 'b',
            explanation:
              'The extension provides margin for two physical limits: printed line ends round and shorten, and consecutive masks have slight alignment tolerances.',
          },
          {
            id: 'mask-shapes',
            prompt: 'Do the shapes written on a foundry mask match the exact polygons in the tapeout stream?',
            options: [
              { id: 'a', label: 'Yes. The mask is just a magnified copy of the drawing.' },
              { id: 'b', label: 'No. After tapeout, the foundry computes pre-distorted mask shapes (OPC) that will print as the drawn target.' },
              { id: 'c', label: 'No. The router distorts them during stream-out.' },
            ],
            correctId: 'b',
            explanation:
              'The tapeout stream specifies the target shapes wanted on silicon. Computing the pre-compensated mask shapes is foundry-side mask data preparation.',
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
          {count(dies.length)} whole dies of {dieMm} by {dieMm} mm fit on a {WAFER_MM} mm wafer. At{' '}
          {density.toFixed(2)} fatal defects per cm2, a {areaCm2} cm2 die has a {Math.round(expected * 100)}% chance
          of escaping defects.
        </p>
        <p>
          Because wafer cost is nearly fixed, doubling die width hits cost twice: roughly a quarter as many dies fit
          on the wafer, and each larger die is far more likely to catch a random defect.
        </p>
      </>
    ),
    meters: [
      { label: 'Good dies', value: count(good), detail: `of ${count(dies.length)} on this wafer`, highlight: true },
      { label: 'Expected yield', value: `${(expected * 100).toFixed(expected < 0.1 ? 1 : 0)}%`, detail: 'Share with no fatal defect' },
      { label: 'Die area', value: `${areaCm2} cm2` },
      { label: 'Expected defects / die', value: (areaCm2 * density).toFixed(2), detail: 'On average' },
    ],
  };
  const summary = `A round wafer ${WAFER_MM} mm across, covered by a grid of ${count(dies.length)} square dies of ${dieMm} mm. ${count(good)} are marked good and ${count(dies.length - good)} defective, scattered at random.`;
  return (
    <LabFrame
      title="Good dies on one wafer"
      subtitle="Choose die size and foundry defect density"
      provenance="Educational Model"
      provenanceDetail="Uses the Poisson yield model (yield = exp(-area * defect_density)) on a 300 mm wafer. Real yield models also account for defect clustering and wafer-edge loss."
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

function WaferFindings() {
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Wafer sort, packaging, and final test</SectionHeading>
        <p className={PROSE}>
          Dies are tested before the wafer is ever cut. A probe card lowers fine needles onto each die's pads and
          runs the{' '}
          <Link to="/learn/test/scan-chains" className={INLINE_LINK}>
            Design for Test
          </Link>{' '}
          patterns, building a pass/fail wafer map. Testing this early saves money: packages and assembly often cost
          as much as the silicon, so defective dies are discarded before packaging.
        </p>
        <p className={PROSE}>
          The wafer is then sawn along the scribe lanes and each good die is mounted in a package (connected by edge
          bond wires or flip-chip solder bumps) that fans microscopic pads out to board pins, protects the silicon,
          and spreads heat. Every packaged chip runs a more thorough final test across speed, voltage, and
          temperature. Because parts from one wafer vary in speed (the same spread behind{' '}
          <Link to="/learn/timing/corners" className={INLINE_LINK}>
            timing corners
          </Link>
          ), products are often sorted into faster and slower speed grades (<strong className="text-ds-ink">binning</strong>).
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Why signoff is so uncompromising</SectionHeading>
        <p className={PROSE}>
          Going from tapeout to the first packaged chips back in the lab takes months. A software bug gets a patch; a
          silicon bug gets a costly <strong className="text-ds-ink">respin</strong> with new masks and months more
          waiting. Every verification stage in the Signoff part of this course exists to catch on computers, in days,
          what would otherwise show up on silicon months later.
        </p>
      </section>

      <DependsOnThis
        intro="The merged layout stream is the final deliverable of chip design and the starting point for fabrication and manufacturing test."
        items={[
          {
            consumer: 'Final physical verification',
            reads: 'The merged OASIS or GDSII stream plus the gate netlist.',
            rerun: 'Must rerun after any layout edit, metal-fill update, or replaced library or IP stream.',
          },
          {
            consumer: 'Top-level chip integration',
            reads: 'Each sub-block layout stream merged into the full chip.',
            rerun: 'Any new block stream requires re-merging and verifying boundary alignment and top-level DRC.',
          },
          {
            consumer: 'Foundry mask making & OPC',
            reads: 'The final chip stream and foundry layer map to compute mask patterns.',
            rerun: 'Cannot simply rerun after release; any change requires a new tapeout (full respin or metal spin).',
          },
          {
            consumer: 'Wafer sort & packaging',
            reads: 'Die size, pad positions, and the manufacturing test patterns from Design for Test.',
            rerun: 'Changes if a respin moves I/O pads, alters die size, or changes tested logic.',
          },
        ]}
      />

      <WordsYoullHear
        intro="The vocabulary of tapeout, mask making, and bringing back first silicon."
        terms={[
          { term: 'Tapeout', said: '"TO", "tape out"', meaning: 'Releasing the final signed-off layout stream to the foundry. The milestone every schedule counts back from.' },
          { term: 'OASIS and GDSII', said: '".oas", ".gds", "stream out"', meaning: 'The hierarchical binary polygon standards sent to the foundry. OASIS is the compact modern default; GDSII is the legacy format.' },
          { term: 'Layer map', said: '"layer/datatype"', meaning: 'Process-specific table translating layer names into the integer pairs stored inside OASIS and GDSII.' },
          { term: 'Stream merge', said: '"GDS merge", "missing cell"', meaning: 'Combining placed-and-routed metal with the full transistor drawings of standard cells, memories, and IP blocks.' },
          { term: 'Dummy metal fill', said: '"fill", "metal density"', meaning: 'Unconnected metal squares added to empty areas so layers polish evenly during manufacturing.' },
          { term: 'Seal ring and scribe lane', said: '"scribe line"', meaning: 'A protective metal wall around each die, and the narrow street between dies where the wafer saw cuts.' },
          { term: 'Mask and reticle', said: '"mask set"', meaning: 'Glass plates carrying each fabricated layer pattern. One of the biggest fixed costs of a chip.' },
          { term: 'OPC', said: '"mask data prep"', meaning: 'Optical proximity correction: foundry-side pre-distortion of mask shapes so blurred light prints the intended silicon.' },
          { term: 'Yield and defect density', said: '"D0"', meaning: 'Yield is the fraction of working dies per wafer; defect density is fatal defects per unit area.' },
          { term: 'Wafer sort and binning', said: '"wafer probe", "speed grade"', meaning: 'Testing dies on the wafer before dicing, and sorting packaged chips by measured speed or power grade.' },
          { term: 'First silicon', said: '"bring-up"', meaning: 'The first packaged chips back from the foundry and the lab work of powering them on and validating them.' },
          { term: 'Respin', said: '"stepping", "metal spin"', meaning: 'A new tapeout to fix a silicon bug. A metal spin replaces only upper metal masks; a full respin changes transistor layers too.' },
        ]}
      />
    </>
  );
}

export function TapeoutWaferPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={WAFER_PAGE}
      completedChapters={completedChapters}
      lead="A finished wafer holds dozens to thousands of copies of a chip, and random defects kill some of them. What remains is testing each die, cutting the wafer, packaging the good parts, and testing them again."
    >
      <WaferLab />
      <WaferFindings />

      <CheckYourself
        chapterId={topicPageCheckId(TAPEOUT_TOPIC.id, WAFER_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'big-die',
            prompt: 'At the same defect density, why does a die of four times the area cost more than four times as much?',
            options: [
              { id: 'a', label: 'Larger dies need more masks.' },
              { id: 'b', label: 'Roughly a quarter as many fit on the wafer, and each larger die is more likely to hold a defect.' },
              { id: 'c', label: 'Larger dies take longer to print.' },
            ],
            correctId: 'b',
            explanation:
              'Wafer cost stays nearly the same, so fewer dies fit and a smaller share of them survive, spreading wafer cost over far fewer working chips.',
          },
          {
            id: 'wafer-test',
            prompt: 'Why are dies tested while still on the wafer when they will be tested again in the package?',
            options: [
              { id: 'a', label: 'So defective dies are discarded before money is spent packaging them.' },
              { id: 'b', label: 'Because a packaged chip cannot run scan patterns.' },
              { id: 'c', label: 'Because wafer test is always more thorough than final packaged test.' },
            ],
            correctId: 'a',
            explanation:
              'Packaging adds significant cost to every die. Wafer sort filters out dead silicon before assembly.',
          },
        ]}
      />
    </TopicShell>
  );
}
