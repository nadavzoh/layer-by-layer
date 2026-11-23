import { useMemo, useState } from 'react';
import type { CellLibraryData, LibraryCell } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote, Meter, PROSE, SectionHeading } from '../components/course/prose';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { CELL_LAYERS, CellLayout } from '../components/gates/CellLayout';
import { DelayVsLoadChart, type DelayCurve } from '../components/gates/GateCharts';
import {
  CELL_PAGE,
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
      provenanceDetail="Polygons read directly from the SKY130 standard cell layout stream. Dimensions and pins come from matching LEF and Liberty views."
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
      subtitle="Delay of a SKY130 NAND at four drive strengths against output load"
      provenance="Flow Output"
      provenanceDetail={`Delay values come from the SKY130 Liberty file (${library.library.name}) at a ${(slewNs * 1000).toFixed(0)} ps input slew, interpolated between table points.`}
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
              {Math.max(1, Math.round(loadFf / baseCap))} gate inputs, or fewer inputs plus wire capacitance.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Meter onSheet label="Delay" value={`${delay.toFixed(0)} ps`} detail={fastest.id === cellId ? 'Fastest size at this load' : `${fastest.label} would take ${delayAt(fastest, loadFf).toFixed(0)} ps`} />
            <Meter onSheet label="Area" value={`${cell.areaUm2?.toFixed(2)} um2`} detail={`${cell.siteCount} sites wide`} />
            <Meter onSheet label="Input capacitance" value={`${inputCap.toFixed(1)} fF`} detail="Load placed on the previous gate" />
            <Meter onSheet label="Max allowed load" value={`${curve.maxLoadFf.toFixed(0)} fF`} detail="End of characterized range" />
          </div>
        </div>
      </div>
    </LabFrame>
  );
}

function CellFindings({ library }: { library: CellLibraryData }) {
  const site = library.library.site;
  return (
    <>
      <section className="mt-12">
        <SectionHeading>Same height, variable width</SectionHeading>
        <p className={PROSE}>
          Every standard cell in a library shares the exact same height ({site.heightUm.toFixed(2)} um here), with a
          power rail along one edge and ground along the opposite edge, while width varies in whole grid steps called{' '}
          <strong className="text-ds-ink">sites</strong>. That discipline is what makes automated chip layout
          possible: millions of cells snap into neat rows, their supply rails fuse automatically by abutment, and
          routers only need to know where each pin sits.
        </p>
      </section>

      <DriveStrengthLab library={library} />

      <section className="mt-12">
        <SectionHeading>Drive strength is a trade</SectionHeading>
        <p className={PROSE}>
          A library offers each logic function in several sizes (such as 1x, 2x, 4x, and 8x drive), built by drawing
          wider multi-finger transistors. Stronger cells charge heavy wires and large fanouts far faster, but cost
          more area, burn more leakage, and put a larger input capacitance on the gate driving them. Choosing the
          right size for every gate (<strong className="text-ds-ink">sizing</strong>) is one of the main levers
          synthesis and physical optimization pull to close timing.
        </p>
      </section>

      <DeepDive
        title="Inside a Liberty timing model: NLDM, CCS, and LVF"
        summary="How static timing tools look up gate delay, why modern processes need waveform models, and how variation enters the library."
      >
        <p>
          Rather than running slow transistor-level SPICE on a whole chip, libraries are characterized once per
          process-voltage-temperature (PVT) corner and stored in <strong className="text-ds-ink">Liberty (.lib)</strong>:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-ds-ink">NLDM (Non-Linear Delay Model):</strong> stores 2D lookup tables indexed
            by input transition time (slew) and output capacitive load, interpolating delay and output slew for each
            input-to-output timing arc. Fast and sufficient on mature nodes.
          </li>
          <li>
            <strong className="text-ds-ink">CCS and ECSM (Composite Current Source / Effective Current Source Model):</strong>{' '}
            modern standard views that model a cell&apos;s output as a time-varying current waveform rather than a
            single delay scalar. Needed at advanced nodes where resistive metal wires, non-linear voltage swings,
            and crosstalk noise make simple capacitive-load tables inaccurate.
          </li>
          <li>
            <strong className="text-ds-ink">LVF (Liberty Variation Format):</strong> attaches per-arc statistical
            delay and slew sigma tables to each cell so timing signoff can model random on-chip variation cell by
            cell instead of using one pessimistic blanket margin.
          </li>
        </ul>
      </DeepDive>

      <IndustryStandards
        intro="No EDA tool reads a cell the same way. A standard cell library publishes four synchronized standard views, all linked by exact cell and pin names."
        standards={[
          {
            name: 'Liberty',
            format: '.lib',
            role: 'Timing, power, noise, variation',
            contains: (
              <p>
                Logical function, pin capacitances, setup/hold limits, timing tables or current waveforms (NLDM,
                CCS/ECSM), leakage and switching power, and variation statistics (LVF), published separately for
                every process-voltage-temperature corner.
              </p>
            ),
            writtenBy: 'Library characterization team / foundry',
            readBy: 'Synthesis, place and route, static timing, noise, and power signoff',
          },
          {
            name: 'LEF & Tech LEF',
            format: '.lef',
            role: 'Physical abstract & routing grid',
            contains: (
              <p>
                Cell outlines, symmetry, site class, exact pin rectangles, and internal routing obstructions,
                paired with a technology LEF defining placement sites, metal pitches, preferred directions, and
                abstract routing rules. Deliberately hides internal transistors.
              </p>
            ),
            writtenBy: 'Library team / foundry',
            readBy: 'Floorplanning, placement, clock tree synthesis, routing',
          },
          {
            name: 'CDL / SPICE',
            format: '.cdl, .sp',
            role: 'Transistor schematic netlist',
            contains: (
              <p>
                Every NMOS and PMOS transistor inside each cell, its dimensions, and how its terminals connect
                between power, ground, and pins. Serves as the golden circuit reference below the gate level.
              </p>
            ),
            writtenBy: 'Library design team',
            readBy: 'Layout-versus-schematic (LVS) verification and circuit simulators',
          },
          {
            name: 'OASIS / GDSII',
            format: '.oas, .gds',
            role: 'Full drawn cell layout',
            contains: (
              <p>
                The complete mask-ready polygons for every well, diffusion, gate, contact, and local wire inside
                each cell. Untouched during place and route and merged into the chip at stream-out.
              </p>
            ),
            writtenBy: 'Library layout team',
            readBy: 'Stream-out merge and full-chip physical verification (DRC / LVS)',
          },
        ]}
        notStandardized="Transistor-level characterization scripts, SPICE measurement harnesses, and internal library QA dashboards vary across foundries and library vendors. Teams rely on the four synchronized standard views above."
      />

      <DependsOnThis
        intro="The standard cell library is the first shared foundation below almost every stage in the flow, so a library update travels further than almost any other file change."
        items={[
          {
            consumer: 'Logic synthesis',
            reads: 'Liberty functions, areas, and timing models to choose gates and drive strengths.',
            rerun: 'A changed library means resynthesizing so gate choices reflect the updated delays and areas.',
          },
          {
            consumer: 'Place and route',
            reads: 'LEF cell footprints, pin locations, and Tech LEF tracks, plus Liberty for timing-driven optimization.',
            rerun: 'Any change to a cell width or pin shape invalidates existing placements and routes.',
          },
          {
            consumer: 'Timing, noise & power signoff',
            reads: 'One Liberty library per corner for delay, slew, crosstalk immunity, and power.',
            rerun: 'New corner libraries require rerunning signoff; numbers from different library versions cannot be mixed.',
          },
          {
            consumer: 'Physical verification & stream-out',
            reads: 'Cell OASIS/GDSII merged at stream-out and CDL netlists for LVS.',
            rerun: 'If a cell LEF and its layout stream ever disagree on a pin shape, DRC or LVS catches the mismatch at the end.',
          },
        ]}
      />

      <WordsYoullHear
        intro="Core cell-library vocabulary used across front-end, back-end, and signoff teams."
        terms={[
          { term: 'Standard cell', said: '"cell", "stdcell"', meaning: 'A pre-drawn, pre-characterized gate of fixed row height that digital chips are assembled from.' },
          { term: 'Drive strength', said: '"X1, X2, X4", "upsize", "downsize"', meaning: 'Relative transistor size inside a cell. Upsizing swaps a gate for a stronger copy of the same function.' },
          { term: 'Flop vs. combinational', said: '"register", "sequential", "combo"', meaning: 'Flip-flops store state on a clock edge; combinational logic computes outputs from current inputs without memory.' },
          { term: 'Timing arc', said: '"arc"', meaning: 'One input-to-output delay path inside a cell (or clock-to-Q inside a flip-flop).' },
          { term: 'Slew and load', said: '"transition", "cap", "fanout"', meaning: 'Slew is input edge rise/fall time; load is downstream pin plus wire capacitance. Together they govern cell delay.' },
          { term: 'Setup and hold', meaning: 'The time window before and after a clock edge during which a flip-flop input must stay stable.' },
          { term: 'PVT corner', said: '"tt", "ss", "ff"', meaning: 'A Process, Voltage, and Temperature operating point, each characterized in its own Liberty file.' },
          { term: 'Characterization', said: '"char"', meaning: 'Simulating every library cell across slews, loads, and corners to publish its Liberty models.' },
          { term: 'Abstract', said: '"the LEF"', meaning: 'Outline-and-pins view of a cell used by place and route instead of full transistor polygons.' },
          { term: 'Site and row', meaning: 'The uniform placement grid cells snap onto so power rails connect automatically by abutment.' },
        ]}
      />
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
          Digital chip designers rarely draw individual transistors. Foundries and library teams draw each gate once,
          characterize it across operating corners, and publish it as a standard cell library. This page opens real
          cells, compares drive strengths, and lays out the four standard library views every downstream tool reads.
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
              { id: 'a', label: 'So they tile into rows whose power and ground rails connect automatically by abutment.' },
              { id: 'b', label: 'Because every transistor in the process has the same width.' },
              { id: 'c', label: 'So every cell has the exact same delay.' },
            ],
            correctId: 'a',
            explanation:
              'Fixed height with fixed rail positions lets any cell sit next to any other in a row, reducing placement to choosing a row and a site.',
          },
          {
            id: 'upsizing',
            prompt: 'A gate drives a long wire and many inputs, and its output edge is too slow. What is the most direct fix?',
            options: [
              { id: 'a', label: 'Swap it for the same logic function at a higher drive strength, accepting extra area and higher input capacitance.' },
              { id: 'b', label: 'Swap it for a different logic function that happens to be faster.' },
              { id: 'c', label: 'Raise the supply voltage of that single cell.' },
            ],
            correctId: 'a',
            explanation:
              'Upsizing keeps logic unchanged while increasing output drive current, trading area and upstream input load for faster downstream switching.',
          },
          {
            id: 'library-views',
            prompt: 'A router needs the exact metal rectangle of pin A on a NAND cell, while static timing needs its delay at a given slew and load. Which two standard views hold those facts?',
            options: [
              { id: 'a', label: 'CDL for pin shapes and OASIS for timing tables.' },
              { id: 'b', label: 'LEF for physical pin rectangles and Liberty (.lib) for timing and capacitance models.' },
              { id: 'c', label: 'DEF for both.' },
            ],
            correctId: 'b',
            explanation:
              'LEF carries the physical abstract (outlines, pins, obstructions) for place and route; Liberty carries electrical timing, slew, capacitance, and power models.',
          },
        ]}
      />
    </TopicShell>
  );
}
