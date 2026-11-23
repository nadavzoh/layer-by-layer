import { useMemo } from 'react';
import type { RtlExcerpt, TapeoutData } from '../types/chip';
import { TopicShell, topicPageCheckId } from '../components/TopicShell';
import { LabFrame } from '../components/LabFrame';
import { CheckYourself } from '../components/CheckYourself';
import { LoadingNote } from '../components/course/prose';
import { count } from '../components/course/LabParts';
import { FileAnatomy, type AnatomyFile } from '../components/course/FileAnatomy';
import { DependsOnThis, RunItYourself, WordsYoullHear } from '../components/course/TopicElements';
import { FILES_PAGE, TAPEOUT_TOPIC, fileSize, streamOf, useTapeout, type TapeoutPageProps } from '../components/tapeout/shared';

/* -------------------------------------------------------------------------- */
/* 04  Reading the files of stream-out                                         */
/* -------------------------------------------------------------------------- */

function lines(ex: RtlExcerpt): string {
  return `${count(ex.lineCount)} lines`;
}

function buildFiles(data: TapeoutData): AnatomyFile[] {
  const f = data.files;
  const gcd = streamOf(data, 'gcd');
  const unused = data.libraryFile.cells - gcd.libraryCells;
  return [
    {
      id: 'script',
      label: 'Merge script',
      fileName: f.script.name,
      meta: `${lines(f.script)}. The script of the open-source flow that writes the layout stream. Shown: the steps of the merge.`,
      segments: f.script.segments,
      notes: {
        'ms-tech': {
          title: 'The layer table',
          body: (
            <p>
              Place and route knows layers by name. A stream knows them by a pair of numbers. The technology
              file loaded here holds the table that turns met2 into 69 and 20, and the tool that reads the
              stream at the other end needs the same table to turn them back.
            </p>
          ),
          readBy: 'Every tool that reads or writes a stream',
        },
        'ms-def': {
          title: 'Read the layout of place and route',
          body: (
            <p>
              Reading the layout file makes one cell for the design, holding its placements, wires and vias,
              and one empty cell for every kind of library cell that the design places. The loop before it
              prints what was there beforehand, which is nothing.
            </p>
          ),
        },
        'ms-clear': {
          title: 'Empty the library cells',
          body: (
            <p>
              Anything the reader put inside a library cell is thrown out, so that the only source of a cell's
              shapes is its real drawing. The cells for vias are kept. Those shapes are the router's own.
            </p>
          ),
        },
        'ms-merge': {
          title: 'Read the drawings',
          body: (
            <p>
              Each file on the list is read into the same layout. A cell in the file fills the empty cell of
              the same name. That is the whole merge. For gcd the list is one file, the standard cell library.
              A design with memories or other blocks lists one more file for each.
            </p>
          ),
          readBy: 'Whoever keeps the list of layout files',
        },
        'ms-copy': {
          title: 'Keep only what is used',
          body: (
            <p>
              The design and everything placed in it are copied to a new layout. The library file defines{' '}
              {data.libraryFile.cells} cells and gcd uses {gcd.libraryCells}, so {unused} are left behind.
            </p>
          ),
        },
        'ms-missing': {
          title: 'A cell with no drawing',
          body: (
            <p>
              A cell that is still empty was placed by the design and drawn in none of the files. The lines
              left out here print its name as an error. On a real chip this is a familiar failure: a block
              whose layout file was missing from the list, or was an older version with other cell names.
            </p>
          ),
          readBy: 'Whoever runs the merge',
        },
        'ms-orphan': {
          title: 'A cell that nothing places',
          body: <p>The opposite check: a cell that ended up in the layout with no placement leading to it.</p>,
        },
        'ms-seal': {
          title: 'A slot for the seal ring',
          body: (
            <p>
              If the flow was given a layout file for a seal ring, it is read and placed in the design at the
              origin. gcd has none: it is a block, and the ring belongs to a whole chip.
            </p>
          ),
        },
        'ms-write': {
          title: 'Write the stream',
          body: <p>One file, {fileSize(gcd.fileBytes)} for gcd. The next tab reads it.</p>,
        },
      },
    },
    {
      id: 'def',
      label: 'Layout file',
      fileName: f.def.name,
      meta: `${lines(f.def)}. The finished layout of gcd as place and route wrote it: the input of the merge.`,
      segments: f.def.segments,
      notes: {
        'df-units': {
          title: 'Units and outline',
          body: (
            <p>
              A thousand units to the micron, so every number in this file is in nanometers. The die is{' '}
              {gcd.dieUm} um on a side.
            </p>
          ),
        },
        'df-comps': {
          title: 'The placed cells',
          body: <p>The section that lists every placed cell, {count(gcd.placed)} of them with the fillers.</p>,
        },
        'df-flop': {
          title: 'One flip-flop',
          body: (
            <p>
              Its name in the netlist, the kind of library cell, where its corner sits and which way up it is.
              There is nothing here about what the cell looks like. Look for the same numbers on the next tab.
            </p>
          ),
          readBy: 'Stream-out',
        },
        'df-nets': {
          title: 'The wires',
          body: <p>The section that lists every net with the pins it joins and the wires that join them.</p>,
        },
        'df-net': {
          title: 'One net',
          body: <p>The net _013_ and its three pins: the output of a flip-flop and the inputs of two cells.</p>,
        },
        'df-wire': {
          title: 'One piece of its wire',
          body: (
            <p>
              On metal 2, from one point straight up to another. The star means that this coordinate is the
              same as in the point before. The width is not written, because it is the usual width of the
              layer. The stream has to spell it out.
            </p>
          ),
          readBy: 'Stream-out, extraction',
        },
      },
    },
    {
      id: 'stream',
      label: 'Layout stream',
      fileName: f.stream.name,
      meta: `${count(data.records.total)} records in ${fileSize(gcd.fileBytes)}. The file is binary. It is shown here as a listing, one record on each line.`,
      segments: f.stream.segments,
      notes: {
        'gd-head': {
          title: 'Header',
          body: (
            <p>
              The version of the format, the date, a name, and the units: a coordinate is 0.001 of a micron,
              which is a billionth of a meter. Everything after this is whole numbers of nanometers.
            </p>
          ),
        },
        'gd-via': {
          title: 'A cell, and a shape in it',
          body: (
            <p>
              A cell starts with its name. This one is a kind of via. A boundary is a filled outline: a layer,
              a second number that says what the shape is for, and the corners in order, with the first given
              again at the end. This is a square of metal 4, 330 nm on a side.
            </p>
          ),
        },
        'gd-cell': {
          title: 'A library cell',
          body: <p>The drawing of the flip-flop, copied in from the library file. It is defined once, here.</p>,
        },
        'gd-rail': {
          title: 'One shape of the flip-flop',
          body: (
            <p>
              A path is a line with a width. This one is on metal 1, 480 nm wide, along the bottom edge of the
              cell from one side to the other: a supply rail. Coordinates inside a cell are measured from the
              corner of that cell.
            </p>
          ),
        },
        'gd-label': {
          title: 'A label',
          body: (
            <p>
              Text at a point. It makes no mask. It says that the wire at this spot is the pin D, which is how
              a tool that reads the stream back into a circuit knows what to call things.
            </p>
          ),
          readBy: 'Layout versus schematic',
        },
        'gd-top': {
          title: 'The design itself',
          body: <p>The last cell defined is gcd. Nearly everything in it is a placement, a via or a wire.</p>,
        },
        'gd-ref': {
          title: 'The flip-flop, placed',
          body: (
            <p>
              A reference places a cell: which one, and where. These are the numbers of the layout file on the
              tab before. The name of the instance rides along as a property, which a mask has no use for and
              a person looking for a cell does.
            </p>
          ),
          readBy: 'Physical verification, layout viewers',
        },
        'gd-wire': {
          title: 'The wire, drawn',
          body: (
            <p>
              The piece of net _013_ from the tab before: layer 69 with 20 is metal 2, the same two points, and
              now a width of 140 nm. The name of the net is kept as a property.
            </p>
          ),
          readBy: 'Physical verification',
        },
        'gd-end': {
          title: 'End of the cell, end of the file',
          body: <p>Every cell closes with the first of these records and the file with the second. A stream that was cut short lacks them.</p>,
        },
      },
    },
    {
      id: 'log',
      label: 'Merge log',
      fileName: f.log.name,
      meta: `${lines(f.log)}, shown almost whole. What the merge script printed for gcd.`,
      segments: f.log.segments,
      notes: {
        'lg-read': {
          title: 'Starting empty',
          body: <p>The script lists the cells it holds before reading anything. The list is empty, as it should be.</p>,
        },
        'lg-library': {
          title: 'The file that was merged',
          body: (
            <p>
              The full path of every layout file read. When a merge goes wrong, this is the line to check:
              which file, from where, and whether it is the version that the rest of the flow used.
            </p>
          ),
          readBy: 'Whoever runs the merge',
        },
        'lg-matching': {
          title: 'Every cell has a drawing',
          body: <p>The message of the first check on the script tab. Each cell that place and route placed was found in a layout file.</p>,
        },
        'lg-orphan': {
          title: 'Nothing left over',
          body: <p>The message of the second check.</p>,
        },
      },
    },
  ];
}

const COUNT_SCRIPT = `python3 - <<'EOF'
import klayout.db as db
layout = db.Layout()
layout.read("results/sky130hd/gcd/base/6_final.gds")
top = layout.top_cell()
print(layout.cells(), "cells defined,", top.child_instances(), "placed in", top.name)
for index in layout.layer_indexes():
    info = layout.get_info(index)
    shapes = sum(1 for _ in top.begin_shapes_rec(index))
    print(f"{info.layer}/{info.datatype}: {shapes} shapes")
EOF`;

const FIND_SCRIPT = `grep "dfxtp_4 + PLACED" results/sky130hd/gcd/base/6_final.def
python3 - <<'EOF'
import klayout.db as db
layout = db.Layout()
layout.read("results/sky130hd/gcd/base/6_final.gds")
for inst in layout.top_cell().each_inst():
    if inst.cell.name.endswith("dfxtp_4"):
        print(inst.cell.name, inst.trans.disp.x, inst.trans.disp.y, inst.property(1))
EOF`;

export function TapeoutFilesPage({ completedChapters, onChapterCompleted }: TapeoutPageProps) {
  const { data, error } = useTapeout();
  const files = useMemo(() => (data ? buildFiles(data) : null), [data]);
  const gcd = data ? streamOf(data, 'gcd') : null;
  const met2 = gcd?.layers.find((l) => l.name === 'met2' && l.purpose === 'drawing');
  return (
    <TopicShell
      topic={TAPEOUT_TOPIC}
      page={FILES_PAGE}
      completedChapters={completedChapters}
      lead={
        <p>
          Stream-out has a script, two inputs and one output. This page reads the script, follows one flip-flop
          and one wire from the layout file of place and route into the stream, and reads the log that says
          whether the merge was complete.
        </p>
      }
    >
      {data && files && gcd ? (
        <>
          <LabFrame
            title="Four files of stream-out"
            subtitle="Select a highlighted part of a file to read what it says"
            provenance="Flow Output"
            provenanceDetail="Verbatim excerpts. The script belongs to the open-source flow. The layout file, the stream and the log are outputs of that flow for gcd. The stream is a binary file and is shown as a listing of its records, made for this course, in which a line number is the number of a record. Lines not shown are marked."
          >
            <FileAnatomy files={files} />
          </LabFrame>

          <DependsOnThis
            intro="The stream is the last file the design team writes, and the only one that the factory builds from."
            items={[
              {
                consumer: 'Physical verification',
                reads: 'The merged stream, for the rule checks, and the stream with the netlist, to compare the two.',
                rerun: 'After any change to the layout, and also when a layout file of the library or of a block is replaced, even if place and route changed nothing.',
              },
              {
                consumer: 'Metal fill',
                reads: 'The finished wires of every layer, to find the empty stretches.',
                rerun: 'After any change to the wires. A late fix that moves one wire leaves the fill around it out of date.',
              },
              {
                consumer: 'The level above',
                reads: 'The stream of each block, as one more file on the list of its own merge.',
                rerun: 'When a block hands over a new stream. The outline and pins that the level above routed to must be those of the stream it merges.',
              },
              {
                consumer: 'Mask making',
                reads: 'The stream of the whole chip and the layer table. It computes the shapes of every mask from them.',
                rerun: 'It does not. After tapeout a change is a new tapeout, for all the masks or for some.',
              },
              {
                consumer: 'Wafer test and packaging',
                reads: 'The positions of the pads, and the patterns and the test program that Design for Test produced.',
                rerun: 'When a new version of the chip moves a pad or changes the logic.',
              },
            ]}
          />

          <WordsYoullHear
            intro="The vocabulary of the last weeks before a chip leaves, and of what happens to it afterwards."
            terms={[
              { term: 'Tapeout', said: '"tape out", "TO", "the tapeout date"', meaning: 'Handing the final layout to the factory. The date that every schedule counts back from.' },
              { term: 'Layout stream', said: '"GDS", "GDSII", "stream out", "stream in"', meaning: 'The binary file of cells, shapes and placements that describes a layout completely. To stream out is to write one.' },
              { term: 'OASIS', said: '"OAS", "an oasis file"', meaning: 'A newer format for the same content that packs it far smaller. Common for large chips.' },
              { term: 'Layer map', said: '"layer map", "layer and datatype"', meaning: 'The table between layer names and the pairs of numbers that a stream uses for them.' },
              { term: 'Merge', said: '"GDS merge", "missing cell", "empty cell"', meaning: 'Putting the drawings of library cells and blocks into the layout that place and route wrote.' },
              { term: 'Metal fill', said: '"fill", "dummy fill", "density"', meaning: 'Small unconnected shapes added to empty areas so that each layer has an even share of metal and polishes flat.' },
              { term: 'Seal ring', said: '"seal ring", "scribe line", "scribe lane"', meaning: 'A wall of metal around the edge of a die that keeps cracks and moisture out. The scribe lanes are the strips between dies where the saw runs.' },
              { term: 'Mask', said: '"reticle", "mask set", "mask layer"', meaning: 'A glass plate that carries the pattern of one layer. A chip needs a set of them.' },
              { term: 'Mask correction', said: '"OPC", "mask data prep"', meaning: 'Reshaping the drawn shapes, after tapeout, so that what prints matches what was drawn.' },
              { term: 'Wafer and die', said: '"die", "dice", "a lot"', meaning: 'A wafer is the round slice of silicon that goes through the factory. A die is one copy of the chip on it. Wafers travel in groups called lots.' },
              { term: 'Yield', said: '"yield", "defect density", "D0"', meaning: 'The share of dies that work. Defect density is the number of fatal defects on a unit of area.' },
              { term: 'Wafer test', said: '"wafer sort", "probe", "wafer map"', meaning: 'Testing every die on the wafer through needles on its pads, before the wafer is cut.' },
              { term: 'Final test', said: '"final test", "binning", "speed grade"', meaning: 'Testing every chip again in its package. Binning is sorting them by the result.' },
              { term: 'First silicon', said: '"first silicon", "bring-up"', meaning: 'The first chips back from the factory, and the work of getting them to run.' },
              { term: 'Respin', said: '"respin", "a new stepping", "metal spin"', meaning: 'A second tapeout of the same chip to fix what the first one got wrong. A metal spin changes only the metal layers.' },
            ]}
          />

          <RunItYourself
            summary="Build gcd, then open its layout stream and count what is in it."
            intro="You need Docker. The image is the public OpenROAD flow scripts image, the same one used for this course. It is several gigabytes."
            steps={[
              {
                label: 'Start a shell in the image and go to the flow folder.',
                code: 'docker run --rm -it openroad/orfs:26Q4-529-gf5504444e bash\ncd /OpenROAD-flow-scripts/flow',
              },
              {
                label: 'Run the whole flow for gcd on SKY130. It took under two minutes here. Stream-out is one of its last steps.',
                code: 'make DESIGN_CONFIG=designs/sky130hd/gcd/config.mk',
              },
              {
                label: 'Read the log of the merge and look at the size of the stream.',
                code: 'cat logs/sky130hd/gcd/base/6_1_merge.log\nls -l results/sky130hd/gcd/base/6_final.gds',
              },
              {
                label: 'Open the stream with the layout library that the image carries, and count the cells and the shapes on each layer.',
                code: COUNT_SCRIPT,
              },
              {
                label: 'Find one flip-flop in the layout file of place and route, then find the same placement in the stream.',
                code: FIND_SCRIPT,
              },
            ]}
            outro={`The stream should be ${count(gcd.fileBytes)} bytes or close to it, with ${gcd.cellsDefined} cells defined and ${count(gcd.placed + gcd.viaReferences)} placed in gcd: the ${count(gcd.placed)} library cells and the ${count(gcd.viaReferences)} vias. The line for 69/20, which is metal 2, should give ${count(met2?.router ?? 0)} shapes, the number in the table on the first page of this topic. Layers whose second number is 5 hold text. The last step should print the same two coordinates twice, 6440 and 29920.`}
          />
        </>
      ) : (
        <LoadingNote error={error} what="the stream-out files" />
      )}

      <CheckYourself
        chapterId={topicPageCheckId(TAPEOUT_TOPIC.id, FILES_PAGE.slug)}
        onChapterCompleted={onChapterCompleted}
        questions={[
          {
            id: 'missing-cell',
            prompt: 'The merge reports a cell with no drawing. What has most likely happened?',
            options: [
              { id: 'a', label: 'The router left a wire unconnected.' },
              { id: 'b', label: 'A cell or block that the design places is in none of the layout files on the list, or is there under another name.' },
              { id: 'c', label: 'The stream is too large for the format.' },
            ],
            correctId: 'b',
            explanation:
              'Place and route only needs the outline and pins of a cell. The merge needs its drawing, from a separate file. If that file is missing from the list or is a different version, the cell stays empty.',
          },
          {
            id: 'same-numbers',
            prompt: 'A flip-flop is at 6440, 29920 in the layout file of place and route. Where is it in the stream?',
            options: [
              { id: 'a', label: 'At the same coordinates, as a reference to the drawing of its library cell.' },
              { id: 'b', label: 'Nowhere as such. Its shapes are copied into the design and the cell is gone.' },
              { id: 'c', label: 'At other coordinates, because a stream uses other units.' },
            ],
            correctId: 'a',
            explanation:
              'Both files count in nanometers here, and the stream keeps the hierarchy: the design holds a reference to the cell at that position, and the shapes stay in the cell.',
          },
        ]}
      />
    </TopicShell>
  );
}
