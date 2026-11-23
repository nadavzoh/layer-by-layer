import type { StreamStats, TapeoutData } from '../../types/chip';
import { loadTapeout } from '../../data/loader';
import { findTopic } from '../../data/course';
import { useLoaded } from '../course/useLoaded';
import { SILICON_MATERIALS } from '../../design-system';

export const TAPEOUT_TOPIC = findTopic('tapeout');
export const [STREAM_PAGE, MASKS_PAGE, WAFER_PAGE, FILES_PAGE] = TAPEOUT_TOPIC.pages;

export interface TapeoutPageProps {
  completedChapters: Set<string>;
  onChapterCompleted: (chapterId: string) => void;
}

export function useTapeout() {
  return useLoaded<TapeoutData>(loadTapeout, 'Could not load tapeout data');
}

export function streamOf(data: TapeoutData, id: StreamStats['id']): StreamStats {
  return data.streams.find((s) => s.id === id) ?? data.streams[0];
}

/** A size in bytes the way a file listing gives it. */
export function fileSize(bytes: number): string {
  return bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.round(bytes / 1000)} kB`;
}

export type LayerGroup = 'devices' | 'local' | 'metal';

export interface LayerStyle {
  /** Layer name in the layer table of the kit */
  name: string;
  label: string;
  what: string;
  group: LayerGroup;
  fill: string;
  opacity: number;
}

const PLUG = SILICON_MATERIALS.via.right;

/** The drawn layers of a SKY130 layout, bottom to top. */
export const STREAM_LAYERS: LayerStyle[] = [
  { name: 'nwell', label: 'N-well', what: 'The tubs of n-type silicon that PMOS transistors are built in', group: 'devices', fill: SILICON_MATERIALS.nWell.top, opacity: 0.75 },
  { name: 'diff', label: 'Diffusion', what: 'Doped silicon: the sources and drains of the transistors', group: 'devices', fill: SILICON_MATERIALS.channel.top, opacity: 0.95 },
  { name: 'tap', label: 'Tap', what: 'Doped silicon that ties the wells to the supplies', group: 'devices', fill: SILICON_MATERIALS.channel.front, opacity: 0.95 },
  { name: 'poly', label: 'Polysilicon', what: 'The gates of the transistors', group: 'devices', fill: SILICON_MATERIALS.poly.front, opacity: 0.95 },
  { name: 'licon1', label: 'Contacts', what: 'Plugs from diffusion and polysilicon up to the local wire', group: 'local', fill: PLUG, opacity: 1 },
  { name: 'li1', label: 'Local interconnect', what: 'Short wires inside a cell, and the pins of the cell', group: 'local', fill: SILICON_MATERIALS.metal.front, opacity: 0.85 },
  { name: 'mcon', label: 'Metal contacts', what: 'Plugs from the local wire up to metal 1', group: 'local', fill: PLUG, opacity: 1 },
  { name: 'met1', label: 'Metal 1', what: 'The supply rails of the cells, and the first routing layer', group: 'metal', fill: SILICON_MATERIALS.metal2.front, opacity: 0.65 },
  { name: 'via', label: 'Via 1', what: 'Plugs between metal 1 and metal 2', group: 'metal', fill: PLUG, opacity: 1 },
  { name: 'met2', label: 'Metal 2', what: 'Routing', group: 'metal', fill: SILICON_MATERIALS.oxide.right, opacity: 0.7 },
  { name: 'via2', label: 'Via 2', what: 'Plugs between metal 2 and metal 3', group: 'metal', fill: PLUG, opacity: 1 },
  { name: 'met3', label: 'Metal 3', what: 'Routing', group: 'metal', fill: SILICON_MATERIALS.pWell.right, opacity: 0.6 },
  { name: 'via3', label: 'Via 3', what: 'Plugs between metal 3 and metal 4', group: 'metal', fill: PLUG, opacity: 1 },
  { name: 'met4', label: 'Metal 4', what: 'Routing and the supply grid', group: 'metal', fill: SILICON_MATERIALS.substrate.right, opacity: 0.6 },
  { name: 'via4', label: 'Via 4', what: 'Plugs between metal 4 and metal 5', group: 'metal', fill: PLUG, opacity: 1 },
  { name: 'met5', label: 'Metal 5', what: 'The supply grid', group: 'metal', fill: SILICON_MATERIALS.substrate.front, opacity: 0.6 },
];

/** Layers that shape the silicon but are not drawn in the window: where each kind of doping goes. */
export const IMPLANT_LAYERS = ['nsdm', 'psdm', 'hvtp', 'npc'];
