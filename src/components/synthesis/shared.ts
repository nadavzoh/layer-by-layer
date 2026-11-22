import type { SynthesisDesignData } from '../../types/chip';
import { loadSynthesisDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const SYNTHESIS_TOPIC = findTopic('synthesis');
export const [STAGES_PAGE, MAPPING_PAGE, NETLIST_PAGE] = SYNTHESIS_TOPIC.pages;

export interface SynthesisPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useSynthesisDesign() {
  return useLoaded<SynthesisDesignData>(loadSynthesisDesign, 'Could not load synthesis data');
}

const LIBRARY_PREFIX = 'sky130_fd_sc_hd__';

/** A library cell the way engineers say it: without the library prefix every SKY130 cell shares. */
export function shortCell(type: string): string {
  return type.startsWith(LIBRARY_PREFIX) ? type.slice(LIBRARY_PREFIX.length) : type;
}

export type CellKind = 'word' | 'generic' | 'library';

/** Yosys marks its own generic gates "$_AND_" and its word-level operators "$add". */
export function cellKind(type: string): CellKind {
  if (type.startsWith('$_')) return 'generic';
  if (type.startsWith('$')) return 'word';
  return 'library';
}

export function um2(value: number, digits = 0): string {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
