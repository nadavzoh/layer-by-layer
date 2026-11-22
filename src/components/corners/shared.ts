import type {
  CornerId,
  CornerLibrary,
  CornersDesign,
  CornersDesignData,
  TimingReportLine,
  TimingReportPath,
} from '../../types/chip';
import { loadCornersDesign } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';

export const TIMING_TOPIC = findTopic('timing');

function pageOf(slug: string) {
  const page = TIMING_TOPIC.pages.find((p) => p.slug === slug);
  if (!page) throw new Error(`Timing topic has no page ${slug}`);
  return page;
}

export const CORNERS_PAGE = pageOf('corners');
export const VARIATION_PAGE = pageOf('variation');
export const TIMING_FILES_PAGE = pageOf('files');

export interface TimingPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

/** Slow, typical, fast: the order used in every table and drawing. */
export const CORNER_ORDER: CornerId[] = ['ss', 'tt', 'ff'];

export function useCornersDesign() {
  return useLoaded<CornersDesignData>(loadCornersDesign, 'Could not load corner data');
}

export function byId(data: CornersDesignData, id: string): CornersDesign {
  return data.designs.find((d) => d.id === id) ?? data.designs[0];
}

export function corner(data: CornersDesignData, id: CornerId): CornerLibrary {
  return data.corners.find((c) => c.id === id) ?? data.corners[0];
}

export function count(value: number): string {
  return value.toLocaleString('en-US');
}

/** A slack or a delay in ns, with its sign when asked. */
export function ns(value: number, digits = 2, signed = false): string {
  const text = Math.abs(value).toFixed(digits);
  if (value < 0) return `-${text} ns`;
  return `${signed ? '+' : ''}${text} ns`;
}

export function ps(valueNs: number, signed = false): string {
  const v = Math.round(valueNs * 1000);
  return `${signed && v > 0 ? '+' : ''}${v} ps`;
}

/** Operating conditions the way engineers say them: 1.60 V, 100 C. */
export function conditions(c: CornerLibrary): string {
  return `${c.voltage.toFixed(2)} V, ${c.temperatureC} C`;
}

/** Register and port names without the suffix the synthesis tool appends to flip-flops. */
export function shortName(name: string): string {
  return name.split(' ')[0].replace(/\$_.*$/, '');
}

export interface PathParts {
  /** Clock buffers between the clock port and the flip-flop the path starts at */
  launchClock: TimingReportLine[];
  /** When the clock edge reaches that flip-flop, or when the data enters at an input port */
  launchAt: number;
  /** Cells the data passes through, the launching flip-flop first */
  data: TimingReportLine[];
  /** Time of the clock edge the data is checked against */
  captureEdge: number;
  captureClock: TimingReportLine[];
  /** When that edge reaches the capturing flip-flop */
  captureAt: number;
  /** The lines the report adds after the capture clock, such as the setup time */
  adjustments: TimingReportLine[];
  /** What the timer gave back for the clock path shared by launch and capture, as a positive number */
  pessimism: number;
}

function instanceOf(pin: string): string {
  return pin.slice(0, pin.lastIndexOf('/'));
}

export function pathParts(path: TimingReportPath): PathParts {
  const start = path.start.split(' ')[0];
  const cells = path.launch.filter((l) => l.cell);
  const clockPin = cells.findIndex((l) => instanceOf(l.what) === start);
  const fromFlop = clockPin >= 0;
  const launchClock = fromFlop ? cells.slice(0, clockPin) : [];
  const entry = path.launch.find((l) => l.port === 'in');
  const launchAt = fromFlop ? cells[clockPin].time : (entry?.time ?? 0);
  const data = (fromFlop ? cells.slice(clockPin + 1) : cells).filter((l) => l.delay > 0.0005);

  const captureCells = path.capture.filter((l) => l.cell);
  const lastClock = captureCells[captureCells.length - 1];
  const adjustments = path.capture.filter(
    (l) =>
      !l.cell &&
      !l.port &&
      l.delay !== 0 &&
      (l.what.startsWith('library ') || l.what.endsWith('external delay') || l.what.startsWith('clock reconvergence') || l.what.startsWith('clock uncertainty')),
  );
  const ideal = path.capture.find((l) => l.what.startsWith('clock network delay'));
  const pessimism = path.capture.find((l) => l.what.startsWith('clock reconvergence'))?.delay ?? 0;
  return {
    launchClock,
    launchAt,
    data,
    captureEdge: path.capture[0]?.time ?? 0,
    captureClock: captureCells.slice(0, -1),
    captureAt: lastClock ? lastClock.time : (ideal?.time ?? path.capture[0]?.time ?? 0),
    adjustments,
    pessimism: Math.abs(pessimism),
  };
}

/** Clock buffers that both the launch and the capture clock pass through. */
export function sharedBuffers(parts: PathParts): number {
  let n = 0;
  while (n < parts.launchClock.length && n < parts.captureClock.length && parts.launchClock[n].what === parts.captureClock[n].what) n += 1;
  return n;
}
