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
      .slice(0, 28);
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

  const viewportHeightClass = 'h-[66vh] min-h-[520px] lg:h-[calc(100dvh-250px)] lg:min-h-[520px]';

  return (
    <main className="mx-auto w-full max-w-[1920px] px-4 pb-5 pt-4 sm:px-6">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-ds-display text-2xl font-extrabold leading-tight tracking-tight text-ds-ink sm:text-[28px]">
            Silicon Explorer
          </h1>
          <p className="mt-0.5 text-sm text-ds-muted">
            SkyWater SKY130 standard cells, polysilicon gates, vias, and routed metal stack.
          </p>
        </div>

        <SpecimenPillSwitcher
          specimens={manifest.specimens}
          activeId={activeSpecimen.id}
          onChange={onChangeSpecimen}
        />
      </div>

      {/* Full-viewport Ink-Bordered Inspection Microscope */}
      <div className="overflow-hidden rounded-[18px] border-[1.5px] border-ds-ink-line bg-ds-scope-bg text-[#F8FAFC] shadow-ds-sheet">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-scope-border bg-ds-scope-panel px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex gap-1 rounded-[10px] border border-ds-scope-border bg-ds-scope-bg p-1">
              <button
                type="button"
                onClick={() => setViewMode('2d')}
                className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-2 font-ds-mono text-xs font-bold leading-none transition-colors ${
                  viewMode === '2d'
                    ? 'bg-ds-mint text-ds-ink'
                    : 'text-[#B8C4D8] hover:text-white'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" strokeWidth={2} />
                2D Layout
              </button>
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-2 font-ds-mono text-xs font-bold leading-none transition-colors ${
                  viewMode === '3d'
                    ? 'bg-ds-mint text-ds-ink'
                    : 'text-[#B8C4D8] hover:text-white'
                }`}
              >
                <Box className="h-3.5 w-3.5" strokeWidth={2} />
                3D Metal Stack
              </button>
            </div>

            {viewMode === '2d' && (
              <div className="inline-flex flex-wrap items-center gap-1 rounded-[10px] border border-ds-scope-border bg-ds-scope-bg p-1">
                {STAGE_STEPS.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStageView(st.id)}
                    className={`rounded-[7px] px-3 py-2 font-ds-mono text-xs font-semibold leading-none transition-colors ${
                      stageView === st.id
                        ? 'bg-[#1D283F] text-ds-mint'
                        : 'text-[#B8C4D8] hover:text-white'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden font-ds-mono text-xs tabular-nums text-[#B8C4D8] lg:inline">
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

        <div className="grid grid-cols-1 divide-y divide-ds-scope-border lg:h-[calc(100dvh-250px)] lg:min-h-[520px] lg:grid-cols-[256px_minmax(0,1fr)_272px] lg:divide-x lg:divide-y-0">
          {/* Left Rail: SKY130 Layer Stack + 3D Stack Controls */}
          <aside className="flex min-h-0 flex-col bg-[#0E1420] p-4 lg:h-full">
            {viewMode === '3d' && (
              <div className="mb-4 shrink-0 space-y-3.5 border-b border-ds-scope-border pb-4">
                <div>
                  <div className="flex items-baseline justify-between text-xs">
                    <label htmlFor="explode-slider" className="font-ds-mono font-bold text-[#F8FAFC]">
                      Explode Z-Stack
                    </label>
                    <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-mint">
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
                    <label htmlFor="cutaway-slider" className="font-ds-mono font-bold text-[#F8FAFC]">
                      Cutaway Slice
                    </label>
                    <span className="font-ds-mono text-xs font-bold tabular-nums text-ds-mint">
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

            <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2">
              <span className="font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                SKY130 Layers
              </span>
              <div className="flex gap-1.5 font-ds-mono text-xs">
                <button
                  type="button"
                  onClick={() => applyLayerPreset('all')}
                  className="text-[#B8C4D8] hover:text-white"
                >
                  All
                </button>
                <span className="text-[#4B5D7A]">/</span>
                <button
                  type="button"
                  onClick={() => applyLayerPreset('metals')}
                  className="text-[#B8C4D8] hover:text-white"
                >
                  Metals
                </button>
                <span className="text-[#4B5D7A]">/</span>
                <button
                  type="button"
                  onClick={() => applyLayerPreset('device')}
                  className="text-[#B8C4D8] hover:text-white"
                >
                  Lower
                </button>
              </div>
            </div>

            <div className="silicon-scroll min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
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
                      className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-xs transition-colors ${
                        on
                          ? 'bg-[#172136] text-[#F8FAFC]'
                          : 'text-[#9AA8BE] hover:bg-[#111927]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-[3px]"
                          style={{
                            backgroundColor: layer.color,
                            opacity: on ? 1 : 0.3,
                          }}
                        />
                        <span className="truncate font-ds-mono text-xs font-semibold">{layer.id}</span>
                        <span className="font-ds-mono text-xs text-[#9AA8BE]">
                          {layer.gdsLayer}/{layer.gdsDatatype}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-ds-mono text-xs tabular-nums text-[#B8C4D8]">
                          {layer.zBottomUm.toFixed(1)}um
                        </span>
                        {on ? (
                          <Eye className="h-3.5 w-3.5 text-ds-mint" strokeWidth={1.8} />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5 text-[#8A99B3]" strokeWidth={1.8} />
                        )}
                      </div>
                    </button>
                  );
                })}
            </div>

            {viewMode === '2d' && layout && (
              <div className="mt-3 shrink-0 rounded-[10px] border border-ds-scope-border bg-ds-scope-bg p-3 text-xs leading-relaxed text-[#B8C4D8]">
                {layout.stageStats[stageView].note}
              </div>
            )}
          </aside>

          {/* Center Viewport: Full-Height 2D Canvas or 3D Three.js */}
          <div className="relative min-h-0 min-w-0 bg-ds-scope-bg">
            {!layout ? (
              <div className={`flex items-center justify-center font-ds-mono text-xs text-[#B8C4D8] ${viewportHeightClass}`}>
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
                heightClass={viewportHeightClass}
              />
            ) : (
              <SiliconViewport3D
                modelUrl={activeSpecimen.files.modelGlb}
                layout={layout}
                visibleLayers={visibleLayers}
                explodeAmount={explodeAmount}
                cutawayFraction={cutawayFraction}
                selectedNetId={selectedNet?.id ?? null}
                heightClass={viewportHeightClass}
              />
            )}
          </div>

          {/* Right Rail: Live Net & Cell Inspector */}
          <aside className="flex min-h-0 flex-col bg-[#0E1420] p-4 lg:h-full">
            <div className="mb-3 flex shrink-0 items-center justify-between">
              <span className="font-ds-mono text-xs font-bold uppercase tracking-wider text-[#B8C4D8]">
                {selectedNet ? 'Selected Net' : selectedCell ? 'Selected Cell' : 'Net Inspector'}
              </span>
              {(selectedNet || selectedCell) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNet(null);
                    setSelectedCell(null);
                  }}
                  className="inline-flex items-center gap-1 font-ds-mono text-xs text-[#B8C4D8] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.9} />
                  Clear
                </button>
              )}
            </div>

            {selectedNet ? (
              <div className="shrink-0 space-y-3 rounded-[12px] border border-ds-scope-border bg-[#121B2D] p-3.5 text-xs">
                <div>
                  <div className="break-all font-ds-mono text-sm font-bold text-ds-mint">
                    {selectedNet.name}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <span className="rounded-[6px] border border-ds-scope-border bg-ds-scope-bg px-2.5 py-1 font-ds-mono text-xs text-[#E2E8F0]">
                      {selectedNet.isClock ? 'Clock Net' : selectedNet.isPower ? 'Power Rail' : 'Signal Net'}
                    </span>
                    <span className="rounded-[6px] border border-ds-scope-border bg-ds-scope-bg px-2.5 py-1 font-ds-mono text-xs text-[#E2E8F0]">
                      fanout {selectedNet.fanout}
                    </span>
                  </div>
                </div>

                <dl className="divide-y divide-ds-scope-border border-t border-ds-scope-border pt-2 font-ds-mono text-xs tabular-nums">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Total Cap (SPEF)</dt>
                    <dd className="text-white">{selectedNet.totalCapFf.toFixed(2)} fF</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Coupling Cap</dt>
                    <dd className="text-ds-amber">{selectedNet.couplingCapFf.toFixed(2)} fF</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Wire Resistance</dt>
                    <dd className="text-white">{selectedNet.totalResOhm.toFixed(1)} Ohm</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Metal Layers</dt>
                    <dd className="text-[#E2E8F0]">
                      {selectedNet.layersUsed.join(', ') || 'internal'}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : selectedCell ? (
              <div className="shrink-0 space-y-3 rounded-[12px] border border-ds-scope-border bg-[#121B2D] p-3.5 text-xs">
                <div>
                  <div className="break-all font-ds-mono text-sm font-bold text-white">
                    {selectedCell.name}
                  </div>
                  <div className="mt-1 font-ds-mono text-xs text-ds-sky">
                    {selectedCell.master}
                  </div>
                </div>
                <dl className="divide-y divide-ds-scope-border border-t border-ds-scope-border pt-2 font-ds-mono text-xs tabular-nums">
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Category</dt>
                    <dd className="uppercase text-white">{selectedCell.category}</dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Origin (x, y)</dt>
                    <dd className="text-white">
                      {selectedCell.x.toFixed(2)}, {selectedCell.y.toFixed(2)} um
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Footprint</dt>
                    <dd className="text-white">
                      {selectedCell.w.toFixed(2)} x {selectedCell.h.toFixed(2)} um
                    </dd>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <dt className="text-[#B8C4D8]">Orientation</dt>
                    <dd className="text-white">{selectedCell.orient}</dd>
                  </div>
                </dl>
              </div>
            ) : null}

            <div className="mt-3 flex min-h-0 flex-1 flex-col">
              <div className="relative mb-2.5 shrink-0">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#B8C4D8]"
                  strokeWidth={1.8}
                />
                <input
                  type="search"
                  value={netQuery}
                  onChange={(e) => setNetQuery(e.target.value)}
                  placeholder="Highlight a net by name..."
                  className="w-full rounded-[9px] border border-ds-scope-border bg-ds-scope-bg py-2 pl-9 pr-3 font-ds-mono text-xs text-[#F8FAFC] placeholder:text-[#9AA8BE] focus:border-ds-mint focus:outline-none"
                />
              </div>

              <div className="silicon-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto pr-1">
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
                      className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left font-ds-mono text-xs transition-colors ${
                        active
                          ? 'bg-ds-mint font-bold text-ds-ink'
                          : 'bg-[#111927] text-[#E2E8F0] hover:bg-[#192438]'
                      }`}
                    >
                      <span className="truncate pr-2">
                        {net.isClock ? '[CLK] ' : ''}
                        {net.name}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${
                          active ? 'text-ds-ink-body' : 'text-[#B8C4D8]'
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
