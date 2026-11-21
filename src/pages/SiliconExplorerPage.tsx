import { useEffect, useMemo, useState } from 'react';
import { Box, Grid2x2, Eye, EyeOff, Search, X } from 'lucide-react';
import type { Layout2DData, LayoutCell, LayoutNetMeta, ManifestData } from '../types/chip';
import { loadLayout2D } from '../data/loader';
import { SpecimenPillSwitcher } from '../components/SpecimenPillSwitcher';
import { ProvenanceBadge } from '../components/ProvenanceBadge';
import { SiliconViewport2D, type PhysicalStageView } from '../components/SiliconViewport2D';
import { SiliconViewport3D } from '../components/SiliconViewport3D';

interface SiliconExplorerPageProps {
  manifest: ManifestData;
  activeSpecimenId: string;
  onChangeSpecimen: (id: string) => void;
}

const STAGE_STEPS: { id: PhysicalStageView; label: string }[] = [
  { id: 'floorplan', label: '1. Floorplan' },
  { id: 'place', label: '2. Place' },
  { id: 'cts', label: '3. Clock Tree' },
  { id: 'route', label: '4. Route' },
];

export function SiliconExplorerPage({
  manifest,
  activeSpecimenId,
  onChangeSpecimen,
}: SiliconExplorerPageProps) {
  const activeSpecimen =
    manifest.specimens.find((s) => s.id === activeSpecimenId) ?? manifest.specimens[0];

  const [layout, setLayout] = useState<Layout2DData | null>(null);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('3d');
  const [stageView, setStageView] = useState<PhysicalStageView>('route');
  const [visibleLayers, setVisibleLayers] = useState<Record<string, boolean>>({});
  const [explodeAmount, setExplodeAmount] = useState<number>(0.38);
  const [cutawayFraction, setCutawayFraction] = useState<number>(1.0);
  const [selectedNet, setSelectedNet] = useState<LayoutNetMeta | null>(null);
  const [selectedCell, setSelectedCell] = useState<LayoutCell | null>(null);
  const [netQuery, setNetQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    setSelectedNet(null);
    setSelectedCell(null);
    loadLayout2D(activeSpecimen.id).then((data) => {
      if (cancelled) return;
      setLayout(data);
      const vis: Record<string, boolean> = {};
      for (const l of data.layers) {
        // Default on for all signal/device metals; hide tiny dense mcon on large designs for visual clarity
        vis[l.id] = !(l.id === 'mcon' && data.cells.length > 100);
      }
      setVisibleLayers(vis);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSpecimen.id]);

  const topNets = useMemo(() => {
    if (!layout) return [];
    const q = netQuery.trim().toLowerCase();
    const list = layout.nets.filter((n) => !n.isPower && (!q || n.name.toLowerCase().includes(q)));
    return [...list]
      .sort((a, b) => Number(b.isClock) - Number(a.isClock) || b.totalCapFf - a.totalCapFf)
      .slice(0, 14);
  }, [layout, netQuery]);

  const applyLayerPreset = (preset: 'all' | 'metals' | 'device') => {
    if (!layout) return;
    const next: Record<string, boolean> = {};
    for (const l of layout.layers) {
      if (preset === 'all') next[l.id] = true;
      else if (preset === 'metals') next[l.id] = l.id.startsWith('met') || l.id.startsWith('via');
      else next[l.id] = l.id === 'poly' || l.id === 'mcon' || l.id === 'li1' || l.id === 'met1';
    }
    setVisibleLayers(next);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#17191C] sm:text-4xl">
            Silicon Explorer
          </h1>
          <p className="mt-1.5 text-[15px] text-[#525866]">
            Inspect real SkyWater SKY130 standard cells, polysilicon gates, vias, and routed metal layers
            across our three specimens - in crisp 2D layout view or extruded 3D stack view.
          </p>
        </div>

        <SpecimenPillSwitcher
          specimens={manifest.specimens}
          activeId={activeSpecimen.id}
          onChange={onChangeSpecimen}
        />
      </div>

      {/* Main Dark Silicon Workbench Container */}
      <div className="overflow-hidden rounded-lg border border-[#253047] bg-[#0B0F17] text-[#E2E8F0] shadow-[0_14px_40px_rgba(9,13,22,0.28)]">
        {/* Workbench Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] bg-[#0F1521] px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* 2D / 3D Mode Switch */}
            <div className="inline-flex rounded-md border border-[#263148] bg-[#0B0F17] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                  viewMode === '2d' ? 'bg-[#1D5BFF] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                2D Layout
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors ${
                  viewMode === '3d' ? 'bg-[#1D5BFF] text-white' : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                <Box className="h-3.5 w-3.5" strokeWidth={1.7} />
                3D Metal Stack
              </button>
            </div>

            {/* Flow Stage Stepper (active in 2D mode) */}
            {viewMode === '2d' && (
              <div className="inline-flex flex-wrap items-center rounded-md border border-[#263148] bg-[#0B0F17] p-0.5">
                {STAGE_STEPS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStageView(st.id)}
                    className={`rounded px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      stageView === st.id
                        ? 'bg-[#1E293B] text-[#38BDF8]'
                        : 'text-[#94A3B8] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[11.5px] tabular-nums text-[#94A3B8] lg:inline">
              {activeSpecimen.metrics.dieWidthUm.toFixed(1)} x {activeSpecimen.metrics.dieHeightUm.toFixed(1)} um |{' '}
              {activeSpecimen.metrics.cellCount.toLocaleString()} cells |{' '}
              {activeSpecimen.metrics.netCount.toLocaleString()} nets
            </span>
            <ProvenanceBadge
              kind="Flow Output"
              detail={`Real SKY130 geometry baked from ${activeSpecimen.designName}'s 6_final.def, 6_final.gds (gdstk), and 6_final.spef (OpenRCX). 3D Z-axis height is exaggerated modestly for stack clarity.`}
              dark
            />
          </div>
        </div>

        {/* Workbench 3-Column Body */}
        <div className="grid grid-cols-1 divide-y divide-[#1E293B] lg:grid-cols-[248px_1fr_276px] lg:divide-x lg:divide-y-0">
          {/* Left Rail: SKY130 Layer Stack + 3D Stack Controls */}
          <aside className="flex flex-col justify-between bg-[#0E1420] p-4">
            <div>
              {viewMode === '3d' && (
                <div className="mb-5 space-y-4 border-b border-[#1E293B] pb-4">
                  <div>
                    <div className="flex items-baseline justify-between text-xs">
                      <label htmlFor="explode-slider" className="font-medium text-[#E2E8F0]">
                        Explode Z-Stack
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-[#38BDF8]">
                        {Math.round(explodeAmount * 100)}%
                      </span>
                    </div>
                    <input
                      id="explode-slider"
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      value={explodeAmount}
                      onChange={(e) => setExplodeAmount(parseFloat(e.target.value))}
                      className="silicon-slider mt-2 w-full"
                    />
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between text-xs">
                      <label htmlFor="cutaway-slider" className="font-medium text-[#E2E8F0]">
                        Cutaway Slice
                      </label>
                      <span className="font-mono text-[11px] tabular-nums text-[#38BDF8]">
                        {Math.round(cutawayFraction * 100)}%
                      </span>
                    </div>
                    <input
                      id="cutaway-slider"
                      type="range"
                      min={0.12}
                      max={1}
                      step={0.02}
                      value={cutawayFraction}
                      onChange={(e) => setCutawayFraction(parseFloat(e.target.value))}
                      className="silicon-slider mt-2 w-full"
                    />
                  </div>
                </div>
              )}

              <div className="mb-2.5 flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  SKY130 Layer Stack
                </span>
                <div className="flex gap-1.5 font-mono text-[10px]">
                  <button
                    type="button"
                    onClick={() => applyLayerPreset('all')}
                    className="text-[#94A3B8] hover:text-white"
                  >
                    All
                  </button>
                  <span className="text-[#334155]">/</span>
                  <button
                    type="button"
                    onClick={() => applyLayerPreset('metals')}
                    className="text-[#94A3B8] hover:text-white"
                  >
                    Metals
                  </button>
                  <span className="text-[#334155]">/</span>
                  <button
                    type="button"
                    onClick={() => applyLayerPreset('device')}
                    className="text-[#94A3B8] hover:text-white"
                  >
                    Lower
                  </button>
                </div>
              </div>

              {/* Layers listed top-down (met5 at top -> poly at bottom, matching real physical stack) */}
              <div className="silicon-scroll max-h-[430px] space-y-0.5 overflow-y-auto pr-1">
                {layout &&
                  [...layout.layers].reverse().map((layer) => {
                    const on = visibleLayers[layer.id] !== false;
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() =>
                          setVisibleLayers((prev) => ({ ...prev, [layer.id]: !on }))
                        }
                        className={`flex w-full items-center justify-between rounded px-2 py-1 text-left text-xs transition-colors ${
                          on ? 'bg-[#151F32] text-[#F1F5F9]' : 'text-[#64748B] hover:bg-[#111927]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-xs"
                            style={{
                              backgroundColor: layer.color,
                              opacity: on ? 1 : 0.25,
                            }}
                          />
                          <span className="truncate font-mono text-[11.5px]">{layer.id}</span>
                          <span className="font-mono text-[10px] text-[#64748B]">
                            {layer.gdsLayer}/{layer.gdsDatatype}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] tabular-nums text-[#64748B]">
                            {layer.zBottomUm.toFixed(1)}um
                          </span>
                          {on ? (
                            <Eye className="h-3 w-3 text-[#94A3B8]" strokeWidth={1.7} />
                          ) : (
                            <EyeOff className="h-3 w-3 text-[#475569]" strokeWidth={1.7} />
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {viewMode === '2d' && layout && (
              <div className="mt-4 rounded border border-[#1E293B] bg-[#0B0F17] p-2.5 text-[11.5px] leading-relaxed text-[#94A3B8]">
                {layout.stageStats[stageView].note}
              </div>
            )}
          </aside>

          {/* Center Viewport: 2D Canvas or 3D Three.js */}
          <div className="relative min-w-0 bg-[#0B0F17]">
            {!layout ? (
              <div className="flex h-[580px] items-center justify-center font-mono text-xs text-[#94A3B8]">
                Loading SKY130 silicon geometry...
              </div>
            ) : viewMode === '2d' ? (
              <SiliconViewport2D
                layout={layout}
                visibleLayers={visibleLayers}
                stageView={stageView}
                selectedNetId={selectedNet?.id ?? null}
                selectedCellId={selectedCell?.id ?? null}
                onSelectNet={setSelectedNet}
                onSelectCell={setSelectedCell}
                heightClass="h-[580px]"
              />
            ) : (
              <SiliconViewport3D
                modelUrl={activeSpecimen.files.modelGlb}
                layout={layout}
                visibleLayers={visibleLayers}
                explodeAmount={explodeAmount}
                cutawayFraction={cutawayFraction}
                selectedNetId={selectedNet?.id ?? null}
                heightClass="h-[580px]"
              />
            )}
          </div>

          {/* Right Rail: Live Net & Cell Inspector */}
          <aside className="flex flex-col bg-[#0E1420] p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                {selectedNet ? 'Selected Net' : selectedCell ? 'Selected Standard Cell' : 'Net Inspector'}
              </span>
              {(selectedNet || selectedCell) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNet(null);
                    setSelectedCell(null);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-[#94A3B8] hover:text-white"
                >
                  <X className="h-3 w-3" strokeWidth={1.7} />
                  Clear
                </button>
              )}
            </div>

            {selectedNet ? (
              <div className="space-y-3 rounded-md border border-[#253450] bg-[#121B2D] p-3.5 text-xs">
                <div>
                  <div className="break-all font-mono text-sm font-semibold text-[#38BDF8]">
                    {selectedNet.name}
                  </div>
                  <div className="mt-1 flex gap-1.5">
                    <span className="rounded bg-[#1E293B] px-1.5 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                      {selectedNet.isClock ? 'Clock Net' : selectedNet.isPower ? 'Power Rail' : 'Signal Net'}
                    </span>
                    <span className="rounded bg-[#1E293B] px-1.5 py-0.5 font-mono text-[10px] text-[#CBD5E1]">
                      fanout {selectedNet.fanout}
                    </span>
                  </div>
                </div>

                <dl className="divide-y divide-[#1E293B] border-t border-[#1E293B] pt-2 font-mono text-[11.5px] tabular-nums">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Total Cap (SPEF)</dt>
                    <dd className="text-white">{selectedNet.totalCapFf.toFixed(2)} fF</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Coupling Cap</dt>
                    <dd className="text-[#FACC15]">{selectedNet.couplingCapFf.toFixed(2)} fF</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Wire Resistance</dt>
                    <dd className="text-white">{selectedNet.totalResOhm.toFixed(1)} Ohm</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Metal Layers</dt>
                    <dd className="text-[#CBD5E1]">
                      {selectedNet.layersUsed.join(', ') || 'internal'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : selectedCell ? (
              <div className="space-y-3 rounded-md border border-[#253450] bg-[#121B2D] p-3.5 text-xs">
                <div>
                  <div className="break-all font-mono text-sm font-semibold text-white">
                    {selectedCell.name}
                  </div>
                  <div className="mt-0.5 font-mono text-[11.5px] text-[#38BDF8]">
                    {selectedCell.master}
                  </div>
                </div>
                <dl className="divide-y divide-[#1E293B] border-t border-[#1E293B] pt-2 font-mono text-[11.5px] tabular-nums">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Category</dt>
                    <dd className="uppercase text-white">{selectedCell.category}</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Origin (x, y)</dt>
                    <dd className="text-white">
                      {selectedCell.x.toFixed(2)}, {selectedCell.y.toFixed(2)} um
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Footprint</dt>
                    <dd className="text-white">
                      {selectedCell.w.toFixed(2)} x {selectedCell.h.toFixed(2)} um
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#94A3B8]">Orientation</dt>
                    <dd className="text-white">{selectedCell.orient}</dd>
                  </div>
                </dl>
              </div>
            ) : null}

            {/* Searchable Featured Nets list to highlight in both 2D and 3D */}
            <div className="mt-4 flex flex-1 flex-col min-h-0">
              <div className="relative mb-2.5">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#64748B]"
                  strokeWidth={1.6}
                />
                <input
                  type="search"
                  value={netQuery}
                  onChange={(e) => setNetQuery(e.target.value)}
                  placeholder="Highlight a net by name..."
                  className="w-full rounded border border-[#263148] bg-[#0B0F17] py-1.5 pl-8 pr-2.5 font-mono text-[11.5px] text-[#E2E8F0] placeholder:text-[#64748B] focus:border-[#38BDF8] focus:outline-none"
                />
              </div>

              <div className="silicon-scroll max-h-[320px] space-y-1 overflow-y-auto pr-1">
                {topNets.map((net) => {
                  const active = selectedNet?.id === net.id;
                  return (
                    <button
                      key={net.id}
                      type="button"
                      onClick={() => {
                        setSelectedCell(null);
                        setSelectedNet(active ? null : net);
                      }}
                      className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                        active
                          ? 'bg-[#1D5BFF] text-white'
                          : 'bg-[#111927] text-[#CBD5E1] hover:bg-[#192438]'
                      }`}
                    >
                      <span className="truncate pr-2">
                        {net.isClock ? '[CLK] ' : ''}
                        {net.name}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          active ? 'text-[#DBEAFE]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {net.totalCapFf.toFixed(1)} fF
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
