import { useEffect, useMemo, useState } from 'react';
import { FileCode2 } from 'lucide-react';
import type {
  Layout2DData,
  ManifestData,
  ParasiticNetGraph,
  ParasiticsData,
  SpiceSweepsData,
} from '../types/chip';
import { loadLayout2D, loadParasitics, loadSpiceSweeps } from '../data/loader';
import { TopicShell } from '../components/TopicShell';
import { findTopicPage, topicPageCheckId } from '../data/course';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { SiliconViewport2D } from '../components/SiliconViewport2D';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';
import { DeepDive, DependsOnThis, IndustryStandards, WordsYoullHear } from '../components/course/TopicElements';
import { ACCENTS, INK, SURFACES } from '../design-system';

interface ExtractionChapterPageProps {
  pageSlug: string;
  completedChapters: Set<string>;
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const EXTRACTION_QUESTIONS: CheckQuestion[] = [
  {
    id: 'ext-q1',
    prompt:
      'You double the length of a long, resistive wire from 100 um to 200 um. Leaving the driving gate out of it, roughly how does the delay contributed by the wire itself change?',
    options: [
      { id: 'a', label: 'It stays the same because signal speed in metal is constant.' },
      { id: 'b', label: 'It doubles (2x) because capacitance doubles.' },
      {
        id: 'c',
        label: 'It roughly quadruples (4x) because both total resistance and total capacitance double (R * C scales as length squared).',
      },
    ],
    correctId: 'c',
    explanation:
      'Wire resistance and wire capacitance each grow in proportion to length, so their product grows with length squared. The lab shows how much of that reaches the total delay. On li1, where the wire dominates, going from 100 um to 200 um takes the delay from 70.7 ps to 213.5 ps (3.0x). On met1 the 240 ohm driver matters more than the wire, and the same doubling gives 6.6 ps to 14.3 ps (2.2x). The square law is why long signals are moved to thick upper metal layers, and why long nets are broken up with buffers, cells that repeat a signal with fresh drive strength.',
  },
  {
    id: 'ext-q2',
    prompt:
      'Why does Parasitic Extraction sit before Timing, Noise, and Power signoff rather than acting as a pass/fail check of its own?',
    options: [
      {
        id: 'a',
        label: 'Extraction is a modeling bridge: it turns physical drawn metal polygons into an electrical RC network (SPEF) that electrical signoff engines need to compute real delays, crosstalk, and power.',
      },
      {
        id: 'b',
        label: 'Extraction only checks whether wires obey minimum foundry width and spacing rules.',
      },
      {
        id: 'c',
        label: 'Extraction replaces the Liberty (.lib) cell delay tables completely.',
      },
    ],
    correctId: 'a',
    explanation:
      'A routed wire does not have a single fixed delay by itself - it is a passive network of resistors and capacitors. Extraction (here OpenRCX) writes those electrical values into a SPEF file, so that timing analysis, noise analysis, and power analysis can all work from the wires as they were actually routed.',
  },
];

/** Which page of the topic each self-check question belongs to */
const QUESTION_PAGE: Record<string, string> = {
  'ext-q1': 'wire-delay',
  'ext-q2': 'rc-network',
};

function SpefRcGraph({ net }: { net: ParasiticNetGraph }) {
  const layout = useMemo(() => {
    const driver = net.nodes.find((n) => n.kind === 'driver') ?? net.nodes[0];
    const steiners = net.nodes.filter((n) => n.kind === 'steiner' && n.id !== driver?.id).slice(0, 4);
    const allSinks = net.nodes.filter((n) => n.kind === 'sink' && n.id !== driver?.id);
    const sinks = allSinks.slice(0, 5);
    const hiddenSinkCount = Math.max(0, allSinks.length - sinks.length);

    const neighborTotals = new Map<string, number>();
    for (const c of net.couplings) {
      neighborTotals.set(c.neighborNet, (neighborTotals.get(c.neighborNet) ?? 0) + c.capFf);
    }
    const topNeighbors = Array.from(neighborTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([neighborNet, capFf]) => ({ neighborNet, capFf }));

    const w = 680;
    const h = 436;
    const pos = new Map<string, { x: number; y: number }>();

    if (driver) pos.set(driver.id, { x: 68, y: h * 0.5 });

    const steinerList = steiners.length > 0 ? steiners : [];
    steinerList.forEach((n, idx) => {
      const y = 78 + ((idx + 0.5) / steinerList.length) * (h - 148);
      pos.set(n.id, { x: 215, y });
    });

    const sinkX = steinerList.length > 0 ? 368 : 282;
    sinks.forEach((n, idx) => {
      const y = 62 + ((idx + 0.5) / Math.max(1, sinks.length)) * (h - 122);
      pos.set(n.id, { x: sinkX, y });
    });

    const edges: { from: string; to: string; resOhm: number }[] = [];
    const avgSegRes = net.totalResOhm / Math.max(1, steinerList.length + sinks.length);
    if (driver) {
      if (steinerList.length > 0) {
        steinerList.forEach((st) => {
          const direct = net.resistors.find(
            (r) => (r.from === driver.id && r.to === st.id) || (r.to === driver.id && r.from === st.id)
          );
          edges.push({ from: driver.id, to: st.id, resOhm: direct ? direct.resOhm : avgSegRes });
        });
        sinks.forEach((sk, idx) => {
          const parentIdx = Math.min(
            steinerList.length - 1,
            Math.floor((idx * steinerList.length) / Math.max(1, sinks.length))
          );
          const parent = steinerList[parentIdx];
          const direct = net.resistors.find(
            (r) => (r.from === parent.id && r.to === sk.id) || (r.to === parent.id && r.from === sk.id)
          );
          edges.push({ from: parent.id, to: sk.id, resOhm: direct ? direct.resOhm : avgSegRes * 0.6 });
        });
      } else {
        sinks.forEach((sk) => {
          const direct = net.resistors.find(
            (r) => (r.from === driver.id && r.to === sk.id) || (r.to === driver.id && r.from === sk.id)
          );
          edges.push({ from: driver.id, to: sk.id, resOhm: direct ? direct.resOhm : avgSegRes });
        });
      }
    }

    const visibleNodes = [
      ...(driver ? [driver] : []),
      ...steinerList,
      ...sinks,
    ];
    const anchorIds = steinerList.length > 0 ? steinerList.map((s) => s.id) : sinks.map((s) => s.id);

    return { visibleNodes, pos, edges, topNeighbors, anchorIds, hiddenSinkCount, w, h, sinkX };
  }, [net]);

  const shortNode = (id: string) => {
    const clean = id.replace(`${net.netName}:`, 'n');
    return clean.length > 13 ? `${clean.slice(0, 11)}..` : clean;
  };

  return (
    <div className="flex flex-col">
      <div className="overflow-x-auto bg-ds-draft p-3">
        <svg
          viewBox={`0 0 ${layout.w} ${layout.h}`}
          className="block w-full min-w-[540px]"
          role="img"
          aria-label={`SPEF RC parasitic network graph for net ${net.netName}`}
        >
          <text x={68} y={22} textAnchor="middle" fill={INK.muted} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            DRIVER
          </text>
          <text x={215} y={22} textAnchor="middle" fill={INK.muted} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            RC TRUNK
          </text>
          <text x={layout.sinkX} y={22} textAnchor="middle" fill={INK.muted} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            RECEIVERS
          </text>
          <text x={592} y={22} textAnchor="middle" fill={ACCENTS.amberDeep} fontSize="11.5" fontWeight="700" fontFamily="JetBrains Mono, monospace">
            NEIGHBORS
          </text>

          {layout.edges.map((e, idx) => {
            const p1 = layout.pos.get(e.from);
            const p2 = layout.pos.get(e.to);
            if (!p1 || !p2) return null;
            const mx = p1.x + (p2.x - p1.x) * 0.5;
            const my = p1.y + (p2.y - p1.y) * 0.5;
            return (
              <g key={`r-${idx}`}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={SURFACES.inkLine} strokeWidth="1.6" />
                <rect
                  x={mx - 24}
                  y={my - 10}
                  width={48}
                  height={20}
                  rx={5}
                  fill={SURFACES.sheet}
                  stroke={SURFACES.inkLine}
                  strokeWidth="1.3"
                />
                <text
                  x={mx}
                  y={my + 4}
                  textAnchor="middle"
                  fill={INK.primary}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {e.resOhm >= 10 ? `${e.resOhm.toFixed(0)}Ω` : `${e.resOhm.toFixed(1)}Ω`}
                </text>
              </g>
            );
          })}

          {layout.topNeighbors.map((c, idx) => {
            const anchorId = layout.anchorIds[idx % Math.max(1, layout.anchorIds.length)];
            const p = anchorId ? layout.pos.get(anchorId) : { x: layout.sinkX, y: 185 };
            if (!p) return null;
            const tx = 524;
            const ty = 76 + idx * 88;
            const capX = 462;
            const capY = ty;
            return (
              <g key={`cc-${idx}`}>
                <path
                  d={`M ${layout.sinkX + 13} ${p.y} C ${layout.sinkX + 54} ${p.y}, ${capX - 40} ${capY}, ${tx} ${ty}`}
                  fill="none"
                  stroke={ACCENTS.fieldArrow}
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
                <rect
                  x={capX - 30}
                  y={capY - 10}
                  width={60}
                  height={20}
                  rx={5}
                  fill={SURFACES.sheet}
                  stroke={SURFACES.inkLine}
                  strokeWidth="1.3"
                />
                <text
                  x={capX}
                  y={capY + 4}
                  textAnchor="middle"
                  fill={ACCENTS.amberDeep}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {c.capFf.toFixed(1)}fF
                </text>
                <rect
                  x={tx}
                  y={ty - 14}
                  width={136}
                  height={28}
                  rx={7}
                  fill={ACCENTS.amber}
                  stroke={SURFACES.inkLine}
                  strokeWidth="1.5"
                />
                <text
                  x={tx + 68}
                  y={ty + 4}
                  textAnchor="middle"
                  fill={INK.primary}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {c.neighborNet.length > 14 ? `${c.neighborNet.slice(0, 12)}..` : c.neighborNet}
                </text>
              </g>
            );
          })}

          {layout.visibleNodes.map((n) => {
            const p = layout.pos.get(n.id)!;
            const fill =
              n.kind === 'driver' ? ACCENTS.amber : n.kind === 'sink' ? ACCENTS.mint : ACCENTS.sky;
            return (
              <g key={n.id}>
                {n.groundCapFf > 0.01 && (
                  <g>
                    <line x1={p.x} y1={p.y + 12} x2={p.x} y2={p.y + 20} stroke={SURFACES.inkLine} strokeWidth="1.4" />
                    <line x1={p.x - 6} y1={p.y + 20} x2={p.x + 6} y2={p.y + 20} stroke={SURFACES.inkLine} strokeWidth="1.5" />
                    <line x1={p.x - 6} y1={p.y + 24} x2={p.x + 6} y2={p.y + 24} stroke={SURFACES.inkLine} strokeWidth="1.5" />
                    <text
                      x={p.x + 10}
                      y={p.y + 26}
                      fill={INK.muted}
                      fontSize="11.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {n.groundCapFf.toFixed(1)}fF
                    </text>
                  </g>
                )}

                <circle cx={p.x} cy={p.y} r={12} fill={fill} stroke={SURFACES.inkLine} strokeWidth="1.8" />
                <text
                  x={p.x}
                  y={p.y + 4}
                  textAnchor="middle"
                  fill={INK.primary}
                  fontSize="11.5"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {n.kind === 'driver' ? 'D' : n.kind === 'sink' ? 'S' : 'o'}
                </text>
                <text
                  x={p.x}
                  y={p.y - 16}
                  textAnchor="middle"
                  fill={INK.primary}
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {shortNode(n.id)}
                </text>
              </g>
            );
          })}

          {layout.hiddenSinkCount > 0 && (
            <text
              x={layout.sinkX}
              y={layout.h - 10}
              textAnchor="middle"
              fill={INK.muted}
              fontSize="11.5"
              fontFamily="JetBrains Mono, monospace"
            >
              + {layout.hiddenSinkCount} additional fanout receiver pin
              {layout.hiddenSinkCount > 1 ? 's' : ''}
            </text>
          )}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t-[1.5px] border-ds-line bg-ds-sheet px-4 py-3 text-xs text-ds-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-ds-ink-line bg-ds-amber" />
            Driver (D)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-ds-ink-line bg-ds-sky" />
            Branch point
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border border-ds-ink-line bg-ds-mint" />
            Receiver pin (S)
          </span>
        </div>
        <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-ink">
          R={net.totalResOhm.toFixed(1)} Ω | C_gnd={net.groundCapFf.toFixed(2)} fF | C_cpl=
          {net.couplingCapFf.toFixed(2)} fF
        </span>
      </div>
    </div>
  );
}

export function ExtractionChapterPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
  pageSlug,
  completedChapters,
  onChapterCompleted,
}: ExtractionChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [parasitics, setParasitics] = useState<ParasiticsData | null>(null);
  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [spice, setSpice] = useState<SpiceSweepsData | null>(null);
  const [selectedNetIdx, setSelectedNetIdx] = useState(0);
  const [showRawSpef, setShowRawSpef] = useState(false);

  const [rcLayer, setRcLayer] = useState<string>('met1');
  const [rcLengthUm, setRcLengthUm] = useState<number>(200);
  const [showSpiceNetlist, setShowSpiceNetlist] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSelectedNetIdx(0);
    Promise.all([
      loadParasitics(activeSpecimen.id),
      loadLayout2D(activeSpecimen.id),
      loadSpiceSweeps(),
    ]).then(([p, l, s]) => {
      if (!cancelled) {
        setParasitics(p);
        setLayout(l);
        setSpice(s);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const featuredNet = parasitics?.featuredNets[selectedNetIdx] ?? parasitics?.featuredNets[0] ?? null;

  const matchedLayoutNetId = useMemo(() => {
    if (!layout || !featuredNet) return null;
    const found = layout.nets.find((n) => n.name === featuredNet.netName);
    return found ? found.id : null;
  }, [featuredNet, layout]);

  const defaultLayers = useMemo(() => {
    const m: Record<string, boolean> = {};
    if (!layout) return m;
    for (const l of layout.layers) {
      m[l.id] = l.id.startsWith('met') || l.id === 'li1';
    }
    return m;
  }, [layout]);

  const activeRcCase = useMemo(() => {
    if (!spice) return null;
    return (
      spice.rcWire.cases.find((c) => c.layer === rcLayer && c.lengthUm === rcLengthUm) ??
      spice.rcWire.cases[0]
    );
  }, [rcLayer, rcLengthUm, spice]);

  const layerLengthSeries = useMemo(() => {
    if (!spice) return [];
    return spice.rcWire.cases.filter((c) => c.layer === rcLayer);
  }, [rcLayer, spice]);

  const { topic, page, isFirst } = findTopicPage('extraction', pageSlug);
  const checkId = topicPageCheckId(topic.id, page.slug);
  const pageQuestions = EXTRACTION_QUESTIONS.filter((q) => QUESTION_PAGE[q.id] === page.slug);

  return (
    <TopicShell
      topic={topic}
      page={page}
      completedChapters={completedChapters}
      lead={
        isFirst ? (
          <p>
            In a Verilog description, a wire is an ideal zero-delay connection. On real silicon, a wire is a
            microscopic strip of metal suspended in silicon dioxide only hundreds of nanometers from neighboring
            wires. Parasitic Extraction converts those drawn shapes into an electrical network of resistances
            and capacitances (SPEF) that feeds timing, noise, power, and reliability signoff.
          </p>
        ) : undefined
      }
    >

      {/* Section 1: Synced Layout & SPEF RC Graph */}
      {page.slug === 'rc-network' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              OpenRCX walks every routed net segment by segment. Long narrow runs on lower metal layers produce
              higher series resistance; proximity to the silicon substrate or planes above and below produces{' '}
              <strong className="text-ds-ink">ground capacitance</strong>; and neighboring wires, beside it on the
              same layer or crossing above and below, produce{' '}
              <strong className="text-ds-ink">coupling capacitance</strong>. Select any real net below to see its
              routed metal on the left alongside its extracted SPEF electrical graph on the right.
            </p>
          </div>

          <LabFrame
            title="Synced Silicon Layout & OpenRCX SPEF RC Network"
            subtitle="Pick any routed net to highlight its physical wires on SKY130 silicon and inspect its distributed RC + coupling graph."
            provenance="Flow Output"
            provenanceDetail={`Extracted directly from ${activeSpecimen.name}'s 6_final.def and OpenRCX 6_final.spef (${parasitics?.totalNetsExtracted ?? 0} total nets extracted).`}
            headerRight={
              <SpecimenPillSwitcher
                specimens={manifest.specimens}
                activeId={activeSpecimen.id}
                onChange={onChangeSpecimen}
              />
            }
          >
            {!parasitics || !layout ? (
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">
                Loading OpenRCX parasitic networks...
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-ds-line bg-ds-draft px-5 py-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 font-ds-mono text-xs font-semibold text-ds-muted">
                      <span>Inspect extracted net:</span>
                      <select
                        value={selectedNetIdx}
                        onChange={(e) => setSelectedNetIdx(Number(e.target.value))}
                        className="max-w-[300px] rounded-[9px] border-[1.5px] border-ds-ink-line bg-ds-sheet px-3 py-2 font-ds-mono text-xs font-semibold text-ds-ink"
                      >
                        {parasitics.featuredNets.map((n, idx) => (
                          <option key={n.netName} value={idx}>
                            {n.netName} ({n.totalCapFf.toFixed(1)} fF, {n.totalResOhm.toFixed(0)} Ω)
                          </option>
                        ))}
                      </select>
                    </label>
                    <span className="font-ds-mono text-xs tabular-nums text-ds-muted">
                      Coupling share:{' '}
                      <strong className="text-ds-ink">{parasitics.totalCouplingRatioPct}%</strong> |
                      Median cap: <strong className="text-ds-ink">{parasitics.medianCapFf} fF</strong>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowRawSpef((v) => !v)}
                    className="ds-btn ds-btn-compact"
                  >
                    <FileCode2 className="h-3.5 w-3.5" strokeWidth={1.9} />
                    <span>{showRawSpef ? 'Hide SPEF Snippet' : 'Inspect Raw SPEF'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-2 lg:divide-x-[1.5px] lg:divide-y-0">
                  <div className="bg-ds-scope-bg">
                    <div className="border-b border-ds-scope-border bg-ds-scope-panel px-4 py-2.5 font-ds-mono text-xs text-[#B8C4D8]">
                      Physical Layout: highlighting{' '}
                      <span className="font-bold text-ds-mint">{featuredNet?.netName}</span> (scroll to zoom)
                    </div>
                    <SiliconViewport2D
                      layout={layout}
                      visibleLayers={defaultLayers}
                      stageView="route"
                      selectedNetId={matchedLayoutNetId}
                      selectedCellId={null}
                      onSelectNet={(n) => {
                        if (!n) return;
                        const idx = parasitics.featuredNets.findIndex((fn) => fn.netName === n.name);
                        if (idx >= 0) setSelectedNetIdx(idx);
                      }}
                      onSelectCell={() => {}}
                      heightClass="h-[410px]"
                    />
                  </div>

                  <div className="flex flex-col justify-between bg-ds-sheet">
                    <div className="border-b-[1.5px] border-ds-line bg-ds-draft px-4 py-2.5 font-ds-mono text-xs font-semibold text-ds-muted">
                      Extracted RC tree ({featuredNet?.nodes.length ?? 0} nodes,{' '}
                      {featuredNet?.resistors.length ?? 0} resistors, {featuredNet?.couplings.length ?? 0}{' '}
                      neighbor couplings)
                    </div>
                    {featuredNet && <SpefRcGraph net={featuredNet} />}
                  </div>
                </div>

                {showRawSpef && (
                  <div className="border-t border-ds-scope-border bg-ds-scope-bg p-5">
                    <div className="mb-2 font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                      Unmodified OpenRCX IEEE 1481 SPEF Excerpt ({activeSpecimen.designName}/6_final.spef)
                    </div>
                    <pre className="silicon-scroll max-h-72 overflow-auto font-ds-mono text-xs leading-relaxed text-[#E2E8F0]">
                      {parasitics.spefExcerpt}
                    </pre>
                  </div>
                )}
              </div>
            )}
          </LabFrame>
        </section>
      )}

      {/* Section 2: Real ngspice Distributed RC Wire Physics */}
      {page.slug === 'wire-delay' && (
        <section className="mt-8">
          <div className="prose-measure">
            <p className="text-[16px] text-ds-ink-body">
              Not all metal layers are created equal. In SkyWater SKY130, narrow local interconnect (
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">li1</code>) has over{' '}
              <strong className="text-ds-ink">3,900x higher resistance per micron</strong> than thick top-level{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met5</code>, and even{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met1</code> is 65x more resistive than{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">met5</code>. Because a wire&apos;s resistance and capacitance both
              grow with length, the delay of the wire itself grows with the <em>square</em> of its length.
            </p>
            <p className="mt-4 text-[16px] text-ds-ink-body">
              The lab puts each wire behind a 240 ohm driver with a small load at the far end, as on a chip. It
              reports the simulated delay, the time for the far end to reach half the supply, next to the Elmore
              estimate, a hand formula that adds up each resistance times the capacitance beyond it and that
              tools use as a fast first guess. Slew is how long the far-end edge takes to swing from 20% to 80%
              of the supply. Watch which wires follow the square law: on low-resistance layers the driver
              dominates and delay grows gently, while on{' '}
              <code className="rounded-[6px] border border-ds-line bg-ds-sheet px-2 py-0.5 font-ds-mono text-xs font-semibold">li1</code> the wire takes over.
            </p>
          </div>

          <LabFrame
            title="SKY130 Distributed RC Wire Transient Simulator"
            subtitle="Compare near-end vs far-end voltage waveforms across real SKY130 metal layers and wire lengths."
            provenance="Physics Simulation"
            provenanceDetail={`Simulated offline using ${spice?.simulator ?? 'ngspice-36'} on a wire modelled as 10 resistor segments with a capacitor at every joint, using the SKY130 setRC.tcl metal resistance and capacitance per micron (VDD = 1.8 V).`}
          >
            {!spice || !activeRcCase ? (
              <div className="p-8 text-center font-ds-mono text-xs text-ds-muted">
                Loading ngspice RC wire simulations...
              </div>
            ) : (
              <div className="grid grid-cols-1 divide-y-[1.5px] divide-ds-line lg:grid-cols-[360px_1fr] lg:divide-x-[1.5px] lg:divide-y-0">
                <div className="space-y-5 bg-ds-draft p-5">
                  <div>
                    <div className="mb-2 font-ds-mono text-xs font-bold uppercase text-ds-muted">SKY130 Metal Layer</div>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(spice.rcWire.layers).map(([lid, meta]) => (
                        <button
                          key={lid}
                          type="button"
                          onClick={() => setRcLayer(lid)}
                          className={`flex items-center gap-2.5 rounded-[10px] border-[1.5px] px-3 py-2.5 text-left text-xs transition-colors ${
                            rcLayer === lid
                              ? 'border-ds-ink-line bg-ds-mint font-bold text-ds-ink shadow-ds-chip'
                              : 'border-ds-line bg-ds-sheet text-ds-ink hover:border-ds-ink-line'
                          }`}
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-[3px] border border-ds-ink-line"
                            style={{ backgroundColor: meta.color }}
                          />
                          <div>
                            <div className="font-ds-mono font-bold">{lid}</div>
                            <div className="font-ds-mono text-xs text-ds-muted">
                              {meta.rOhmPerUm >= 10
                                ? `${meta.rOhmPerUm.toFixed(0)} Ω/um`
                                : `${meta.rOhmPerUm.toFixed(2)} Ω/um`}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-baseline justify-between text-xs">
                      <span className="font-ds-mono font-bold uppercase text-ds-muted">Wire Length</span>
                      <span className="font-ds-mono font-bold tabular-nums text-ds-mint-deep">
                        {rcLengthUm} um
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {spice.rcWire.lengthsUm.map((len) => (
                        <button
                          key={len}
                          type="button"
                          onClick={() => setRcLengthUm(len)}
                          className={`rounded-[8px] border-[1.5px] py-2 font-ds-mono text-xs font-bold tabular-nums transition-colors ${
                            rcLengthUm === len
                              ? 'border-ds-ink-line bg-ds-ink text-white'
                              : 'border-ds-line bg-ds-sheet text-ds-muted hover:border-ds-ink-line hover:text-ds-ink'
                          }`}
                        >
                          {len}
                        </button>
                      ))}
                    </div>
                  </div>

                  <dl className="divide-y divide-ds-line rounded-[12px] border-[1.5px] border-ds-line bg-ds-sheet px-4 text-xs">
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ds-muted">Total Wire Resistance</dt>
                      <dd className="font-ds-mono font-bold tabular-nums text-ds-ink">
                        {activeRcCase.rWireOhm.toLocaleString()} Ω
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ds-muted">Total Wire Capacitance</dt>
                      <dd className="font-ds-mono font-bold tabular-nums text-ds-ink">
                        {activeRcCase.cWireFf.toFixed(1)} fF
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ds-muted">SPICE 50% Delay (t_pd)</dt>
                      <dd className="font-ds-mono font-bold tabular-nums text-ds-mint-deep">
                        {(activeRcCase.tpdSpiceNs * 1000).toFixed(1)} ps
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ds-muted">Elmore RC Estimate</dt>
                      <dd className="font-ds-mono tabular-nums text-ds-muted">
                        {(activeRcCase.tpdElmoreNs * 1000).toFixed(1)} ps
                      </dd>
                    </div>
                    <div className="flex justify-between py-2.5">
                      <dt className="text-ds-muted">Far-End Slew (20-80%)</dt>
                      <dd className="font-ds-mono font-bold tabular-nums text-ds-amber-deep">
                        {(activeRcCase.slewFarNs * 1000).toFixed(1)} ps
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => setShowSpiceNetlist((v) => !v)}
                    className="ds-btn ds-btn-compact w-full"
                  >
                    {showSpiceNetlist ? 'Hide sample ngspice netlist' : 'View sample ngspice netlist'}
                  </button>
                </div>

                <div className="space-y-6 p-6">
                  <div>
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-ds-muted">
                      <span>
                        Real ngspice transient response (VDD = 1.8 V, 10-segment RC ladder on{' '}
                        <strong className="font-ds-mono text-ds-ink">{rcLayer}</strong>)
                      </span>
                      <div className="flex items-center gap-3 font-ds-mono">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-4 bg-[#64748B]" /> Near end
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-4 bg-ds-mint-deep" /> Far end
                        </span>
                      </div>
                    </div>

                    {(() => {
                      const w = 640;
                      const h = 230;
                      const pl = 48;
                      const pr = 30;
                      const pt = 14;
                      const pb = 30;
                      const maxT = Math.max(0.4, activeRcCase.tStopNs);
                      const toX = (t: number) => pl + (t / maxT) * (w - pl - pr);
                      const toY = (v: number) => pt + (1 - Math.max(0, Math.min(2.0, v)) / 2.0) * (h - pt - pb);
                      const buildPath = (ys: number[]) =>
                        activeRcCase.tNs
                          .map((t, i) => `${i === 0 ? 'M' : 'L'} ${toX(t).toFixed(1)} ${toY(ys[i]).toFixed(1)}`)
                          .join(' ');
                      return (
                        <div className="overflow-x-auto rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft p-3">
                          <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[480px]">
                            {[0, 0.9, 1.8].map((v) => (
                              <g key={v}>
                                <line
                                  x1={pl}
                                  y1={toY(v)}
                                  x2={w - pr}
                                  y2={toY(v)}
                                  stroke={v === 0.9 ? SURFACES.line : SURFACES.grid2d}
                                  strokeDasharray={v === 0.9 ? '4 3' : undefined}
                                />
                                <text
                                  x={pl - 8}
                                  y={toY(v) + 4}
                                  textAnchor="end"
                                  fill={INK.muted}
                                  fontSize="11.5"
                                  fontFamily="JetBrains Mono, monospace"
                                >
                                  {v.toFixed(1)}V
                                </text>
                              </g>
                            ))}
                            {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                              <text
                                key={f}
                                x={toX(maxT * f)}
                                y={h - 6}
                                textAnchor="middle"
                                fill={INK.muted}
                                fontSize="11.5"
                                fontFamily="JetBrains Mono, monospace"
                              >
                                {(maxT * f).toFixed(2)}ns
                              </text>
                            ))}
                            <path d={buildPath(activeRcCase.vNear)} fill="none" stroke="#64748B" strokeWidth="2" />
                            <path d={buildPath(activeRcCase.vFar)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth="2.8" />
                          </svg>
                        </div>
                      );
                    })()}
                  </div>

                  <div>
                    <div className="mb-2.5 text-xs font-semibold text-ds-muted">
                      Propagation delay across wire lengths on <span className="font-ds-mono font-bold text-ds-ink">{rcLayer}</span> (notice non-linear growth on resistive layers)
                    </div>
                    <div className="grid grid-cols-5 items-end gap-2.5 rounded-[14px] border-[1.5px] border-ds-line bg-ds-draft px-4 pb-3.5 pt-5">
                      {(() => {
                        const maxD = Math.max(0.01, ...layerLengthSeries.map((c) => c.tpdSpiceNs));
                        return layerLengthSeries.map((c) => {
                          const pct = Math.max(8, Math.round((c.tpdSpiceNs / maxD) * 100));
                          const active = c.lengthUm === rcLengthUm;
                          return (
                            <button
                              key={c.lengthUm}
                              type="button"
                              onClick={() => setRcLengthUm(c.lengthUm)}
                              className="flex flex-col items-center gap-1.5 text-center"
                            >
                              <span className="font-ds-mono text-xs font-semibold tabular-nums text-ds-muted">
                                {(c.tpdSpiceNs * 1000).toFixed(0)} ps
                              </span>
                              <div className="flex h-20 w-full items-end">
                                <div
                                  className={`w-full rounded-t-[6px] border-[1.5px] border-ds-ink-line transition-all ${
                                    active ? 'bg-ds-mint' : 'bg-ds-sheet hover:bg-ds-mint-tint'
                                  }`}
                                  style={{ height: `${pct}%` }}
                                />
                              </div>
                              <span className="font-ds-mono text-xs font-bold text-ds-ink">{c.lengthUm} um</span>
                            </button>
                          );
                        });
                      })()}
                    </div>
                  </div>

                  {showSpiceNetlist && (
                    <pre className="silicon-scroll max-h-56 overflow-auto rounded-[12px] border-[1.5px] border-ds-ink-line bg-ds-scope-bg p-4 font-ds-mono text-xs leading-relaxed text-[#E2E8F0]">
                      {spice.rcWire.sampleNetlist}
                    </pre>
                  )}
                </div>
              </div>
            )}
          </LabFrame>

          <DeepDive
            title="Why wire delay scales with length squared (Elmore RC model)"
            summary="The analytical formula connecting wire length, sheet resistance, capacitance per micron, and repeater buffering."
          >
            <p>
              Model a uniform wire of length <span className="font-ds-mono font-bold text-ds-ink">L</span> with
              resistance per unit length <span className="font-ds-mono font-bold text-ds-ink">r</span> and
              capacitance per unit length <span className="font-ds-mono font-bold text-ds-ink">c</span>. Both total
              resistance (<span className="font-ds-mono text-ds-ink">R = r * L</span>) and total capacitance (
              <span className="font-ds-mono text-ds-ink">C = c * L</span>) grow linearly with length.
            </p>
            <p>
              In a distributed RC line, charge entering the near end must flow through progressively more resistance
              to reach far-end segments. Integrating downstream capacitance weighted by upstream resistance yields the
              Elmore wire delay{' '}
              <span className="font-ds-mono font-bold text-ds-ink">t_wire = 0.5 * r * c * L^2</span> (about{' '}
              <span className="font-ds-mono text-ds-ink">0.38 * r * c * L^2</span> for the 50% step response in
              SPICE). Cutting a wire into <span className="font-ds-mono text-ds-ink">N</span> equal buffered segments
              turns quadratic <span className="font-ds-mono text-ds-ink">L^2</span> growth back into linear{' '}
              <span className="font-ds-mono text-ds-ink">N * (L/N)^2 = L^2 / N</span> wire delay plus buffer stages.
            </p>
          </DeepDive>

          <IndustryStandards
            intro="Extraction bridges physical layout polygons and electrical signoff using two standard parasitic netlist formats."
            standards={[
              {
                name: 'SPEF',
                format: '.spef (IEEE 1481)',
                role: 'Standard Parasitic Exchange Format',
                contains: (
                  <p>
                    Per-net lumped total capacitance, distributed wire segment resistors (
                    <span className="font-ds-mono text-ds-ink">*RES</span>), ground capacitances, and lateral/vertical
                    coupling capacitors (<span className="font-ds-mono text-ds-ink">*CAP</span>) between neighbor
                    wires across all RC corners (e.g., Cmax, Cmin, RCmax).
                  </p>
                ),
                writtenBy: 'Parasitic RC extraction (signoff extractor)',
                readBy: 'Static timing (STA), signal integrity (crosstalk), dynamic power, electromigration',
              },
              {
                name: 'DSPF',
                format: '.dspf',
                role: 'Detailed Standard Parasitic Format',
                contains: (
                  <p>
                    SPICE-compatible RC netlist preserving exact sub-node coordinates and device pins; used for
                    transistor-level SPICE simulation of analog macros, SRAM bitcells, clock spines, and critical
                    digital paths.
                  </p>
                ),
                writtenBy: 'Transistor-level / signoff RC extraction',
                readBy: 'SPICE circuit simulators and transistor-level timing/reliability checks',
              },
            ]}
            notStandardized="Foundry extraction technology files (.ict, .nxtgrd, QRC techfiles) describing exact dielectric layer thicknesses, etch bias, copper dishing, and 3D field-solver calibration tables are foundry- and vendor-specific."
          />

          <DependsOnThis
            intro="Extraction is not a pass/fail gate itself, yet every electrical signoff domain depends on its accuracy."
            items={[
              {
                consumer: 'Timing (STA) & noise (SI)',
                reads: 'Distributed R, ground C, and neighbor coupling C_c across worst-case RC corners.',
                rerun: 'Any wire move, buffer insertion, or metal-fill update invalidates SPEF and requires re-extraction.',
              },
              {
                consumer: 'Power & electromigration',
                reads: 'Net capacitances (which drive switching power) and wire/via resistances.',
                rerun: 'Re-extraction updates switching power estimates and current density checks.',
              },
            ]}
          />

          <WordsYoullHear
            intro="Parasitic extraction terms you will hear right after routing closes."
            terms={[
              { term: 'SPEF', said: '"spef", "dot spef"', meaning: 'IEEE 1481 text/gzipped standard format carrying extracted R and C networks for every signal net.' },
              { term: 'Coupling capacitance (C_c)', said: '"cross-cap", "lateral cap"', meaning: 'Capacitance directly between two adjacent signal wires rather than to ground; drives crosstalk.' },
              { term: 'RC corner', said: '"Cbest / Cworst / RCworst"', meaning: 'Foundry manufacturing extremes of metal thickness, wire width, and oxide height that maximize C or R*C.' },
              { term: 'Elmore delay', meaning: 'Fast analytical RC delay estimate summing each segment resistance times all downstream capacitance.' },
              { term: 'Field solver', meaning: '3D electromagnetic Maxwell-equation solver used to calibrate fast pattern-matching extractors.' },
              { term: 'Dummy metal fill', said: '"CMP fill"', meaning: 'Floating metal squares added in sparse regions for planar polishing; signoff extraction includes their capacitance.' },
              { term: 'Via resistance', meaning: 'Resistance of the vertical metal plug joining layers; dominates short nets on advanced nodes.' },
              { term: 'DSPF', meaning: 'SPICE-level parasitic netlist format used when simulating critical paths or macros directly in SPICE.' },
            ]}
          />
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
