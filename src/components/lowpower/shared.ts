import type { GatingVariant, LowPowerData } from '../../types/chip';
import { loadLowPower } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const POWER_TOPIC = findTopic('low-power');
export const [GATING_PAGE, DOMAINS_PAGE, CELLS_PAGE, FILES_PAGE] = POWER_TOPIC.pages;

export interface PowerPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useLowPower() {
  return useLoaded<LowPowerData>(loadLowPower, 'Could not load low-power data');
}

export function variant(data: LowPowerData, id: GatingVariant['id']): GatingVariant {
  return data.gating.variants.find((v) => v.id === id) ?? data.gating.variants[0];
}

/** How many times larger a is than b: one decimal below ten, whole numbers above. */
export function times(a: number, b: number): string {
  const r = a / b;
  return r >= 10 ? Math.round(r).toLocaleString('en-US') : r.toFixed(1);
}

export function percent(part: number, whole: number, digits = 0): string {
  return `${((part / whole) * 100).toFixed(digits)}%`;
}

export function mw(value: number, digits = 1): string {
  return `${value.toFixed(digits)} mW`;
}

/** A leakage figure given in nW, written in the unit that keeps it readable. */
export function leakage(nw: number): string {
  if (nw >= 1000) return `${(nw / 1000).toFixed(2)} uW`;
  if (nw >= 10) return `${nw.toFixed(0)} nW`;
  if (nw >= 1) return `${nw.toFixed(2)} nW`;
  return `${(nw * 1000).toFixed(0)} pW`;
}
