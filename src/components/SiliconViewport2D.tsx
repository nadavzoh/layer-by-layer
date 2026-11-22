import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut, Maximize2, Crosshair } from 'lucide-react';
import type { Layout2DData, LayoutCell, LayoutNetMeta, TimingPath } from '../types/chip';

export type PhysicalStageView = 'floorplan' | 'place' | 'cts' | 'route';

interface SiliconViewport2DProps {
  layout: Layout2DData;
  visibleLayers: Record<string, boolean>;
  stageView: PhysicalStageView;
  selectedNetId: number | null;
  selectedCellId: number | null;
  onSelectNet: (net: LayoutNetMeta | null) => void;
  onSelectCell: (cell: LayoutCell | null) => void;
  highlightPath?: TimingPath | null;
  heightClass?: string;
}

const CELL_COLORS: Record<LayoutCell['category'], { fill: string; stroke: string }> = {
  ff: { fill: 'rgba(56, 189, 248, 0.24)', stroke: 'rgba(56, 189, 248, 0.72)' },
  clock: { fill: 'rgba(250, 204, 21, 0.28)', stroke: 'rgba(250, 204, 21, 0.88)' },
  comb: { fill: 'rgba(148, 163, 184, 0.14)', stroke: 'rgba(148, 163, 184, 0.36)' },
  buffer: { fill: 'rgba(167, 139, 250, 0.22)', stroke: 'rgba(167, 139, 250, 0.65)' },
  tap_decap: { fill: 'rgba(51, 65, 85, 0.10)', stroke: 'rgba(51, 65, 85, 0.25)' },
};

export function SiliconViewport2D({
  layout,
  visibleLayers,
  stageView,
  selectedNetId,
  selectedCellId,
  onSelectNet,
  onSelectCell,
  highlightPath = null,
  heightClass = 'h-[540px]',
}: SiliconViewport2DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [size, setSize] = useState({ w: 800, h: 540 });
  const [cam, setCam] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [hoverUm, setHoverUm] = useState<{ x: number; y: number } | null>(null);
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startY: number; panX: number; panY: number }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    panX: 0,
    panY: 0,
  });

  // Reset camera when switching specimen
  useEffect(() => {
    setCam({ zoom: 1, panX: 0, panY: 0 });
  }, [layout.specimenId]);

  // Measure container
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 10 && height > 10) {
          setSize({ w: Math.floor(width), h: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const netLookup = useMemo(() => {
    const m = new Map<number, LayoutNetMeta>();
    for (const n of layout.nets) m.set(n.id, n);
    return m;
  }, [layout.nets]);

  const clockNetIds = useMemo(() => {
    const s = new Set<number>();
    for (const n of layout.nets) if (n.isClock) s.add(n.id);
    return s;
  }, [layout.nets]);

  const powerNetIds = useMemo(() => {
    const s = new Set<number>();
    for (const n of layout.nets) if (n.isPower) s.add(n.id);
    return s;
  }, [layout.nets]);

  // Coordinate transform: chip um -> canvas CSS px
  const getTransform = useCallback(() => {
    const [dx0, dy0, dx1, dy1] = layout.dieBox;
    const dieW = Math.max(1, dx1 - dx0);
    const dieH = Math.max(1, dy1 - dy0);
    const pad = 28;
    const baseScale = Math.min((size.w - pad * 2) / dieW, (size.h - pad * 2) / dieH);
    const scale = baseScale * cam.zoom;
    const offsetX = size.w * 0.5 - ((dx0 + dx1) * 0.5) * scale + cam.panX;
    const offsetY = size.h * 0.5 + ((dy0 + dy1) * 0.5) * scale + cam.panY;
    return { scale, offsetX, offsetY };
  }, [cam, layout.dieBox, size.h, size.w]);

  // Draw canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(size.w * dpr);
    canvas.height = Math.floor(size.h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Deep obsidian substrate background
    ctx.fillStyle = '#0B0F17';
    ctx.fillRect(0, 0, size.w, size.h);

    const { scale, offsetX, offsetY } = getTransform();
    const toX = (ux: number) => offsetX + ux * scale;
    const toY = (uy: number) => offsetY - uy * scale;

    const [dx0, dy0, dx1, dy1] = layout.dieBox;
    const [cx0, cy0, cx1, cy1] = layout.coreBox;

    // 2. Subtle micron coordinate grid
    const dieSpan = Math.max(dx1 - dx0, dy1 - dy0);
    const rawStep = dieSpan / (10 * cam.zoom);
    const niceSteps = [1, 2, 5, 10, 20, 50, 100, 200];
    const gridStep = niceSteps.find((s) => s >= rawStep) ?? 200;

    ctx.strokeStyle = '#141D2E';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.floor(dx0 / gridStep) * gridStep; gx <= dx1 + gridStep; gx += gridStep) {
      const px = Math.round(toX(gx)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, size.h);
    }
    for (let gy = Math.floor(dy0 / gridStep) * gridStep; gy <= dy1 + gridStep; gy += gridStep) {
      const py = Math.round(toY(gy)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(size.w, py);
    }
    ctx.stroke();

    // 3. Die & Core outlines
    const rx0 = toX(dx0);
    const ry1 = toY(dy1);
    const rw = (dx1 - dx0) * scale;
    const rh = (dy1 - dy0) * scale;
    ctx.fillStyle = '#0E1523';
    ctx.fillRect(rx0, ry1, rw, rh);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(rx0, ry1, rw, rh);

    // Core boundary dashed hairline
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#2B3B58';
    ctx.lineWidth = 1;
    ctx.strokeRect(toX(cx0), toY(cy1), (cx1 - cx0) * scale, (cy1 - cy0) * scale);
    ctx.restore();

    // Floorplan standard-cell rows subtle striations
    if (stageView === 'floorplan' || stageView === 'place') {
      const rowH = 2.72;
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      for (let ry = cy0; ry <= cy1 + 0.01; ry += rowH) {
        const py = toY(ry);
        ctx.moveTo(toX(cx0), py);
        ctx.lineTo(toX(cx1), py);
      }
      ctx.stroke();
    }

    // 4. Placed standard cells (visible in Place, CTS, Route)
    const showCells = stageView !== 'floorplan';
    const hasNetFocus = selectedNetId !== null;
    if (showCells) {
      for (const cell of layout.cells) {
        if (stageView === 'place' && cell.category === 'clock') continue;
        const x = toX(cell.x);
        const y = toY(cell.y + cell.h);
        const w = Math.max(1, cell.w * scale);
        const h = Math.max(1, cell.h * scale);

        const isSelected = cell.id === selectedCellId;
        const style = CELL_COLORS[cell.category];
        ctx.fillStyle = isSelected
          ? 'rgba(56, 189, 248, 0.45)'
          : stageView === 'cts' && cell.category !== 'clock' && cell.category !== 'ff'
            ? 'rgba(71, 85, 105, 0.09)'
            : hasNetFocus
              ? 'rgba(71, 85, 105, 0.08)'
              : style.fill;
        ctx.fillRect(x, y, w, h);

        if (w >= 4 || isSelected) {
          ctx.strokeStyle = isSelected ? '#F8FAFC' : style.stroke;
          ctx.lineWidth = isSelected ? 1.8 : 0.8;
          ctx.strokeRect(x, y, w, h);
        }

        // Cell labels when zoomed in cleanly (Micro-Circuit or zoomed Reference Block)
        if (w >= 34 && h >= 18) {
          ctx.fillStyle = isSelected ? '#FFFFFF' : '#CBD5E1';
          ctx.font = '500 9.5px "JetBrains Mono", monospace';
          ctx.fillText(cell.shortMaster.slice(0, 10), x + 3, y + h - 4);
        }
      }
    }

    // 5. Metal, Device, and Via rectangles in physical bottom-up order
    const highlightRects: { x: number; y: number; w: number; h: number; color: string }[] = [];

    for (const layer of layout.layers) {
      if (!visibleLayers[layer.id]) continue;
      const rects = layout.rectsByLayer[layer.id];
      if (!rects || rects.length === 0) continue;

      // Filter visibility by stageView
      if (stageView === 'place') continue;
      if (stageView === 'floorplan' && !layer.id.startsWith('met')) continue;

      const baseAlpha =
        stageView === 'cts'
          ? 0.22
          : hasNetFocus || highlightPath
            ? 0.22
            : layer.kind === 'via'
              ? 0.78
              : layer.id === 'poly'
                ? 0.55
                : 0.82;

      ctx.fillStyle = layer.color;
      ctx.globalAlpha = baseAlpha;

      for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        const netId = r[4];

        if (stageView === 'floorplan' && !powerNetIds.has(netId)) continue;
        if (stageView === 'cts' && !clockNetIds.has(netId) && !powerNetIds.has(netId)) continue;

        const x = toX(r[0]);
        const y = toY(r[3]);
        const w = Math.max(0.9, (r[2] - r[0]) * scale);
        const h = Math.max(0.9, (r[3] - r[1]) * scale);

        if (selectedNetId !== null && netId === selectedNetId) {
          highlightRects.push({ x, y, w, h, color: layer.color });
          continue;
        }
        if (stageView === 'cts' && clockNetIds.has(netId)) {
          highlightRects.push({ x, y, w, h, color: '#FACC15' });
          continue;
        }
        ctx.fillRect(x, y, w, h);
      }
    }

    ctx.globalAlpha = 1;

    // 6. Luminous selected net or CTS clock tree pass
    if (highlightRects.length > 0) {
      ctx.save();
      ctx.shadowColor = '#38BDF8';
      ctx.shadowBlur = 8;
      for (const hr of highlightRects) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(hr.x - 0.6, hr.y - 0.6, hr.w + 1.2, hr.h + 1.2);
        ctx.fillStyle = hr.color;
        ctx.fillRect(hr.x, hr.y, hr.w, hr.h);
      }
      ctx.restore();
    }

    // 7. I/O Pins around die perimeter
    for (const pin of layout.pins) {
      const px = toX(pin.x);
      const py = toY(pin.y);
      ctx.fillStyle = pin.direction === 'INPUT' ? '#38BDF8' : '#34D399';
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
      if (layout.pins.length <= 28 && cam.zoom >= 0.85) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        const nearLeft = pin.x < (dx0 + dx1) * 0.25;
        const nearRight = pin.x > (dx0 + dx1) * 0.75;
        ctx.textAlign = nearLeft ? 'right' : nearRight ? 'left' : 'center';
        const lx = nearLeft ? px - 6 : nearRight ? px + 6 : px;
        const ly = pin.y > (dy0 + dy1) * 0.75 ? py - 6 : py + 12;
        ctx.fillText(pin.name, lx, ly);
      }
    }
    ctx.textAlign = 'left';

    // 8. Optional spatial Timing Path overlay (used in Timing chapter!)
    if (highlightPath) {
      const pts = highlightPath.stages
        .filter((s) => typeof s.xUm === 'number' && typeof s.yUm === 'number')
        .map((s) => ({
          x: toX(s.xUm!),
          y: toY(s.yUm!),
          stage: s,
        }));

      if (pts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = highlightPath.slackNs < 0 ? '#FB7185' : '#38BDF8';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = highlightPath.slackNs < 0 ? '#FB7185' : '#38BDF8';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.stroke();

        // Waypoints
        ctx.shadowBlur = 0;
        pts.forEach((p, idx) => {
          const isEndpoint = p.stage.kind === 'launch_ff' || p.stage.kind === 'capture_ff';
          ctx.beginPath();
          ctx.arc(p.x, p.y, isEndpoint ? 6.5 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle =
            p.stage.kind === 'launch_ff'
              ? '#FACC15'
              : p.stage.kind === 'capture_ff'
                ? '#34D399'
                : p.stage.kind === 'clock'
                  ? '#A78BFA'
                  : '#38BDF8';
          ctx.fill();
          ctx.strokeStyle = '#0B0F17';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(idx + 1), p.x, p.y - 9);
        });
        ctx.restore();
      }
    }

    // 9. Bottom-left micrometer scale bar
    const barUm = gridStep;
    const barPx = barUm * scale;
    if (barPx >= 24 && barPx <= 220) {
      const bx = 18;
      const by = size.h - 20;
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx, by - 4);
      ctx.lineTo(bx, by);
      ctx.lineTo(bx + barPx, by);
      ctx.lineTo(bx + barPx, by - 4);
      ctx.stroke();
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(`${barUm} um`, bx + barPx + 8, by + 1);
    }
  }, [
    cam.zoom,
    clockNetIds,
    getTransform,
    highlightPath,
    layout,
    powerNetIds,
    selectedCellId,
    selectedNetId,
    size.h,
    size.w,
    stageView,
    visibleLayers,
  ]);

  // Hit testing on click
  const handlePick = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const { scale, offsetX, offsetY } = getTransform();
    const ux = (px - offsetX) / scale;
    const uy = (offsetY - py) / scale;
    const tol = Math.max(0.35, 6 / scale);

    // 1. Check top-down visible routed nets first (if in route/cts)
    if (stageView === 'route' || stageView === 'cts') {
      for (let i = layout.layers.length - 1; i >= 0; i--) {
        const layer = layout.layers[i];
        if (!visibleLayers[layer.id] || !layer.id.startsWith('met')) continue;
        const rects = layout.rectsByLayer[layer.id] ?? [];
        for (let j = rects.length - 1; j >= 0; j--) {
          const r = rects[j];
          if (r[4] < 0) continue;
          if (stageView === 'cts' && !clockNetIds.has(r[4])) continue;
          if (ux >= r[0] - tol && ux <= r[2] + tol && uy >= r[1] - tol && uy <= r[3] + tol) {
            const net = netLookup.get(r[4]) ?? null;
            if (net) {
              onSelectCell(null);
              onSelectNet(net);
              return;
            }
          }
        }
      }
    }

    // 2. Otherwise check standard cells
    if (stageView !== 'floorplan') {
      for (const cell of layout.cells) {
        if (ux >= cell.x && ux <= cell.x + cell.w && uy >= cell.y && uy <= cell.y + cell.h) {
          onSelectNet(null);
          onSelectCell(cell);
          return;
        }
      }
    }

    onSelectNet(null);
    onSelectCell(null);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      panX: cam.panX,
      panY: cam.panY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const { scale, offsetX, offsetY } = getTransform();
      setHoverUm({
        x: (e.clientX - rect.left - offsetX) / scale,
        y: (offsetY - (e.clientY - rect.top)) / scale,
      });
    }
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
      dragRef.current.moved = true;
    }
    setCam((prev) => ({
      ...prev,
      panX: dragRef.current.panX + dx,
      panY: dragRef.current.panY + dy,
    }));
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag) {
      handlePick(e.clientX, e.clientY);
    }
  };

  // Native non-passive wheel listener so zooming over the 2D canvas never scrolls the surrounding page
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setCam((prev) => {
        const nextZoom = Math.min(18, Math.max(0.6, prev.zoom * factor));
        const ratio = nextZoom / prev.zoom;
        const cx = size.w * 0.5;
        const cy = size.h * 0.5;
        return {
          zoom: nextZoom,
          panX: (prev.panX + cx - mx) * ratio - (cx - mx),
          panY: (prev.panY + cy - my) * ratio - (cy - my),
        };
      });
    };
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onNativeWheel);
  }, [size.h, size.w]);

  return (
    <div ref={containerRef} className={`relative w-full overflow-hidden bg-[#0B0F17] ${heightClass}`}>
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current.active = false;
          setHoverUm(null);
        }}
        className="block h-full w-full cursor-crosshair overscroll-contain"
        aria-label={`Interactive 2D SKY130 layout for ${layout.specimenId}`}
      />

      {/* Floating dark HUD: zoom controls */}
      <div className="absolute right-3 top-3 flex items-center gap-1 rounded-[10px] border border-ds-scope-border bg-ds-scope-panel/95 p-1 backdrop-blur-xs">
        <button
          type="button"
          title="Zoom in"
          onClick={() => setCam((c) => ({ ...c, zoom: Math.min(18, c.zoom * 1.35) }))}
          className="rounded-[7px] p-2 text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          title="Zoom out"
          onClick={() => setCam((c) => ({ ...c, zoom: Math.max(0.6, c.zoom / 1.35) }))}
          className="rounded-[7px] p-2 text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <ZoomOut className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
        <button
          type="button"
          title="Reset view"
          onClick={() => setCam({ zoom: 1, panX: 0, panY: 0 })}
          className="rounded-[7px] p-2 text-[#E2E8F0] hover:bg-[#1E293B] hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.9} />
        </button>
      </div>

      {/* Bottom-right live micrometer coordinates */}
      <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-2 rounded-[9px] border border-ds-scope-border bg-ds-scope-panel/92 px-3 py-2 font-ds-mono text-xs tabular-nums text-[#E2E8F0]">
        <Crosshair className="h-3.5 w-3.5 text-ds-mint" strokeWidth={1.8} />
        {hoverUm ? (
          <span>
            x {hoverUm.x.toFixed(1)} um, y {hoverUm.y.toFixed(1)} um
          </span>
        ) : (
          <span>Drag to pan, scroll to zoom, click wire or cell</span>
        )}
      </div>
    </div>
  );
}
