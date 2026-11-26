import type {
  CellLibraryData,
  GateSweepsData,
  Layout2DData,
  ManifestData,
  MosfetSweepsData,
  ParasiticsData,
  PowerData,
  FloorplanDesignData,
  PlacementDesignData,
  ClockTreeDesignData,
  RoutingDesignData,
  CornersDesignData,
  LateFixesData,
  HierarchyData,
  ProcessesData,
  LowPowerData,
  TapeoutData,
  TestData,
  RtlDesignData,
  SynthesisDesignData,
  SpiceSweepsData,
  StagesData,
  TimingData,
  YosysLecData,
} from '../types/chip';

const jsonCache = new Map<string, Promise<unknown>>();
const baseUrl = import.meta.env.BASE_URL;

export function withBaseUrl(path: string): string {
  return `${baseUrl}${path.replace(/^\/+/, '')}`;
}

function fetchJson<T>(path: string): Promise<T> {
  const url = withBaseUrl(path);
  const existing = jsonCache.get(url);
  if (existing) return existing as Promise<T>;
  const promise = fetch(url).then((res) => {
    if (!res.ok) {
      throw new Error(`Failed to load ${url} (HTTP ${res.status})`);
    }
    return res.json() as Promise<T>;
  });
  jsonCache.set(url, promise);
  return promise;
}

export function loadManifest(): Promise<ManifestData> {
  return fetchJson<ManifestData>('/data/manifest.json').then((manifest) => ({
    ...manifest,
    specimens: manifest.specimens.map((s) => ({
      ...s,
      files: {
        stages: withBaseUrl(s.files.stages),
        timing: withBaseUrl(s.files.timing),
        layout2d: withBaseUrl(s.files.layout2d),
        parasitics: withBaseUrl(s.files.parasitics),
        power: withBaseUrl(s.files.power),
        modelGlb: withBaseUrl(s.files.modelGlb),
      },
    })),
  }));
}

export function loadStages(specimenId: string): Promise<StagesData> {
  return fetchJson<StagesData>(`/data/${specimenId}/stages.json`);
}

export function loadTiming(specimenId: string): Promise<TimingData> {
  return fetchJson<TimingData>(`/data/${specimenId}/timing.json`);
}

export function loadLayout2D(specimenId: string): Promise<Layout2DData> {
  return fetchJson<Layout2DData>(`/data/${specimenId}/layout2d.json`);
}

export function loadParasitics(specimenId: string): Promise<ParasiticsData> {
  return fetchJson<ParasiticsData>(`/data/${specimenId}/parasitics.json`);
}

export function loadPower(specimenId: string): Promise<PowerData> {
  return fetchJson<PowerData>(`/data/${specimenId}/power.json`);
}

export function loadSpiceSweeps(): Promise<SpiceSweepsData> {
  return fetchJson<SpiceSweepsData>('/data/physics/spice_sweeps.json');
}

export function loadMosfetSweeps(): Promise<MosfetSweepsData> {
  return fetchJson<MosfetSweepsData>('/data/physics/mosfet_sweeps.json');
}

export function loadGateSweeps(): Promise<GateSweepsData> {
  return fetchJson<GateSweepsData>('/data/physics/gate_sweeps.json');
}

export function loadCellLibrary(): Promise<CellLibraryData> {
  return fetchJson<CellLibraryData>('/data/cells/library.json');
}

export function loadRtlDesign(): Promise<RtlDesignData> {
  return fetchJson<RtlDesignData>('/data/rtl/design.json');
}

export function loadPlacementDesign(): Promise<PlacementDesignData> {
  return fetchJson<PlacementDesignData>('/data/placement/design.json');
}

export function loadClockTreeDesign(): Promise<ClockTreeDesignData> {
  return fetchJson<ClockTreeDesignData>('/data/clock-tree/design.json');
}

export function loadRoutingDesign(): Promise<RoutingDesignData> {
  return fetchJson<RoutingDesignData>('/data/routing/design.json');
}

export function loadCornersDesign(): Promise<CornersDesignData> {
  return fetchJson<CornersDesignData>('/data/corners/design.json');
}

export function loadLateFixes(): Promise<LateFixesData> {
  return fetchJson<LateFixesData>('/data/late-fixes/design.json');
}

export function loadHierarchy(): Promise<HierarchyData> {
  return fetchJson<HierarchyData>('/data/hierarchy/design.json');
}

export function loadLowPower(): Promise<LowPowerData> {
  return fetchJson<LowPowerData>('/data/lowpower/design.json');
}

export function loadTest(): Promise<TestData> {
  return fetchJson<TestData>('/data/test/design.json');
}

export function loadTapeout(): Promise<TapeoutData> {
  return fetchJson<TapeoutData>('/data/tapeout/design.json');
}

export function loadProcesses(): Promise<ProcessesData> {
  return fetchJson<ProcessesData>('/data/processes/design.json');
}

export function loadFloorplanDesign(): Promise<FloorplanDesignData> {
  return fetchJson<FloorplanDesignData>('/data/floorplan/design.json');
}

export function loadSynthesisDesign(): Promise<SynthesisDesignData> {
  return fetchJson<SynthesisDesignData>('/data/synthesis/design.json');
}

export function loadYosysLec(): Promise<YosysLecData> {
  return fetchJson<YosysLecData>('/data/lec/yosys_proof.json');
}

