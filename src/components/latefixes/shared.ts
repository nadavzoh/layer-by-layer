import type { LateFixCell, LateFixesData } from '../../types/chip';
import { loadLateFixes } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const LATE_FIXES_TOPIC = findTopic('late-fixes');
export const [CHANGE_PAGE, REPAIR_PAGE, RERUNS_PAGE] = LATE_FIXES_TOPIC.pages;

export interface LateFixesPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useLateFixes() {
  return useLoaded<LateFixesData>(loadLateFixes, 'Could not load late fix data');
}

export function um(value: number, digits = 2): string {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} um`;
}

/** Width of a cell outline in um. */
export function widthOf(box: readonly number[]): number {
  return Math.round((box[2] - box[0]) * 100) / 100;
}

/** The cells of the layout a change list names, in the order of the list. */
export function swappedCells(data: LateFixesData): LateFixCell[] {
  return data.change.list.flatMap((c) => data.layout.cells.filter((cell) => cell.name === c.instance));
}

/** Instances the slowest path passes through, the flip-flops at both ends included. */
export function pathInstances(data: LateFixesData): string[] {
  const names = data.before.path.launch
    .filter((l) => l.cell && !l.cell.startsWith('clkbuf'))
    .map((l) => l.what.slice(0, l.what.lastIndexOf('/')).replace(/\$_.*$/, ''));
  return [...new Set(names)];
}
