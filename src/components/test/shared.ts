import type { ScanDesign, TestData } from '../../types/chip';
import { loadTest } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const TEST_TOPIC = findTopic('test');
export const [WHY_PAGE, SCAN_PAGE, COST_PAGE, FILES_PAGE] = TEST_TOPIC.pages;

export interface TestPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useTest() {
  return useLoaded<TestData>(loadTest, 'Could not load test data');
}

export function scanDesign(data: TestData, id: ScanDesign['id']): ScanDesign {
  return data.designs.find((d) => d.id === id) ?? data.designs[0];
}

/** A share of a whole as a percentage. */
export function share(part: number, whole: number, digits = 1): string {
  return `${((part / whole) * 100).toFixed(digits)}%`;
}

/** How much larger b is than a, as a percentage of a. */
export function growth(a: number, b: number, digits = 0): string {
  return `${((b / a - 1) * 100).toFixed(digits)}%`;
}

export const DL = 'mt-6 max-w-4xl divide-y-[1.5px] divide-ds-line border-y-[1.5px] border-ds-line';
export const DL_ROW = 'grid grid-cols-1 gap-x-8 gap-y-1 py-4 md:grid-cols-[260px_minmax(0,1fr)]';
