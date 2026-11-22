import { useEffect, useState } from 'react';
import type { CellLibraryData, GateSweepsData, LibertyArc } from '../../types/chip';
import { loadCellLibrary, loadGateSweeps } from '../../data/loader';
import { findTopic } from '../../data/course';

export const GATES_TOPIC = findTopic('gates');
export const [PAIRS_PAGE, FLOP_PAGE, WINDOW_PAGE, CELL_PAGE, FILES_PAGE] = GATES_TOPIC.pages;

export interface GatesPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

function useLoaded<T>(load: () => Promise<T>, failure: string): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    load()
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : failure);
      });
    return () => {
      cancelled = true;
    };
  }, [load, failure]);
  return { data, error };
}

export function useGateSweeps() {
  return useLoaded<GateSweepsData>(loadGateSweeps, 'Could not load gate simulation data');
}

export function useCellLibrary() {
  return useLoaded<CellLibraryData>(loadCellLibrary, 'Could not load cell library data');
}

export function simulatorName(sweeps: GateSweepsData): string {
  return sweeps.simulator.split(':')[0].trim();
}

/** Strip the library prefix: sky130_fd_sc_hd__nand2_1 becomes nand2_1. */
export function shortCell(name: string): string {
  return name.replace(/^sky130_fd_sc_hd__/, '');
}

/** Small currents in picoamps, with enough digits to tell 0.017 from 4.4. */
export function formatPa(pa: number): string {
  if (pa >= 100) return pa.toFixed(0);
  if (pa >= 10) return pa.toFixed(1);
  if (pa >= 1) return pa.toFixed(2);
  return pa.toPrecision(2);
}

/** Linear interpolation along one row of a Liberty table, the way a timing tool reads it. */
export function interpolateRow(axis: readonly number[], row: readonly number[], x: number): number {
  let i = 0;
  while (i < axis.length - 2 && x > axis[i + 1]) i += 1;
  const t = (x - axis[i]) / (axis[i + 1] - axis[i]);
  return row[i] + (row[i + 1] - row[i]) * t;
}

/** Index of the Liberty input-slew grid point closest to the wanted slew. */
export function nearestSlewIndex(arc: LibertyArc, slewNs: number): number {
  let best = 0;
  arc.slewNs.forEach((s, i) => {
    if (Math.abs(s - slewNs) < Math.abs(arc.slewNs[best] - slewNs)) best = i;
  });
  return best;
}
