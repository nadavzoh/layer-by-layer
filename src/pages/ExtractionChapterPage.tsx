import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileCode2 } from 'lucide-react';
import type {
  Layout2DData,
  ManifestData,
  ParasiticNetGraph,
  ParasiticsData,
  SpiceSweepsData,
} from '../types/chip';
import { loadLayout2D, loadParasitics, loadSpiceSweeps } from '../data/loader';
import { DomainDossier } from '../components/DomainDossier';
import { LabFrame } from '../components/LabFrame';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { SiliconViewport2D } from '../components/SiliconViewport2D';
import { CheckYourself, type CheckQuestion } from '../components/CheckYourself';

interface ExtractionChapterPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
  onChapterCompleted: (chapterId: string) => void;
}

const EXTRACTION_QUESTIONS: CheckQuestion[] = [
  {
    id: 'ext-q1',
    prompt:
      'You route a long unbuffered wire on SKY130 metal 1 and double its length from 100 um to 200 um. Roughly how does the wire\'s intrinsic distributed RC propagation delay change?',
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
      'Both wire resistance R and wire capacitance C grow linearly with length L, so their product RC grows proportionally to L squared. That quadratic growth is why routers promote long signals to wider upper metal layers (like met3-met5) and why timing optimization inserts repeater buffers along long nets.',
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
        label: 'Extraction replaces Liberty (.lib) standard-cell models completely.',
      },
    ],
    correctId: 'a',
    explanation:
      'A routed wire does not have a single fixed delay by itself - it is a passive network of resistors and capacitors. Extraction (such as OpenRCX) computes those electrical values into a SPEF file so OpenSTA, signal-integrity analyzers, and power tools can evaluate real silicon behavior.',
  },
];

function SpefRcGraph({ net }: { net: ParasiticNetGraph }) {
  // Clean 4-column schematic layout: Driver -> Steiner Trunk -> Receiver Pins -> Coupled Neighbors
  const layout = useMemo(() => {
    const driver = net.nodes.find((n) => n.kind === 'driver') ?? net.nodes[0];
    const steiners = net.nodes.filter((n) => n.kind === 'steiner' && n.id !== driver?.id).slice(0, 4);
    const allSinks = net.nodes.filter((n) => n.kind === 'sink' && n.id !== driver?.id);
    const sinks = allSinks.slice(0, 5);
    const hiddenSinkCount = Math.max(0, allSinks.length - sinks.length);

    // Deduplicate neighbor nets so each neighbor appears once with summed coupling cap
    const neighborTotals = new Map<string, number>();
    for (const c of net.couplings) {
      neighborTotals.set(c.neighborNet, (neighborTotals.get(c.neighborNet) ?? 0) + c.capFf);
    }
    const topNeighbors = Array.from(neighborTotals.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([neighborNet, capFf]) => ({ neighborNet, capFf }));

    const w = 640;
    const h = 370;
    const pos = new Map<string, { x: number; y: number }>();

    if (driver) pos.set(driver.id, { x: 64, y: h * 0.5 });

    const steinerList = steiners.length > 0 ? steiners : [];
    steinerList.forEach((n, idx) => {
      const y = 66 + ((idx + 0.5) / steinerList.length) * (h - 132);
      pos.set(n.id, { x: 205, y });
    });

    const sinkX = steinerList.length > 0 ? 355 : 270;
    sinks.forEach((n, idx) => {
      const y = 52 + ((idx + 0.5) / Math.max(1, sinks.length)) * (h - 116);
      pos.set(n.id, { x: sinkX, y });
    });

    // Compute clean trunk resistors (either actual direct SPEF edges or averaged trunk branches)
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
          const parent = steinerList[idx % steinerList.length];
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
    return clean.length > 15 ? `${clean.slice(0, 13)}..` : clean;
  };

  return (
    <div className="flex flex-col">
      <div className="overflow-x-auto bg-[#FAF9F6] p-3">
        <svg
          viewBox={`0 0 ${layout.w} ${layout.h}`}
          className="block w-full min-w-[520px]"
          role="img"
          aria-label={`SPEF RC parasitic network graph for net ${net.netName}`}
        >
          {/* Subtle column headers */}
          <text x={64} y={20} textAnchor="middle" fill="#757C8A" fontSize="9" fontFamily="JetBrains Mono">
            DRIVER
          </text>
          <text x={205} y={20} textAnchor="middle" fill="#757C8A" fontSize="9" fontFamily="JetBrains Mono">
            WIRE RC TRUNK
          </text>
          <text x={layout.sinkX} y={20} textAnchor="middle" fill="#757C8A" fontSize="9" fontFamily="JetBrains Mono">
            RECEIVER PINS
          </text>
          <text x={560} y={20} textAnchor="middle" fill="#B45309" fontSize="9" fontFamily="JetBrains Mono">
            COUPLED NEIGHBORS
          </text>

          {/* Resistor edges */}
          {layout.edges.map((e, idx) => {
            const p1 = layout.pos.get(e.from);
            const p2 = layout.pos.get(e.to);
            if (!p1 || !p2) return null;
            const mx = p1.x + (p2.x - p1.x) * 0.5;
            const my = p1.y + (p2.y - p1.y) * 0.5;
            return (
              <g key={`r-${idx}`}>
                <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#64748B" strokeWidth="1.5" />
                <rect
                  x={mx - 20}
                  y={my - 8}
                  width={40}
                  height={16}
                  rx={3}
                  fill="#FFFFFF"
                  stroke="#CBD5E1"
                  strokeWidth="1"
                />
                <text
                  x={mx}
                  y={my + 3}
                  textAnchor="middle"
                  fill="#17191C"
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {e.resOhm >= 10 ? `${e.resOhm.toFixed(0)}Ω` : `${e.resOhm.toFixed(1)}Ω`}
                </text>
              </g>
            );
          })}

          {/* Coupling capacitors to named neighbor nets in dedicated right lane */}
          {layout.topNeighbors.map((c, idx) => {
            const anchorId = layout.anchorIds[idx % Math.max(1, layout.anchorIds.length)];
            const p = anchorId ? layout.pos.get(anchorId) : { x: layout.sinkX, y: 180 };
            if (!p) return null;
            const tx = 502;
            const ty = 64 + idx * 72;
            const capX = 446;
            const capY = ty;
            return (
              <g key={`cc-${idx}`}>
                <path
                  d={`M ${layout.sinkX + 12} ${p.y} C ${layout.sinkX + 52} ${p.y}, ${capX - 38} ${capY}, ${tx} ${ty}`}
                  fill="none"
                  stroke="#D97706"
                  strokeWidth="1.25"
                  strokeDasharray="4 3"
                />
                <rect
                  x={capX - 24}
                  y={capY - 8}
                  width={48}
                  height={16}
                  rx={3}
                  fill="#FFFBEB"
                  stroke="#F59E0B"
                  strokeWidth="1"
                />
                <text
                  x={capX}
                  y={capY + 3}
                  textAnchor="middle"
                  fill="#92400E"
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {c.capFf.toFixed(2)}fF
                </text>
                <rect
                  x={tx}
                  y={ty - 12}
                  width={122}
                  height={24}
                  rx={4}
                  fill="#FEF3C7"
                  stroke="#D97706"
                  strokeWidth="1"
                />
                <text
                  x={tx + 61}
                  y={ty + 3.5}
                  textAnchor="middle"
                  fill="#78350F"
                  fontSize="8.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {c.neighborNet.length > 16 ? `${c.neighborNet.slice(0, 14)}..` : c.neighborNet}
                </text>
              </g>
            );
          })}

          {/* Nodes + ground cap drop */}
          {layout.visibleNodes.map((n) => {
            const p = layout.pos.get(n.id)!;
            const fill =
              n.kind === 'driver' ? '#FEF3C7' : n.kind === 'sink' ? '#ECFDF3' : '#EDF2FF';
            const stroke =
              n.kind === 'driver' ? '#D97706' : n.kind === 'sink' ? '#15803D' : '#1D5BFF';
            return (
              <g key={n.id}>
                {n.groundCapFf > 0.01 && (
                  <g>
                    <line x1={p.x} y1={p.y + 10} x2={p.x} y2={p.y + 18} stroke="#64748B" strokeWidth="1.1" />
                    <line x1={p.x - 5} y1={p.y + 18} x2={p.x + 5} y2={p.y + 18} stroke="#64748B" strokeWidth="1.2" />
                    <line x1={p.x - 5} y1={p.y + 22} x2={p.x + 5} y2={p.y + 22} stroke="#64748B" strokeWidth="1.2" />
                    <text
                      x={p.x + 9}
                      y={p.y + 23}
                      fill="#525866"
                      fontSize="7.8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {n.groundCapFf.toFixed(2)}fF
                    </text>
                  </g>
                )}

                <circle cx={p.x} cy={p.y} r={10} fill={fill} stroke={stroke} strokeWidth="1.8" />
                <text
                  x={p.x}
                  y={p.y + 3}
                  textAnchor="middle"
                  fill="#17191C"
                  fontSize="8"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {n.kind === 'driver' ? 'D' : n.kind === 'sink' ? 'S' : '•'}
                </text>
                <text
                  x={p.x}
                  y={p.y - 14}
                  textAnchor="middle"
                  fill="#17191C"
                  fontSize="8.2"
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
              fill="#525866"
              fontSize="9"
              fontFamily="JetBrains Mono"
            >
              + {layout.hiddenSinkCount} additional fanout receiver pin
              {layout.hiddenSinkCount > 1 ? 's' : ''}
            </text>
          )}
        </svg>
      </div>

      {/* Legend strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE7DF] bg-white px-4 py-2.5 text-[11.5px] text-[#525866]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#D97706] bg-[#FEF3C7]" />
            Driver (D)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#1D5BFF] bg-[#EDF2FF]" />
            Steiner wire node
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-[#15803D] bg-[#ECFDF3]" />
            Receiver pin (S)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs border border-[#D97706] bg-[#FEF3C7]" />
            Coupling cap to neighbor net
          </span>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-[#17191C]">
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
  onChapterCompleted,
}: ExtractionChapterPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [parasitics, setParasitics] = useState<ParasiticsData | null>(null);
  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [spice, setSpice] = useState<SpiceSweepsData | null>(null);
  const [selectedNetIdx, setSelectedNetIdx] = useState(0);
  const [showRawSpef, setShowRawSpef] = useState(false);

  // ngspice RC wire lab state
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

  return (
    <article className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6">
      <div className="mb-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>Back to Lifecycle Map</span>
        </Link>
      </div>

      <header className="max-w-3xl">
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#17191C] sm:text-[42px] sm:leading-[1.14]">
          Parasitic Extraction
        </h1>
        <p className="prose-measure mt-4 text-[17px] leading-[1.68] text-[#525866]">
          In a Verilog schematic, a wire is an ideal zero-delay connection. On real silicon, a wire is a
          microscopic strip of metal suspended in silicon dioxide only hundreds of nanometers from neighboring
          wires. Parasitic Extraction converts those drawn shapes into an electrical network of resistances
          and capacitances (SPEF) that feeds timing, noise, power, and reliability signoff.
        </p>
      </header>

      <DomainDossier
        question="What unintended electrical resistance (R), capacitance to ground (C_gnd), and coupling capacitance to neighbor nets (C_c) did our physical layout create?"
        flowPosition="The modeling bridge immediately after Detailed Routing (and after metal fill), translating physical geometry into electrical networks for Timing, Noise, Power, and Reliability signoff."
        inputsOutputs={{
          inputs: [
            'Routed DEF (.def) or Merged GDSII (.gds)',
            'Process Extraction Rules (rcx_patterns.rules / techfile)',
            'Technology LEF (.lef) metal stack heights',
          ],
          outputs: [
            'Standard Parasitic Exchange Format (.spef)',
            'Coupled Distributed RC Networks per Net',
          ],
        }}
        tools={{
          category: 'Parasitic RC Extractor (2.5D / 3D Field Solver)',
          openSource: 'OpenRCX (embedded in OpenROAD), Magic',
          commercialExamples: 'StarRC (Synopsys), Quantus (Cadence)',
        }}
        realResults="An IEEE 1481 SPEF file listing every routed net's total capacitance, internal wire segments as discrete resistors (*RES), ground capacitances (*CAP), and lateral/vertical coupling capacitances to adjacent nets."
      />

      {/* Section 1: Synced Layout & SPEF RC Graph */}
      <section className="mt-14 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            From Routed Metal Polygons to an RC Graph
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            OpenRCX walks every routed net segment by segment. Long narrow runs on lower metal layers produce
            higher series resistance; proximity to the silicon substrate or planes above and below produces{' '}
            <strong className="text-[#17191C]">ground capacitance</strong>; and parallel neighboring wires on the
            same metal layer produce <strong className="text-[#17191C]">coupling capacitance</strong>. Select any
            real net below to see its physical copper trace on the left alongside its extracted SPEF electrical
            graph on the right.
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
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">
              Loading OpenRCX parasitic networks...
            </div>
          ) : (
            <div>
              {/* Specimen extraction summary + net selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE7DF] bg-[#FAF9F6] px-5 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-[#525866]">
                    <span>Inspect extracted net:</span>
                    <select
                      value={selectedNetIdx}
                      onChange={(e) => setSelectedNetIdx(Number(e.target.value))}
                      className="max-w-[300px] rounded border border-[#DFDCD4] bg-white px-2.5 py-1 font-mono text-xs text-[#17191C]"
                    >
                      {parasitics.featuredNets.map((n, idx) => (
                        <option key={n.netName} value={idx}>
                          {n.netName} ({n.totalCapFf.toFixed(1)} fF, {n.totalResOhm.toFixed(0)} Ω)
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="font-mono text-[11.5px] tabular-nums text-[#525866]">
                    Chip coupling share:{' '}
                    <strong className="text-[#17191C]">{parasitics.totalCouplingRatioPct}%</strong> |
                    Median cap: <strong className="text-[#17191C]">{parasitics.medianCapFf} fF</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowRawSpef((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded border border-[#DFDCD4] bg-white px-2.5 py-1 text-xs font-medium text-[#17191C] hover:border-[#9CA3AF]"
                >
                  <FileCode2 className="h-3.5 w-3.5 text-[#525866]" strokeWidth={1.7} />
                  <span>{showRawSpef ? 'Hide SPEF Snippet' : 'Inspect Raw SPEF'}</span>
                </button>
              </div>

              {/* Split View: 2D Layout Highlight <-> SPEF RC Network Graph */}
              <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
                <div className="bg-[#0B0F17]">
                  <div className="border-b border-[#1E293B] bg-[#0F1521] px-4 py-2 font-mono text-[11px] text-[#94A3B8]">
                    Physical Layout: highlighting{' '}
                    <span className="text-[#38BDF8]">{featuredNet?.netName}</span> (scroll over canvas to zoom)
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
                    heightClass="h-[390px]"
                  />
                </div>

                <div className="flex flex-col justify-between bg-white">
                  <div className="border-b border-[#EAE7DF] bg-[#FAF9F6] px-4 py-2 font-mono text-[11px] text-[#525866]">
                    Extracted RC Pi-Tree ({featuredNet?.nodes.length ?? 0} nodes,{' '}
                    {featuredNet?.resistors.length ?? 0} resistors, {featuredNet?.couplings.length ?? 0}{' '}
                    neighbor couplings)
                  </div>
                  {featuredNet && <SpefRcGraph net={featuredNet} />}
                </div>
              </div>

              {showRawSpef && (
                <div className="border-t border-[#EAE7DF] bg-[#0B0F17] p-4">
                  <div className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[#94A3B8]">
                    Unmodified OpenRCX IEEE 1481 SPEF Excerpt ({activeSpecimen.designName}/6_final.spef)
                  </div>
                  <pre className="silicon-scroll max-h-72 overflow-auto font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                    {parasitics.spefExcerpt}
                  </pre>
                </div>
              )}
            </div>
          )}
        </LabFrame>
      </section>

      {/* Section 2: Real ngspice Distributed RC Wire Physics */}
      <section className="mt-16 scroll-mt-20">
        <div className="prose-measure">
          <h2 className="font-serif text-[28px] font-semibold text-[#17191C]">
            Why Metal Layer & Wire Length Matter: Quadratic RC Delay
          </h2>
          <p className="mt-3 text-[16px] text-[#525866]">
            Not all metal layers are created equal. In SkyWater SKY130, narrow local interconnect (
            <span className="font-mono text-[14px]">li1</span>) has over{' '}
            <strong className="text-[#17191C]">3,900x higher resistance per micron</strong> than thick top-level{' '}
            <span className="font-mono text-[14px]">met5</span>, and even{' '}
            <span className="font-mono text-[14px]">met1</span> is 65x more resistive than{' '}
            <span className="font-mono text-[14px]">met5</span>. Because a wire's resistance and capacitance both
            grow with length, its intrinsic delay grows with the <em>square</em> of its length.
          </p>
        </div>

        <LabFrame
          title="SKY130 Distributed RC Wire Transient Simulator"
          subtitle="Compare near-end vs far-end voltage waveforms across real SKY130 metal layers and wire lengths."
          provenance="Physics Simulation"
          provenanceDetail={`Simulated offline using ${spice?.simulator ?? 'ngspice-36'} on a 10-segment distributed RC pi-ladder using exact SKY130 setRC.tcl metal resistance and capacitance per micron (VDD = 1.8 V).`}
        >
          {!spice || !activeRcCase ? (
            <div className="p-8 text-center font-mono text-xs text-[#757C8A]">
              Loading ngspice RC wire simulations...
            </div>
          ) : (
            <div className="grid grid-cols-1 divide-y divide-[#EAE7DF] lg:grid-cols-[340px_1fr] lg:divide-x lg:divide-y-0">
              {/* Controls */}
              <div className="space-y-5 bg-[#FAF9F6] p-5">
                <div>
                  <div className="mb-2 text-[13px] font-medium text-[#17191C]">SKY130 Metal Layer</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {Object.entries(spice.rcWire.layers).map(([lid, meta]) => (
                      <button
                        key={lid}
                        type="button"
                        onClick={() => setRcLayer(lid)}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-left text-xs transition-colors ${
                          rcLayer === lid
                            ? 'border-[#1D5BFF] bg-[#EDF2FF] font-medium text-[#1D5BFF]'
                            : 'border-[#DFDCD4] bg-white text-[#17191C] hover:border-[#9CA3AF]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-xs"
                          style={{ backgroundColor: meta.color }}
                        />
                        <div>
                          <div className="font-mono font-semibold">{lid}</div>
                          <div className="font-mono text-[10px] text-[#525866]">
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
                  <div className="mb-2 flex items-baseline justify-between text-[13px]">
                    <span className="font-medium text-[#17191C]">Wire Length</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#1D5BFF]">
                      {rcLengthUm} um
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {spice.rcWire.lengthsUm.map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => setRcLengthUm(len)}
                        className={`rounded border py-1.5 font-mono text-[11.5px] tabular-nums transition-colors ${
                          rcLengthUm === len
                            ? 'border-[#1D5BFF] bg-[#1D5BFF] font-medium text-white'
                            : 'border-[#DFDCD4] bg-white text-[#525866] hover:text-[#17191C]'
                        }`}
                      >
                        {len}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Extracted wire stats */}
                <dl className="divide-y divide-[#E5E2DC] rounded-md border border-[#E5E2DC] bg-white px-3.5 text-xs">
                  <div className="flex justify-between py-2">
                    <dt className="text-[#525866]">Total Wire Resistance</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[#17191C]">
                      {activeRcCase.rWireOhm.toLocaleString()} Ω
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#525866]">Total Wire Capacitance</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[#17191C]">
                      {activeRcCase.cWireFf.toFixed(1)} fF
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#525866]">SPICE 50% Delay (t_pd)</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[#1D5BFF]">
                      {(activeRcCase.tpdSpiceNs * 1000).toFixed(1)} ps
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#525866]">Elmore RC Estimate</dt>
                    <dd className="font-mono tabular-nums text-[#525866]">
                      {(activeRcCase.tpdElmoreNs * 1000).toFixed(1)} ps
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-[#525866]">Far-End Slew (20-80%)</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[#B45309]">
                      {(activeRcCase.slewFarNs * 1000).toFixed(1)} ps
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => setShowSpiceNetlist((v) => !v)}
                  className="text-xs font-medium text-[#1D5BFF] hover:underline"
                >
                  {showSpiceNetlist ? 'Hide sample ngspice netlist' : 'View sample ngspice netlist'}
                </button>
              </div>

              {/* Right: Waveform Plot + Quadratic Length Scaling Chart */}
              <div className="space-y-6 p-5">
                <div>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525866]">
                    <span>
                      Real ngspice transient response (VDD = 1.8 V, 10-segment RC pi-ladder on{' '}
                      <strong className="font-mono text-[#17191C]">{rcLayer}</strong>)
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-4 bg-[#94A3B8]" /> Near end (driver output)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-4 bg-[#1D5BFF]" /> Far end (receiver input)
                      </span>
                    </div>
                  </div>

                  {(() => {
                    const w = 640;
                    const h = 220;
                    const pl = 44;
                    const pr = 16;
                    const pt = 14;
                    const pb = 28;
                    const maxT = Math.max(0.4, activeRcCase.tStopNs);
                    const toX = (t: number) => pl + (t / maxT) * (w - pl - pr);
                    const toY = (v: number) => pt + (1 - Math.max(0, Math.min(2.0, v)) / 2.0) * (h - pt - pb);
                    const buildPath = (ys: number[]) =>
                      activeRcCase.tNs
                        .map((t, i) => `${i === 0 ? 'M' : 'L'} ${toX(t).toFixed(1)} ${toY(ys[i]).toFixed(1)}`)
                        .join(' ');
                    return (
                      <div className="overflow-x-auto rounded-md border border-[#E5E2DC] bg-white p-2">
                        <svg viewBox={`0 0 ${w} ${h}`} className="block w-full min-w-[480px]">
                          {[0, 0.9, 1.8].map((v) => (
                            <g key={v}>
                              <line
                                x1={pl}
                                y1={toY(v)}
                                x2={w - pr}
                                y2={toY(v)}
                                stroke={v === 0.9 ? '#CBD5E1' : '#EFECE6'}
                                strokeDasharray={v === 0.9 ? '4 3' : undefined}
                              />
                              <text
                                x={pl - 6}
                                y={toY(v) + 3.5}
                                textAnchor="end"
                                fill="#757C8A"
                                fontSize="9.5"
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
                              fill="#757C8A"
                              fontSize="9.5"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {(maxT * f).toFixed(2)}ns
                            </text>
                          ))}
                          <path d={buildPath(activeRcCase.vNear)} fill="none" stroke="#94A3B8" strokeWidth="1.8" />
                          <path d={buildPath(activeRcCase.vFar)} fill="none" stroke="#1D5BFF" strokeWidth="2.4" />
                        </svg>
                      </div>
                    );
                  })()}
                </div>

                {/* Quadratic Delay vs Length bar strip */}
                <div>
                  <div className="mb-2 text-xs font-medium text-[#525866]">
                    Propagation delay across wire lengths on <span className="font-mono text-[#17191C]">{rcLayer}</span> (notice non-linear growth on resistive layers)
                  </div>
                  <div className="grid grid-cols-5 items-end gap-2 rounded-md border border-[#E5E2DC] bg-[#FAF9F6] px-4 pb-3 pt-4">
                    {(() => {
                      const maxD = Math.max(0.01, ...layerLengthSeries.map((c) => c.tpdSpiceNs));
                      return layerLengthSeries.map((c) => {
                        const pct = Math.max(6, Math.round((c.tpdSpiceNs / maxD) * 100));
                        const active = c.lengthUm === rcLengthUm;
                        return (
                          <button
                            key={c.lengthUm}
                            type="button"
                            onClick={() => setRcLengthUm(c.lengthUm)}
                            className="flex flex-col items-center gap-1 text-center"
                          >
                            <span className="font-mono text-[10.5px] tabular-nums text-[#525866]">
                              {(c.tpdSpiceNs * 1000).toFixed(0)} ps
                            </span>
                            <div className="flex h-20 w-full items-end">
                              <div
                                className={`w-full rounded-t transition-all ${
                                  active ? 'bg-[#1D5BFF]' : 'bg-[#CBD5E1] hover:bg-[#94A3B8]'
                                }`}
                                style={{ height: `${pct}%` }}
                              />
                            </div>
                            <span className="font-mono text-[10.5px] text-[#17191C]">{c.lengthUm} um</span>
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>

                {showSpiceNetlist && (
                  <pre className="silicon-scroll max-h-52 overflow-auto rounded-md bg-[#0B0F17] p-3.5 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
                    {spice.rcWire.sampleNetlist}
                  </pre>
                )}
              </div>
            </div>
          )}
        </LabFrame>
      </section>

      <CheckYourself
        chapterId="extraction"
        questions={EXTRACTION_QUESTIONS}
        onChapterCompleted={onChapterCompleted}
      />

      <div className="mt-10 flex items-center justify-between border-t border-[#E5E2DC] pt-6">
        <Link
          to="/chapter/timing"
          className="inline-flex items-center gap-1.5 text-sm text-[#525866] hover:text-[#17191C]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.7} />
          <span>Previous: Timing (STA)</span>
        </Link>
        <Link
          to="/chapter/noise"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D5BFF] hover:underline"
        >
          <span>Next: Noise Verification (Crosstalk)</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.7} />
        </Link>
      </div>
    </article>
  );
}
