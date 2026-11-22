import type { ClockTreeDesignData } from '../../types/chip';
import { loadClockTreeDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const CLOCK_TREE_TOPIC = findTopic('clock-tree');
export const [TREE_PAGE, SKEW_PAGE, REPORTS_PAGE] = CLOCK_TREE_TOPIC.pages;

export interface ClockTreePageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useClockTreeDesign() {
  return useLoaded<ClockTreeDesignData>(loadClockTreeDesign, 'Could not load clock tree data');
}

export function count(value: number): string {
  return value.toLocaleString('en-US');
}

/** A capacitance in femtofarads, with thousands separators. */
export function ff(value: number, digits = 1): string {
  return `${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} fF`;
}

/** A time given in nanoseconds, written in picoseconds. Clock skew is small enough that nanoseconds hide it. */
export function ps(ns: number, digits = 0): string {
  return `${(ns * 1000).toFixed(digits)} ps`;
}

export function ns(value: number, digits = 3): string {
  return `${value.toFixed(digits)} ns`;
}
