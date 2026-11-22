export type SpecimenTier = 'Micro-Circuit' | 'Reference Block' | 'Core Block';

export type ProvenanceKind = 'Flow Output' | 'Physics Simulation' | 'Educational Model';

export type FlowStageId =
  | 'rtl'
  | 'synth'
  | 'floorplan'
  | 'place'
  | 'cts'
  | 'route'
  | 'extract'
  | 'signoff'
  | 'tapeout';

export type SignoffDomainId =
  | 'timing'
  | 'extraction'
  | 'noise'
  | 'power'
  | 'reliability'
  | 'physical'
  | 'lec';

export interface SpecimenMetrics {
  cellCount: number;
  sequentialCount: number;
  combinationalCount: number;
  clockBufferCount: number;
  fillerTapCount: number;
  netCount: number;
  dieWidthUm: number;
  dieHeightUm: number;
  coreWidthUm: number;
  coreHeightUm: number;
  utilizationPct: number;
  clockName: string;
  clockPeriodNs: number;
  wnsSetupNs: number;
  tnsSetupNs: number;
  wnsHoldNs: number;
  tnsHoldNs: number;
  totalPowerMw: number;
  internalPowerMw: number;
  switchingPowerMw: number;
  leakagePowerMw: number;
  irDropWorstMv: number;
  wirelengthUm: number;
  drcViolations: number;
  antennaViolations: number;
}

export interface SpecimenEntry {
  id: string;
  tier: SpecimenTier;
  name: string;
  designName: string;
  tagline: string;
  description: string;
  license: string;
  sourceLabel: string;
  pdk: string;
  orfsImage: string;
  metrics: SpecimenMetrics;
  files: {
    stages: string;
    timing: string;
    layout2d: string;
    parasitics: string;
    power: string;
    modelGlb: string;
  };
}

export interface ManifestData {
  generatedAt: string;
  pdk: string;
  corner: string;
  orfsImage: string;
  specimens: SpecimenEntry[];
}

export interface StageExcerpt {
  stageId: FlowStageId;
  title: string;
  inputFormat: string;
  outputFormat: string;
  toolUsed: string;
  summaryMetrics: { label: string; value: string }[];
  fileName: string;
  fileExcerpt: string;
  notes: string;
}

export interface CellHistogramItem {
  master: string;
  shortName: string;
  category: 'ff' | 'clock' | 'comb' | 'buffer' | 'tap_decap';
  count: number;
}

export interface MetalUsageItem {
  layer: string;
  segments: number;
  wirelengthUm: number;
}

export interface StagesData {
  specimenId: string;
  excerpts: Record<FlowStageId, StageExcerpt>;
  cellHistogram: CellHistogramItem[];
  metalUsage: MetalUsageItem[];
}

export interface TimingPathStage {
  pin: string;
  instanceName: string;
  cellType: string;
  shortCell: string;
  netName: string;
  edge: '^' | 'v';
  fanout: number;
  capPf: number;
  slewNs: number;
  delayNs: number;
  arrivalNs: number;
  kind: 'clock' | 'launch_ff' | 'comb' | 'capture_ff' | 'port';
  xUm?: number;
  yUm?: number;
}

export interface TimingPath {
  id: string;
  kind: 'setup' | 'hold';
  startpoint: string;
  endpoint: string;
  clockName: string;
  clockPeriodNs: number;
  launchClockNs: number;
  captureClockNs: number;
  clockSkewNs: number;
  dataArrivalNs: number;
  dataRequiredNs: number;
  libraryConstraintNs: number;
  slackNs: number;
  logicLevels: number;
  stages: TimingPathStage[];
}

export interface LibertyTableSample {
  cellName: string;
  pinName: string;
  relatedPin: string;
  corner: string;
  tableKind: string;
  inputSlewsNs: number[];
  outputCapsPf: number[];
  delaysNs: number[][];
  rawSnippet: string;
}

export interface SlackBin {
  minNs: number;
  maxNs: number;
  label: string;
  count: number;
}

export interface TimingData {
  specimenId: string;
  clockName: string;
  clockPeriodNs: number;
  corner: string;
  wnsSetupNs: number;
  tnsSetupNs: number;
  wnsHoldNs: number;
  tnsHoldNs: number;
  sdcLines: { line: string; explanation: string }[];
  libertySample: LibertyTableSample;
  rawReportSetup: string;
  rawReportHold: string;
  setupPaths: TimingPath[];
  holdPaths: TimingPath[];
  slackHistogram: SlackBin[];
}

export interface LayoutLayerMeta {
  id: string;
  label: string;
  gdsLayer: number;
  gdsDatatype: number;
  zBottomUm: number;
  thicknessUm: number;
  color: string;
  kind: 'device' | 'metal' | 'via';
  rectCount: number;
}

export interface LayoutCell {
  id: number;
  name: string;
  master: string;
  shortMaster: string;
  category: 'ff' | 'clock' | 'comb' | 'buffer' | 'tap_decap';
  x: number;
  y: number;
  w: number;
  h: number;
  orient: string;
}

export interface LayoutNetMeta {
  id: number;
  name: string;
  isClock: boolean;
  isPower: boolean;
  totalCapFf: number;
  totalResOhm: number;
  couplingCapFf: number;
  fanout: number;
  layersUsed: string[];
  bbox: [number, number, number, number];
}

export interface LayoutPin {
  name: string;
  direction: 'INPUT' | 'OUTPUT' | 'INOUT';
  x: number;
  y: number;
  layer: string;
}

export interface Layout2DData {
  specimenId: string;
  dieBox: [number, number, number, number];
  coreBox: [number, number, number, number];
  layers: LayoutLayerMeta[];
  cells: LayoutCell[];
  pins: LayoutPin[];
  nets: LayoutNetMeta[];
  // Compact tuple per rect: [x0, y0, x1, y1, netId] (netId = -1 if non-net GDS feature)
  rectsByLayer: Record<string, number[][]>;
  // Stage stats for stepping Floorplan -> Place -> CTS -> Route
  stageStats: {
    floorplan: { note: string; cellCount: number; wireCount: number };
    place: { note: string; cellCount: number; wireCount: number };
    cts: { note: string; cellCount: number; clockBufferCount: number; clockWireCount: number };
    route: { note: string; cellCount: number; wireCount: number };
  };
}

export interface ParasiticNetGraph {
  netName: string;
  totalCapFf: number;
  groundCapFf: number;
  couplingCapFf: number;
  totalResOhm: number;
  nodes: { id: string; x?: number; y?: number; kind: 'driver' | 'sink' | 'steiner'; groundCapFf: number }[];
  resistors: { from: string; to: string; resOhm: number }[];
  couplings: { node: string; neighborNet: string; capFf: number }[];
}

export interface ParasiticsData {
  specimenId: string;
  spefExcerpt: string;
  totalNetsExtracted: number;
  medianCapFf: number;
  maxCapFf: number;
  totalCouplingRatioPct: number;
  featuredNets: ParasiticNetGraph[];
}

export interface PowerData {
  specimenId: string;
  vddNominalV: number;
  totalPowerMw: number;
  internalPowerMw: number;
  switchingPowerMw: number;
  leakagePowerMw: number;
  worstIrDropMv: number;
  avgIrDropMv: number;
  irGrid: {
    cols: number;
    rows: number;
    valuesMv: number[];
  };
  rawPowerReport: string;
}

export interface SpiceRcWireCase {
  layer: string;
  lengthUm: number;
  rWireOhm: number;
  cWireFf: number;
  tpdSpiceNs: number;
  tpdElmoreNs: number;
  slewFarNs: number;
  tStopNs: number;
  tNs: number[];
  vNear: number[];
  vFar: number[];
}

export interface SpiceCrosstalkWaveform {
  peakMv: number;
  tpdPs: number;
  tNs: number[];
  vAgg: number[];
  vVic: number[];
}

export interface SpiceCrosstalkCase {
  driverId: 'weak' | 'medium' | 'strong';
  couplingRatio: number;
  cCouplingFf: number;
  cGroundFf: number;
  glitchPeakMv: number;
  quietTpdPs: number;
  oppositeDeltaPs: number;
  sameDeltaPs: number;
  waveforms: {
    glitch: SpiceCrosstalkWaveform;
    quiet: SpiceCrosstalkWaveform;
    opposite: SpiceCrosstalkWaveform;
    same: SpiceCrosstalkWaveform;
  };
}

export interface SpiceSweepsData {
  simulator: string;
  pdkReference: string;
  rcWire: {
    vddV: number;
    driverResOhm: number;
    loadCapFf: number;
    layers: Record<
      string,
      { label: string; rOhmPerUm: number; cFfPerUm: number; minWidthUm: number; color: string }
    >;
    lengthsUm: number[];
    sampleNetlist: string;
    cases: SpiceRcWireCase[];
  };
  crosstalk: {
    vddV: number;
    wireLengthUm: number;
    totalCapFf: number;
    wireResOhm: number;
    couplingRatios: number[];
    victimDrivers: { id: 'weak' | 'medium' | 'strong'; label: string; rOhm: number }[];
    sampleNetlist: string;
    cases: SpiceCrosstalkCase[];
  };
}

export interface YosysLecData {
  tool: string;
  design: string;
  goldFile: string;
  gateFile: string;
  passStatus: boolean;
  passLog: string;
  bugDetected: boolean;
  failLog: string;
}


export interface MosfetSweepsData {
  simulator: string;
  pdkReference: string;
  vddV: number;
  nfet: {
    device: string;
    widthUm: number;
    lengthUm: number;
    gridStepV: number;
    vgsAxisV: number[];
    vdsAxisV: number[];
    /** Drain current in uA, indexed [vgsIndex][vdsIndex] */
    idGridUa: number[][];
    transfer: {
      vgsV: number[];
      idSatA: number[];
      idLinA: number[];
      vdsSatV: number;
      vdsLinV: number;
    };
    metrics: {
      vthV: number | null;
      vthMethod: string;
      ionUa: number;
      ioffPa: number;
      onOffRatio: number;
      subthresholdSwingMvPerDecade: number | null;
    };
    sampleNetlist: string;
  };
  pfet: {
    device: string;
    widthUm: number;
    lengthUm: number;
    vsdV: number[];
    idAtFullGateUa: number[];
    metrics: { ionUa: number; ioffPa: number };
  };
  inverter: {
    cell: string;
    nfetWidthUm: number;
    pfetWidthUm: number;
    lengthUm: number;
    vddV: number;
    vtc: { vinV: number[]; voutV: number[]; supplyUa: number[] };
    metrics: {
      switchingThresholdV: number | null;
      peakGain: number;
      vilV: number | null;
      vihV: number | null;
      peakCrowbarUa: number;
      peakCrowbarAtVinV: number;
      staticLowPa: number;
      staticHighPa: number;
    };
    transient: {
      loadCapFf: number;
      tNs: number[];
      vIn: number[];
      vOut: number[];
      tphlPs: number | null;
      tplhPs: number | null;
    };
    sampleNetlist: string;
  };
}
