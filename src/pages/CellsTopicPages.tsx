import { useMemo, useState } from 'react';
import type { CellLibraryData, LibraryCell } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { CELL_LAYERS, CellLayout } from '../components/gates/CellLayout';
import { DelayVsLoadChart, type DelayCurve } from '../components/gates/GateCharts';
import {
  CELL_PAGE,
  FILES_PAGE,
  GATES_TOPIC,
  interpolateRow,
  nearestSlewIndex,
  useCellLibrary,
  type GatesPageProps,
} from '../components/gates/shared';

/* -------------------------------------------------------------------------- */
/* 04  Inside a standard cell                                                  */
/* -------------------------------------------------------------------------- */

const VIEWER_CELLS: { id: string; label: string }[] = [
  { id: 'inv_1', label: 'Inverter' },
  { id: 'nand2_1', label: 'NAND' },
  { id: 'nor2_1', label: 'NOR' },
  { id: 'nand2_4', label: 'NAND, 4x drive' },
  { id: 'dfxtp_1', label: 'Flip-flop' },
];

function transistorSummary(cell: LibraryCell): string {
  const fingers = Math.max(...cell.devices.map((d) => d.fingers));
  const nmos = cell.devices.filter((d) => d.type === 'nmos').length;
  const pmos = cell.devices.length - nmos;
  const base = `${cell.devices.length} (${nmos} NMOS, ${pmos} PMOS)`;
  return fingers > 1 ? `${base}, each drawn as ${fingers} fingers` : base;
}

function CellViewerLab({ library }: { library: CellLibraryData }) {
  const [cellId, setCellId] = useState('nand2_1');
  const [visible, setVisible] = useState<Set<string>>(() => new Set(CELL_LAYERS.map((l) => l.id)));
  const cell = library.cells[cellId];
  const site = library.library.site;
  const inputs = cell.pins.filter((p) => p.direction === 'input');

  const toggle = (id: string) =>
    setVisible((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <LabFrame
      title="A real cell, layer by layer"
      subtitle={`${cell.name}, drawn from the foundry's own layout file`}
      provenance="Flow Output"
      provenanceDetail="Polygons read directly from the SKY130 standard cell layout file (GDS) that the OpenROAD flow merges into the final chip. Dimensions and pins are from the matching LEF and Liberty entries. Nothing is redrawn or simplified."
      headerRight={
        <div className="ds-segmented flex-wrap" role="radiogroup" aria-label="Cell to show">
          {VIEWER_CELLS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={cellId === c.id}
              className={`ds-segmented-item ${cellId === c.id ? 'is-active' : ''}`}
              onClick={() => setCellId(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 border-b-[1.5px] border-ds-line bg-ds-draft p-4 xl:border-b-0 xl:border-r-[1.5px]">
          <div className="flex min-h-[420px] items-center overflow-x-auto">
            <CellLayout cell={cell} visible={visible} siteWidthUm={site.widthUm} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Meter onSheet label="Footprint" value={`${cell.lef.widthUm.toFixed(2)} x ${cell.lef.heightUm.toFixed(2)} um`} />
            <Meter onSheet label="Area" value={`${cell.areaUm2?.toFixed(2)} um2`} />
            <Meter onSheet label="Transistors" value={transistorSummary(cell)} />
            <Meter
              onSheet
              label="Input pins"
              value={inputs.map((p) => `${p.name} ${((p.capacitancePf ?? 0) * 1000).toFixed(1)} fF`).join(', ')}
            />
          </div>
        </div>

        <div className="p-5">
          <p className="text-[14px] font-semibold text-ds-ink">Drawn layers, bottom to top</p>
          <ul className="mt-3 space-y-2">
            {CELL_LAYERS.map((layer) => {
              const on = visible.has(layer.id);
              return (
                <li key={layer.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(layer.id)}
                    className={`flex w-full items-start gap-3 rounded-[10px] border-[1.5px] px-3 py-2.5 text-left transition-colors ${
                      on ? 'border-ds-ink-line bg-ds-sheet' : 'border-ds-line bg-ds-draft'
                    }`}
                  >
                    <span
                      aria-hidden
                      className="mt-0.5 h-4 w-4 shrink-0 rounded-[4px] border-[1.5px] border-ds-ink-line"
                      style={{ background: on ? layer.fill : 'transparent' }}
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className={`text-[14px] font-bold ${on ? 'text-ds-ink' : 'text-ds-muted'}`}>{layer.label}</span>
                        <span className="font-ds-mono text-xs font-semibold text-ds-muted">{layer.pdkName}</span>
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-ds-muted">{layer.role}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </LabFrame>
  );
}

const DRIVE_CELLS = ['nand2_1', 'nand2_2', 'nand2_4', 'nand2_8'];
const LOAD_MIN_FF = 1;
const LOAD_MAX_FF = 160;

function driveLabel(id: string): string {
  return `${id.split('_')[1]}x`;
}

function useDriveCurves(library: CellLibraryData, slewNs: number) {
  return useMemo(() => {
    const curves: (DelayCurve & { slewIndex: number })[] = DRIVE_CELLS.map((id) => {
      const cell = library.cells[id];
      const arc = cell.arcs[0];
      const si = nearestSlewIndex(arc, slewNs);
      const out = cell.pins.find((p) => p.direction === 'output');
      return {
        id,
        label: driveLabel(id),
        loadFf: arc.loadPf.map((v) => v * 1000),
        delayPs: (arc.cellRiseNs?.[si] ?? []).map((v) => v * 1000),
        maxLoadFf: (out?.maxCapacitancePf ?? 0) * 1000,
        slewIndex: si,
      };
    });
    return curves;
  }, [library, slewNs]);
}

function delayAt(curve: DelayCurve, loadFf: number): number {
  return interpolateRow(curve.loadFf, curve.delayPs, loadFf);
}

function DriveStrengthLab({ library }: { library: CellLibraryData }) {
  const slewNs = 0.0531329;
  const curves = useDriveCurves(library, slewNs);
  const [cellId, setCellId] = useState('nand2_1');
  const [loadFf, setLoadFf] = useState(40);
  const cell = library.cells[cellId];
  const curve = curves.find((c) => c.id === cellId) ?? curves[0];
  const delay = delayAt(curve, loadFf);
  const inputCap = (cell.pins.find((p) => p.name === 'A')?.capacitancePf ?? 0) * 1000;
  const baseCap = (library.cells.nand2_1.pins.find((p) => p.name === 'A')?.capacitancePf ?? 0) * 1000;
  const sliderToLoad = (v: number) => LOAD_MIN_FF * (LOAD_MAX_FF / LOAD_MIN_FF) ** (v / 1000);
  const loadToSlider = (ff: number) => Math.round((Math.log(ff / LOAD_MIN_FF) / Math.log(LOAD_MAX_FF / LOAD_MIN_FF)) * 1000);
  const fastest = curves.reduce((best, c) => (delayAt(c, loadFf) < delayAt(best, loadFf) ? c : best), curves[0]);

  return (
    <LabFrame
      title="Same logic, four sizes"
      subtitle="Delay of the SKY130 NAND at each drive strength, against the load it has to drive"
      provenance="Flow Output"
      provenanceDetail={`Delay values are the cell_rise tables of the SKY130 Liberty file (${library.library.name}), for input A at a ${(slewNs * 1000).toFixed(
        0,
      )} ps input slew, interpolated between table points the way a timing tool does. Area and pin capacitance are from the same file.`}
      headerRight={
        <div className="ds-segmented" role="radiogroup" aria-label="Drive strength">
          {DRIVE_CELLS.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={cellId === id}
              className={`ds-segmented-item ${cellId === id ? 'is-active' : ''}`}
              onClick={() => setCellId(id)}
            >
              {id}
            </button>
          ))}
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div className="border-b-[1.5px] border-ds-line p-4 lg:border-b-0 lg:border-r-[1.5px]">
          <DelayVsLoadChart curves={curves} selectedId={cellId} loadFf={loadFf} delayPs={delay} />
        </div>
        <div className="space-y-3 bg-ds-draft p-5">
          <div className="rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet p-3.5">
            <label htmlFor="drive-load" className="flex items-baseline justify-between gap-3">
              <span className="text-[14px] font-semibold text-ds-ink">Load on the output</span>
              <span className="font-ds-mono text-[14px] font-bold tabular-nums">{loadFf.toFixed(loadFf < 10 ? 1 : 0)} fF</span>
            </label>
            <input
              id="drive-load"
              type="range"
              min={0}
              max={1000}
              step={1}
              value={loadToSlider(loadFf)}
              onChange={(e) => setLoadFf(sliderToLoad(Number(e.target.value)))}
              aria-valuetext={`${loadFf.toFixed(1)} femtofarads`}
              className="ds-slider ds-slider-amber mt-2.5 w-full"
            />
            <p className="mt-2 text-[13px] leading-snug text-ds-muted">
              For scale: one NAND input is {baseCap.toFixed(1)} fF, so {loadFf.toFixed(0)} fF is roughly{' '}
              {Math.max(1, Math.round(loadFf / baseCap))} gate inputs, or fewer inputs plus a length of wire.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Meter onSheet label="Delay" value={`${delay.toFixed(0)} ps`} detail={fastest.id === cellId ? 'Fastest size at this load' : `${fastest.label} would take ${delayAt(fastest, loadFf).toFixed(0)} ps`} />
            <Meter onSheet label="Area" value={`${cell.areaUm2?.toFixed(2)} um2`} detail={`${cell.siteCount} sites wide`} />
            <Meter onSheet label="Input capacitance" value={`${inputCap.toFixed(1)} fF`} detail="The load this cell puts on the gate before it" />
            <Meter onSheet label="Largest allowed load" value={`${curve.maxLoadFf.toFixed(0)} fF`} detail="The end of the library's table" />
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

const CELL_NOTES: Record<string, string> = {
  edfxtp_1: 'Flip-flop with an enable input: it keeps its value unless told to load a new one',
  buf_4: 'Buffer at 4x drive: repeats a signal with more strength',
  buf_1: 'Buffer at 1x drive',
  mux2i_1: 'Two-way selector with an inverted output',
  mux4_2: 'Four-way selector at 2x drive',
  a21oi_1: 'AND of two inputs feeding a NOR with a third, in one cell',
  o21ai_0: 'OR of two inputs feeding a NAND with a third, in one cell',
  nand2_1: 'Two-input NAND',
  nor2_1: 'Two-input NOR',
};

function UsageList({ library }: { library: CellLibraryData }) {
  const usage = library.usage.find((u) => u.specimenId === 'riscv32i');
  if (!usage) return null;
  const top = usage.top.slice(0, 8);
  const max = top[0].count;
  return (
    <div className="ds-sheet mt-6 max-w-3xl overflow-hidden">
      <table className="w-full border-collapse text-left">
        <caption className="border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3 text-left text-[14px] font-semibold text-ds-ink">
          Most used cells in the RISC-V core: {usage.logicInstanceCount.toLocaleString('en-US')} cells of {usage.distinctCells} kinds
        </caption>
        <tbody className="divide-y-[1.5px] divide-ds-line">
          {top.map((t) => (
            <tr key={t.cell} className="align-middle">
              <th scope="row" className="w-[120px] px-5 py-2.5 font-ds-mono text-[13px] font-bold text-ds-ink">
                {t.cell}
              </th>
              <td className="w-[150px] py-2.5 pr-4">
                <div className="flex items-center gap-2.5">
                  <span className="block h-2.5 rounded-full bg-ds-mint-deep" style={{ width: `${Math.max(4, (t.count / max) * 84)}px` }} aria-hidden />
                  <span className="font-ds-mono text-[13px] font-bold tabular-nums text-ds-ink">{t.count.toLocaleString('en-US')}</span>
                </div>
              </td>
              <td className="px-3 py-2.5 text-[14px] leading-snug text-ds-ink-body">{CELL_NOTES[t.cell] ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CellFindings({ library }: { library: CellLibraryData }) {
  const site = library.library.site;
  const curves = useDriveCurves(library, 0.0531329);
  const at = (id: string, ff: number) => delayAt(curves.find((c) => c.id === id) ?? curves[0], ff);
  const capOf = (id: string) => (library.cells[id].pins.find((p) => p.name === 'A')?.capacitancePf ?? 0) * 1000;
  const nand = library.cells.nand2_1;
  const flop = library.cells.dfxtp_1;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>How to read the drawing</SectionHeading>
        <p className={PROSE}>
          Everything from the Transistors topic is here, seen from above. Wherever a stripe of polysilicon
          crosses a patch of diffusion there is a transistor: the poly is its gate, and the diffusion on
          either side is its source and drain. The NAND has two poly stripes crossing two diffusion patches,
          which makes four transistors. The upper patch sits inside the n-well, so those two are PMOS. The
          lower two are NMOS. Switch layers off one at a time to see how local interconnect wires them into
          the series and parallel networks of the first page.
        </p>
        <p className={PROSE}>
          The letters mark the pins: patches of local interconnect where the router is allowed to land a
          wire. Nothing else inside the cell is the router's business.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>Same height, different width</SectionHeading>
        <p className={PROSE}>
          Step through the cells and watch what stays fixed. Every cell in this library is exactly{' '}
          {site.heightUm.toFixed(2)} um tall, with a power rail along the top edge and a ground rail along the
          bottom. Widths vary, but only in whole steps of {site.widthUm.toFixed(2)} um, called sites: the
          NAND is {nand.siteCount} sites wide and the flip-flop {flop.siteCount}.
        </p>
        <p className={PROSE}>
          That discipline is what makes automatic layout possible. Cells are set side by side in rows, their
          rails join into continuous power and ground lines simply by touching, and the placement tool has
          only two things to decide for each cell: which row, and which site. A cell built this way is called
          a standard cell.
        </p>
      </section>

      <DriveStrengthLab library={library} />

      <section className="mt-12">
        <SectionHeading>Drive strength is a trade</SectionHeading>
        <p className={PROSE}>
          The library offers the same NAND in four sizes, written {DRIVE_CELLS.join(', ')}. The larger ones
          simply have wider transistors, drawn as several fingers side by side, as the 4x layout above shows.
          A wider transistor delivers more current, so it charges a heavy load sooner: at 100 fF the 1x cell
          takes {at('nand2_1', 100).toFixed(0)} ps and the 4x cell {at('nand2_4', 100).toFixed(0)} ps.
        </p>
        <p className={PROSE}>
          Drag the load down to 2 fF and the advantage is gone: {at('nand2_1', 2).toFixed(0)} ps against{' '}
          {at('nand2_4', 2).toFixed(0)} ps. Meanwhile the bigger cell costs three times the area, and its own
          inputs present {capOf('nand2_4').toFixed(1)} fF instead of {capOf('nand2_1').toFixed(1)} fF to
          whatever drives it, which slows the previous gate down. Choosing the size of every gate so that
          the design meets its timing with the least area and power is called sizing. Synthesis and
          place-and-route tools redo it constantly, and it is why netlists are full of the same function at
          different strengths.
        </p>
      </section>

      <section className="mt-12">
        <SectionHeading>What a real design is made of</SectionHeading>
        <p className={PROSE}>
          The library holds {library.library.cellCount} cells. A design uses whichever of them the tools
          found useful. In the small RISC-V core used throughout this course, a handful of cell types
          account for most of the design, and the names are worth learning to read: a function, then an
          underscore and the drive strength.
        </p>
        <UsageList library={library} />
      </section>
    </>
  );
}

export function GateCellPage({ completedChapters, onChapterCompleted }: GatesPageProps) {
  const { data: library, error } = useCellLibrary();
  return (
    <TopicShell
      topic={GATES_TOPIC}
      page={CELL_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Chip designers do not draw transistors. The foundry, or a library vendor, draws each gate once, as
          carefully as it can be drawn, measures it, and publishes the result as a library. Designers and
          their tools then build everything out of those ready-made pieces. This page opens a few of them.
        </p>
      }
    >
      {library ? (
        <>
          <CellViewerLab library={library} />
          <CellFindings library={library} />
        </>
      ) : (
        <LoadingNote error={error} what="SKY130 cell library data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(GATES_TOPIC.id, CELL_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'same-height',
            prompt: 'Why are all the cells in a standard cell library drawn with the same height?',
            options: [
              { id: 'a', label: 'So that they tile into rows whose power and ground rails join up by themselves.' },
              { id: 'b', label: 'Because every transistor in the process has the same width.' },
              { id: 'c', label: 'So that every cell has the same delay.' },
            ],
            correctId: 'a',
            explanation:
              'A fixed height with rails at fixed positions lets any cell sit next to any other. Placement becomes a matter of choosing a row and a site, and the rails connect by abutment.',
          },
          {
            id: 'upsizing',
            prompt: 'A gate drives a long wire and many inputs, and its output edge is too slow. What is the most direct fix a tool can apply?',
            options: [
              { id: 'a', label: 'Swap it for the same function at a higher drive strength, accepting more area and a heavier load on the gate before it.' },
              { id: 'b', label: 'Swap it for a different logic function that happens to be faster.' },
              { id: 'c', label: 'Raise the supply voltage of that one cell.' },
            ],
            correctId: 'a',
            explanation:
              'Upsizing keeps the logic identical and changes only the strength. It is the most common timing fix, and its side effects, extra area and extra input capacitance, are why tools do not simply use the largest size everywhere.',
          },
        ]}
      />
    </TopicShell>
  );
}

/* -------------------------------------------------------------------------- */
/* 05  The files                                                               */
/* -------------------------------------------------------------------------- */

function megabytes(bytes: number): string {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

function buildAnatomyFiles(library: CellLibraryData): AnatomyFile[] {
  const lib = library.library;
  const ex = library.excerpts;
  const nand = library.cells.nand2_1;
  const pinA = nand.pins.find((p) => p.name === 'A');
  const arc = nand.arcs[0];
  const si = nearestSlewIndex(arc, 0.0531329);
  const tableValue = arc.cellFallNs?.[si]?.[3] ?? 0;
  const leak = (when: string) => nand.leakageStates.find((s) => s.when === when)?.nW ?? 0;

  const files: AnatomyFile[] = [
    {
      id: 'liberty',
      label: 'Liberty (.lib)',
      fileName: lib.files.liberty.name,
      meta: `${megabytes(lib.files.liberty.bytes)}, ${lib.files.liberty.lines?.toLocaleString('en-US')} lines of text, ${lib.cellCount} cells. What a cell does and how fast.`,
      segments: ex.liberty,
      notes: {
        'lib-name': {
          title: 'One file, one operating condition',
          body: (
            <>
              <p>
                The library name carries its conditions: <code>tt</code> for typical transistors, <code>025C</code> for
                25 C, <code>1v80</code> for 1.80 V. Every number in the file was measured at exactly that
                combination, called a corner.
              </p>
              <p>A different voltage or temperature is a different file with the same cells and different numbers.</p>
            </>
          ),
          readBy: 'Synthesis, place and route, timing and power analysis.',
        },
        'lib-units': {
          title: 'Units for every number below',
          body: (
            <>
              <p>
                Liberty values carry no units where they appear. They are declared once, here: time in
                nanoseconds, capacitance in picofarads, leakage power in nanowatts. A script that ignores
                this block will be wrong by factors of a thousand on a library that chose differently.
              </p>
              <p>
                <code>table_lookup</code> says delays are stored as lookup tables rather than formulas. You
                will hear this scheme called NLDM, the non-linear delay model.
              </p>
            </>
          ),
        },
        'lib-corner': {
          title: 'The corner, spelled out',
          body: (
            <p>
              Supply voltage, temperature, and a process scaling factor. Timing signoff loads several
              libraries, one per corner, and analyzes the design against each, because a chip must work when
              it is cold and fast as well as when it is hot and slow.
            </p>
          ),
        },
        'lib-template': {
          title: 'The shape of a delay table',
          body: (
            <p>
              A template declares what a table is indexed by. This one is 7 by 7: the first axis is how fast
              the input edge is, the second is how much capacitance hangs on the output. The values 1 to 7
              are placeholders. Each cell supplies its own axis values.
            </p>
          ),
        },
        'lib-thresholds': {
          title: 'Where delay and slew are measured',
          body: (
            <>
              <p>
                Delay runs from the input crossing {lib.thresholds.delayPct.toFixed(0)} percent of the supply
                to the output crossing {lib.thresholds.delayPct.toFixed(0)} percent. The steepness of an
                edge, called slew or transition time, is measured between {lib.thresholds.slewLowerPct.toFixed(0)} and{' '}
                {lib.thresholds.slewUpperPct.toFixed(0)} percent.
              </p>
              <p>
                These are choices of this library. Others measure slew between 10 and 90 percent, so slew
                numbers from two libraries cannot be compared without reading this block first.
              </p>
            </>
          ),
        },
        'cell-leakage': {
          title: 'The cell, and its leakage in each state',
          body: (
            <>
              <p>
                One <code>cell</code> group per cell. It opens with standby power for each combination of
                inputs, in nanowatts: {(leak('!A&!B') * 1000).toFixed(2)} pW with both inputs low, up to{' '}
                {(leak('A&B') * 1000).toFixed(1)} pW with both high. These are the per-state figures from
                the first page of this topic.
              </p>
              <p>
                The <code>when</code> strings are Boolean conditions on the pins, with <code>!</code> for not
                and <code>&amp;</code> for and.
              </p>
            </>
          ),
          readBy: 'Power analysis.',
        },
        'cell-area': {
          title: 'Area and footprint',
          body: (
            <>
              <p>
                <code>area</code> is in square micrometers: {nand.lef.widthUm.toFixed(2)} by {nand.lef.heightUm.toFixed(2)} um.
                Synthesis adds these up to report the size of a design.
              </p>
              <p>
                <code>cell_footprint</code> is shared by every size of this NAND. It tells optimization tools
                which cells can be swapped for one another without changing the logic.{' '}
                <code>cell_leakage_power</code> is the average of the four states above.
              </p>
            </>
          ),
          readBy: 'Synthesis and optimization.',
        },
        'cell-power-pins': {
          title: 'Power and ground pins',
          body: (
            <p>
              Supply connections are declared separately from signal pins, and each signal pin names the
              supply it belongs to. On a chip with a single supply this looks like ceremony. On chips with
              several voltages, or blocks whose power can be switched off, it is how tools know which cell
              sits on which supply.
            </p>
          ),
        },
        'pin-input': {
          title: 'An input pin is mostly a capacitance',
          body: (
            <>
              <p>
                <code>capacitance</code> is the load this pin puts on whatever drives it:{' '}
                {((pinA?.capacitancePf ?? 0) * 1000).toFixed(1)} fF. The load on any net is the sum of the
                pin capacitances it connects to, plus its wire.
              </p>
              <p>
                <code>max_transition</code> is the slowest input edge the cell was measured with. A design
                with edges slower than that is outside what the library can vouch for, and tools report it
                as a violation.
              </p>
            </>
          ),
          readBy: 'Timing analysis, and every optimization step that estimates load.',
        },
        'pin-output': {
          title: 'The output pin holds the logic function',
          body: (
            <p>
              <code>function</code> is the cell's logic as a Boolean expression of its inputs: not A, or not
              B, which is another way of writing NAND. This single line is how a synthesis tool knows what
              the cell computes, and how an equivalence checker knows too.
            </p>
          ),
          readBy: 'Synthesis and equivalence checking.',
        },
        'arc-table': {
          title: 'A timing arc and its delay table',
          body: (
            <>
              <p>
                Each <code>timing</code> group is one arc: the effect of one input on this output.{' '}
                <code>cell_fall</code> is the delay when the output falls. Rows follow <code>index_1</code>,
                the input slew in nanoseconds. Columns follow <code>index_2</code>, the load in picofarads.
              </p>
              <p>
                Third row, fourth column: {tableValue.toFixed(7)} ns, or {(tableValue * 1000).toFixed(1)} ps,
                for a {(arc.slewNs[si] * 1000).toFixed(0)} ps input edge and {(arc.loadPf[3] * 1000).toFixed(1)} fF of
                load. That is the library value the first page compared its simulation against. Between grid
                points, tools interpolate.
              </p>
              <p>
                Three more tables of the same shape follow and are not shown: the delay for a rising output,
                and the output slew in each direction, which becomes the input slew of the next gate.
              </p>
            </>
          ),
          readBy: 'Timing analysis. This table is where every cell delay in a timing report comes from.',
        },
        'arc-meta': {
          title: 'Which input, and which way',
          body: (
            <>
              <p>
                <code>related_pin</code> names the input this arc starts from. A second arc, for input B,
                follows further down.
              </p>
              <p>
                <code>negative_unate</code> means the output moves opposite to the input: a rising A can only
                make Y fall. The flip-flop's entry has other arc types: a <code>rising_edge</code> arc from
                the clock to Q, and <code>setup_rising</code> and <code>hold_rising</code> constraints on D,
                the two limits from the setup and hold page.
              </p>
            </>
          ),
        },
      },
    },
    {
      id: 'lef',
      label: 'LEF',
      fileName: lib.files.lef.name,
      meta: `${megabytes(lib.files.lef.bytes)} of text. Where a cell's edges and pins are, and nothing more.`,
      segments: ex.lef,
      notes: {
        'lef-macro': {
          title: 'The cell as a box',
          body: (
            <>
              <p>
                LEF calls a cell a <code>MACRO</code>. <code>CLASS CORE</code> marks an ordinary logic cell
                that belongs in a row. <code>SIZE</code> is its width and height in micrometers:{' '}
                {nand.siteCount} sites of {lib.site.widthUm.toFixed(2)} um, by the row height.
              </p>
              <p>
                <code>SYMMETRY</code> lists the ways the placer may flip it. <code>SITE</code> names the kind
                of row slot it fits. The cell name is the same one used in the Liberty file: the name is the
                key that joins every view of a cell.
              </p>
            </>
          ),
          readBy: 'Floorplanning and placement.',
        },
        'lef-pin-in': {
          title: 'A pin is a shape the router can reach',
          body: (
            <>
              <p>
                <code>PORT</code> lists the metal that makes up the pin: here one rectangle on local
                interconnect, given as two corners in micrometers from the cell's lower-left corner. The
                router must land a wire on it.
              </p>
              <p>
                <code>ANTENNAGATEAREA</code> is the area of transistor gate connected behind the pin. The
                antenna check in physical verification uses it.
              </p>
            </>
          ),
          readBy: 'Routing, and antenna checking.',
        },
        'lef-pin-out': {
          title: 'The output pin',
          body: (
            <p>
              Same structure, three rectangles that together form the output strap you saw in the layout
              viewer. Direction and use are stated per pin, and they have to agree with what the Liberty
              file says about the same pin.
            </p>
          ),
        },
        'lef-pin-rails': {
          title: 'Rails that connect by abutment',
          body: (
            <>
              <p>
                The ground and power pins are metal 1 strips across the full width of the cell, at the bottom
                and top. Each extends 0.24 um beyond the cell's edge, so that it merges with the rail of the
                row above or below, which is placed upside down to share it.
              </p>
              <p>
                <code>SHAPE ABUTMENT</code> says the pin is connected just by placing cells side by side. No
                router is involved.
              </p>
            </>
          ),
          readBy: 'Placement and power planning.',
        },
        'lef-obs': {
          title: 'Obstructions',
          body: (
            <p>
              Metal inside the cell that is not a pin. The router must keep its own wires on those layers
              clear of these rectangles. Everything else about the inside of the cell, the transistors, the
              wells, the contacts, is deliberately left out. That is why a LEF view is called an abstract.
            </p>
          ),
          readBy: 'Routing.',
        },
      },
    },
    {
      id: 'tlef',
      label: 'Technology LEF',
      fileName: lib.files.techLef?.name || 'sky130_fd_sc_hd.tlef',
      meta: 'A short companion file. The grid that cells and wires snap to.',
      segments: ex.techLef,
      notes: {
        'lef-site': {
          title: 'The placement site',
          body: (
            <p>
              The unit slot of a cell row: {lib.site.widthUm.toFixed(2)} um wide and {lib.site.heightUm.toFixed(2)} um
              tall. Every cell is a whole number of sites wide and exactly one site tall. A floorplan is, at
              bottom, a grid of these.
            </p>
          ),
          readBy: 'Floorplanning and placement.',
        },
        'lef-layer': {
          title: 'A routing layer',
          body: (
            <>
              <p>
                One entry per metal layer. Metal 1 wires run horizontally, on tracks 0.34 um apart, and the
                default wire is 0.14 um wide. A 2.72 um row is exactly eight metal 1 tracks tall.
              </p>
              <p>
                The entry continues with spacing rules, resistance, and capacitance. This is the router's
                map of the metal stack, and the reason it needs no knowledge of the full manufacturing
                rules.
              </p>
            </>
          ),
          readBy: 'Routing.',
        },
      },
    },
    {
      id: 'cdl',
      label: 'CDL netlist',
      fileName: lib.files.cdl.name,
      meta: `${megabytes(lib.files.cdl.bytes)} of text. The transistors inside each cell.`,
      segments: ex.cdl,
      notes: {
        'cdl-ports': {
          title: 'The cell as a subcircuit',
          body: (
            <p>
              CDL is a dialect of SPICE, the language of circuit simulators. <code>.SUBCKT</code> opens the
              cell and lists its ports in order, power and well connections included. The comment line
              records which are inputs and outputs.
            </p>
          ),
          readBy: 'Layout-versus-schematic checking, and circuit simulation.',
        },
        'cdl-pmos': {
          title: 'Two PMOS in parallel',
          body: (
            <>
              <p>
                One line per transistor: its name, then the nets on its drain, gate, source, and body, then
                the device type and its width and length in micrometers.
              </p>
              <p>
                Both PMOS transistors sit between VPWR and Y, one gated by A and one by B. That is the
                parallel pull-up network from the first page, written as text.
              </p>
            </>
          ),
        },
        'cdl-nmos': {
          title: 'Two NMOS in series',
          body: (
            <p>
              The first NMOS connects Y to an internal net called sndA, and the second connects sndA to
              ground. Sharing that net is what puts them in series. A layout-versus-schematic check extracts
              the transistors actually drawn in the layout and compares them with this list, net by net.
            </p>
          ),
          readBy: 'Layout-versus-schematic checking.',
        },
      },
    },
  ];

  if (ex.netlistInstance) {
    files.push({
      id: 'instance',
      label: 'In a design',
      fileName: ex.netlistInstance.file,
      meta: 'The routed netlist of the gcd design in this course. How a design refers to a cell.',
      segments: [{ id: 'instance', startLine: ex.netlistInstance.startLine, text: ex.netlistInstance.text }],
      notes: {
        instance: {
          title: 'A design only names the cell',
          body: (
            <>
              <p>
                This is one gate in a finished design: the cell's name, a name for this copy of it, and the
                net attached to each pin. No transistors, no shapes, no delays.
              </p>
              <p>
                Each tool looks the cell name up in the view it needs: Liberty for timing, LEF for placement
                and routing, GDS for the final layout, CDL for the transistor check. If one view is missing
                or stale for that name, that tool fails or, worse, quietly uses the wrong data.
              </p>
            </>
          ),
          readBy: 'Every tool in the flow.',
        },
      },
    });
  }
  return files;
}

export function GateLibraryFilesPage({ completedChapters, onChapterCompleted }: GatesPageProps) {
  const { data: library, error } = useCellLibrary();
  const files = useMemo(() => (library ? buildAnatomyFiles(library) : null), [library]);
  return (
    <TopicShell
      topic={GATES_TOPIC}
      page={FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          No tool ever sees a cell the way the last four pages showed it. Each tool reads one narrow
          description, containing only what it needs: timing reads delays, routing reads pin shapes, and so
          on. A library is that set of descriptions, all keyed by the cell's name. Here is one NAND gate as
          each of them tells it.
        </p>
      }
    >
      {library && files ? (
        <>
          <LabFrame
            title="One cell, as each file describes it"
            subtitle={`${library.excerpts.cell}, as it appears in each file of the library`}
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts of the open SKY130 library files used by the OpenROAD flow in this course, cut by line range. Line numbers are those of the real files. Lines not shown are counted, never paraphrased."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <section className="mt-12">
            <SectionHeading>The view with no text</SectionHeading>
            <p className={PROSE}>
              The remaining file, GDS, is binary: the full set of polygons on every layer, which is what the
              layout viewer on the previous page drew. It is {megabytes(library.library.files.gds.bytes)} for
              the whole library. Place and route does not open it. The full cells are swapped in for their
              abstracts only at the very end, when the finished design is written out for manufacturing.
            </p>
          </section>

          <DependsOnThis
            intro="The library is the first input to nearly every step that follows. That makes it the most widely shared dependency in a chip project, and the one whose changes travel furthest."
            items={[
              {
                consumer: 'Logic synthesis',
                reads: 'Liberty: each cell\'s function, area, and delay tables, to choose which cells implement the design.',
                rerun: 'A new or changed library means synthesizing again. The tool may now make different choices, and everything downstream starts over.',
              },
              {
                consumer: 'Floorplanning, placement, and routing',
                reads: 'LEF for cell sizes, pin shapes, and obstructions. Technology LEF for sites and routing tracks. Liberty for the timing estimates that guide every decision.',
                rerun: 'A cell whose width or pin shapes changed invalidates any placement and routing built on the old abstract.',
              },
              {
                consumer: 'Timing signoff',
                reads: 'One Liberty file per corner: delay and slew tables, setup and hold limits, pin capacitances.',
                rerun: 'An updated library for a corner means timing that corner again. Results from different library versions cannot be compared.',
              },
              {
                consumer: 'Power analysis',
                reads: 'Liberty leakage per state, and the energy tables left out of the excerpt above (internal_power).',
                rerun: 'Same as timing: per corner, and again whenever the library changes.',
              },
              {
                consumer: 'Physical verification',
                reads: 'GDS, merged into the final layout for design rule checking. CDL, as the reference for layout-versus-schematic.',
                rerun: 'If a cell\'s GDS and LEF disagree, the router connects to shapes that are not where the layout has them, and the error surfaces only here, at the very end.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Each of these names something you operated in this topic."
            terms={[
              { term: 'Standard cell', said: '"cell", "stdcell"', meaning: 'A pre-drawn, pre-measured gate of fixed height. The unit that digital designs are assembled from.' },
              { term: 'Library', said: '"the lib", "dot lib"', meaning: 'Strictly the Liberty file. Loosely, the whole set of views of a cell family: Liberty, LEF, GDS, and netlists.' },
              { term: 'Drive strength', said: '"X1, X2, X4", "upsize", "downsize"', meaning: 'The size of a cell\'s output transistors. Upsizing swaps a cell for a stronger one with the same function.' },
              { term: 'Flop', said: '"register", "sequential", "FF"', meaning: 'A flip-flop. Cells without memory are "combinational" or simply "logic".' },
              { term: 'Timing arc', said: '"arc"', meaning: 'One input-to-output relationship inside a cell, with its own delay tables. A NAND has two; a flip-flop has clock-to-Q.' },
              { term: 'Slew', said: '"transition", "tran"', meaning: 'How long an edge takes to swing. One of the two inputs to every delay lookup, and an output of it too.' },
              { term: 'Load', said: '"cap", "fanout"', meaning: 'The capacitance a cell must drive: the pins it feeds plus the wire. Fanout is the number of pins, a rough stand-in for load.' },
              { term: 'Setup and hold', meaning: 'The two limits around a clock edge inside which a flip-flop\'s data must not change. The basis of every timing check.' },
              { term: 'Clock-to-Q', said: '"clock to Q", "clk-to-q"', meaning: 'The delay from the clock edge to the new value appearing on a flip-flop\'s output.' },
              { term: 'Corner', said: '"PVT corner", "tt", "ss", "ff"', meaning: 'One combination of process, voltage, and temperature. Each has its own Liberty file; ss and ff are slow and fast transistors.' },
              { term: 'Characterization', said: '"char"', meaning: 'Producing a Liberty file by simulating each cell thousands of times at the transistor level, as the labs here did a few times.' },
              { term: 'Abstract', said: '"the LEF"', meaning: 'The outline-and-pins view of a cell that place and route works with, in place of its full layout.' },
              { term: 'Site and row', meaning: 'The slot grid cells are placed on. A row is a line of sites; a cell occupies a whole number of them.' },
              { term: 'Sizing', said: '"resizing"', meaning: 'Choosing the drive strength of each gate. Done automatically, and redone after almost every change.' },
            ]}
          />

          <RunItYourself
            summary="Open the same files in the public OpenROAD flow image."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, which ships the open SKY130 library this course uses. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the SKY130 platform folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow/platforms/sky130hd',
              },
              {
                label: 'Find the NAND in the Liberty file and print the start of its entry.',
                code: `grep -n 'cell ("sky130_fd_sc_hd__nand2_1")' lib/sky130_fd_sc_hd__tt_025C_1v80.lib\nsed -n '89820,89870p' lib/sky130_fd_sc_hd__tt_025C_1v80.lib`,
              },
              {
                label: 'Print its whole LEF entry, and its transistors.',
                code: `sed -n '/^MACRO sky130_fd_sc_hd__nand2_1$/,/^END sky130_fd_sc_hd__nand2_1$/p' lef/sky130_fd_sc_hd_merged.lef\ngrep -A 9 '^.SUBCKT sky130_fd_sc_hd__nand2_1 ' cdl/sky130hd.cdl`,
              },
              {
                label: 'Ask the timing engine what it understood of the cell.',
                code: `/OpenROAD-flow-scripts/tools/install/OpenROAD/bin/openroad -no_init\nread_liberty lib/sky130_fd_sc_hd__tt_025C_1v80.lib\nreport_lib_cell sky130_fd_sc_hd__nand2_1\nexit`,
              },
            ]}
            outro="The last command prints the pins, the logic function, and the two timing arcs with their directions: the same facts as the excerpt, after parsing."
          />
        </>
      ) : (
        <LoadingNote error={error} what="SKY130 cell library data" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(GATES_TOPIC.id, FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'delay-lookup',
            prompt: 'You want to check by hand the delay a timing report gives for one NAND gate. Which file do you open, and which two values do you need?',
            options: [
              { id: 'a', label: 'The LEF file, with the width and height of the cell.' },
              { id: 'b', label: 'The Liberty file for that corner, with the slew of the input edge and the load on the output.' },
              { id: 'c', label: 'The CDL netlist, with the widths of the NMOS and PMOS transistors.' },
            ],
            correctId: 'b',
            explanation:
              'Cell delays come from the Liberty tables of the corner being analyzed. Each table is indexed by input slew and output load, and the tool interpolates between grid points.',
          },
          {
            id: 'pin-location',
            prompt: 'The router needs to know where it may connect a wire to input A of a NAND cell. Where is that recorded?',
            options: [
              { id: 'a', label: 'In the Liberty file, under pin A.' },
              { id: 'b', label: 'In the LEF file, as the rectangles in the PORT of pin A.' },
              { id: 'c', label: 'In the netlist, in the instance line.' },
            ],
            correctId: 'b',
            explanation:
              'Liberty knows the pin electrically: its capacitance and timing. LEF knows it physically: which layer and which rectangle. The netlist only says which net is attached to it.',
          },
        ]}
      />
    </TopicShell>
  );
}
