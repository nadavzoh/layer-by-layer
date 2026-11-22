import type { PlacementDesignData } from '../../types/chip';
import { loadPlacementDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const PLACEMENT_TOPIC = findTopic('placement');
export const [SPREADING_PAGE, REPAIR_PAGE, LOGS_PAGE] = PLACEMENT_TOPIC.pages;

export interface PlacementPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function usePlacementDesign() {
  return useLoaded<PlacementDesignData>(loadPlacementDesign, 'Could not load placement data');
}

export function count(value: number): string {
  return value.toLocaleString('en-US');
}

/** A length or area with thousands separators and a fixed number of decimals. */
export function fixed(value: number, digits = 0): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A slack in nanoseconds, with its sign always shown. */
export function slack(ns: number): string {
  return `${ns >= 0 ? '+' : '-'}${Math.abs(ns).toFixed(2)} ns`;
}
