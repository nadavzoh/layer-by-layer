import type { HierarchyData } from '../../types/chip';
import { loadHierarchy } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const HIERARCHY_TOPIC = findTopic('hierarchy');
export const [BLOCKS_PAGE, MACROS_PAGE, BUDGETS_PAGE, HANDOFFS_PAGE] = HIERARCHY_TOPIC.pages;

export interface HierarchyPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useHierarchy() {
  return useLoaded<HierarchyData>(loadHierarchy, 'Could not load block data');
}

/** A file size the way a directory listing shows it. */
export function fileSize(bytes: number): string {
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(bytes >= 1e7 ? 0 : 1)} MB`;
  if (bytes >= 1e3) return `${Math.round(bytes / 1e3)} kB`;
  return `${bytes} bytes`;
}

/** An area given in um2, written in mm2. */
export function mm2(um2: number, digits = 2): string {
  return `${(um2 / 1e6).toFixed(digits)} mm2`;
}

export function um(value: number, digits = 1): string {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} um`;
}

/** Seconds as people say them: 25 s, 16 min. */
export function duration(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} s`;
  return `${Math.round(seconds / 60)} min`;
}

/** How many times larger a is than b, to one decimal below ten. */
export function times(a: number, b: number): string {
  const r = a / b;
  return r >= 10 ? Math.round(r).toLocaleString('en-US') : r.toFixed(1);
}
