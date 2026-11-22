import type { ProcessGcd, ProcessId, ProcessInfo, ProcessesData } from '../../types/chip';
import { loadProcesses } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const PROCESS_TOPIC = findTopic('modern-processes');
export const [FINS_PAGE, SCALING_PAGE, RULES_PAGE, TECH_FILE_PAGE] = PROCESS_TOPIC.pages;

export interface ProcessPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useProcesses() {
  return useLoaded<ProcessesData>(loadProcesses, 'Could not load process data');
}

export function processInfo(data: ProcessesData, id: ProcessId): ProcessInfo {
  return data.processes.find((p) => p.id === id) ?? data.processes[0];
}

export function gcdOn(data: ProcessesData, id: ProcessId): ProcessGcd {
  return data.gcd.find((g) => g.process === id) ?? data.gcd[0];
}

/** How many times larger a is than b: one decimal below ten, whole numbers above. */
export function times(a: number, b: number): string {
  const r = a / b;
  return r >= 10 ? Math.round(r).toLocaleString('en-US') : r.toFixed(1);
}

/** A length given in nm, written in nm below a micron and in um above. */
export function length(nm: number): string {
  return nm >= 1000 ? `${(nm / 1000).toFixed(nm >= 10000 ? 0 : 1)} um` : `${Math.round(nm)} nm`;
}

/** A clock period in ns, written in ps below a nanosecond. */
export function period(ns: number): string {
  return ns < 1 ? `${Math.round(ns * 1000)} ps` : `${ns.toFixed(2)} ns`;
}

export function frequency(mhz: number): string {
  return mhz >= 1000 ? `${(mhz / 1000).toFixed(2)} GHz` : `${Math.round(mhz)} MHz`;
}
