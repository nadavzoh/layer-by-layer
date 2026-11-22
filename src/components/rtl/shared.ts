import type { RtlDesignData } from '../../types/chip';
import { loadRtlDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const RTL_TOPIC = findTopic('rtl');
export const [REGISTERS_PAGE, CORE_PAGE, VERILOG_PAGE, CONSTRAINTS_PAGE] = RTL_TOPIC.pages;

export interface RtlPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useRtlDesign() {
  return useLoaded<RtlDesignData>(loadRtlDesign, 'Could not load RTL design data');
}

/** An address or machine word the way engineers write it: 0x08, 0x00208c63. */
export function hex(value: number, digits = 2): string {
  return `0x${value.toString(16).padStart(digits, '0')}`;
}

/** Read a 32-bit pattern as a signed number, so 0xfffffff4 becomes -12. */
export function signed32(value: number): number {
  return value > 0x7fffffff ? value - 0x100000000 : value;
}

export function megahertz(periodNs: number): string {
  return `${Math.round(1000 / periodNs)} MHz`;
}
