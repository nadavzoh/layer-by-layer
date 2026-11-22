import type { RoutingDesign, RoutingDesignData, RoutingGridLayer } from '../../types/chip';
import { loadRoutingDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const ROUTING_TOPIC = findTopic('routing');
export const [GLOBAL_PAGE, DETAILED_PAGE, FILES_PAGE] = ROUTING_TOPIC.pages;

export interface RoutingPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useRoutingDesign() {
  return useLoaded<RoutingDesignData>(loadRoutingDesign, 'Could not load routing data');
}

export function byId(data: RoutingDesignData, id: string): RoutingDesign {
  return data.designs.find((d) => d.id === id) ?? data.designs[0];
}

export function count(value: number): string {
  return value.toLocaleString('en-US');
}

export function um(value: number, digits = 1): string {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} um`;
}

export function pct(value: number, digits = 0): string {
  return `${value.toFixed(digits)}%`;
}

/**
 * The tiles of one layer that have a next tile along the layer's direction.
 * The database stores, for each tile, the tracks that cross into the next one,
 * so the last column of a horizontal layer and the top row of a vertical one hold nothing.
 */
export function crossings(design: RoutingDesign, layer: RoutingGridLayer): { index: number; capacity: number; usage: number }[] {
  const cols = design.grid.xs.length;
  const rows = design.grid.ys.length;
  const out = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (layer.direction === 'horizontal' ? x === cols - 1 : y === rows - 1) continue;
      const index = y * cols + x;
      out.push({ index, capacity: layer.capacity[index], usage: layer.usage[index] });
    }
  }
  return out;
}

export function layerStats(design: RoutingDesign, layer: RoutingGridLayer) {
  const tiles = crossings(design, layer);
  const capacity = tiles.reduce((s, t) => s + t.capacity, 0);
  const usage = tiles.reduce((s, t) => s + t.usage, 0);
  return {
    tiles: tiles.length,
    takenPct: (100 * usage) / capacity,
    full: tiles.filter((t) => t.usage >= t.capacity).length,
    over: tiles.filter((t) => t.usage > t.capacity).length,
    fullestPct: Math.max(...tiles.map((t) => (100 * t.usage) / t.capacity)),
  };
}
