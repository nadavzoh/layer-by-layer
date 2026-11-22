import type { FloorplanDesignData } from '../../types/chip';
import { loadFloorplanDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const FLOORPLAN_TOPIC = findTopic('floorplan');
export const [PLAN_PAGE, GRID_PAGE, DEF_PAGE] = FLOORPLAN_TOPIC.pages;

export interface FloorplanPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useFloorplanDesign() {
  return useLoaded<FloorplanDesignData>(loadFloorplanDesign, 'Could not load floorplan data');
}

/** A length in micrometres, with as many decimals as the size calls for. */
export function um(value: number, digits = 1): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function count(value: number): string {
  return value.toLocaleString('en-US');
}
