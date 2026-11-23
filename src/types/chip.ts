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

/* -------------------------------------------------------------------------- */
/* Logic Gates & Standard Cells                                                */
/* -------------------------------------------------------------------------- */

export type LogicState = Record<string, number>;

export interface GateTransition {
  from: LogicState;
  to: LogicState;
  /** Input pin that changed */
  pin: string;
  outputSwitches: boolean;
  delayPs: number | null;
  /** Same arc read from the Liberty table at the same input slew and load */
  libertyDelayPs: number | null;
  tPs: number[];
  vIn: number[];
  vOut: number[];
}

export interface GateSimulation {
  cell: string;
  inputs: string[];
  internalNodes: string[];
  devices: {
    name: string;
    type: 'nmos' | 'pmos';
    model: string;
    gate: string;
    drain: string;
    source: string;
    widthUm: number;
    lengthUm: number;
    fingers: number;
  }[];
  static: {
    inputs: LogicState;
    outV: number;
    leakagePa: number;
    libertyLeakagePa: number | null;
    internalV: Record<string, number>;
  }[];
  transitions: GateTransition[];
}

export interface FlopCaptureRun {
  /** Time of the data edge relative to the clock edge, 50% to 50% (negative is before) */
  offsetPs: number;
  captured: boolean;
  clkToQPs: number | null;
  /** Master latch node and Q in hundredths of a volt, on the window grid */
  masterCv: number[];
  qCv: number[];
}

export interface FlopWindowSweep {
  dataEdge: 'rising' | 'falling';
  nominalClkToQPs: number | null;
  measuredSetupPs: number | null;
  lastCapturedOffsetPs: number;
  libertySetupPs: number | null;
  libertyHoldPs: number | null;
  libertyClkToQPs: number | null;
  runs: FlopCaptureRun[];
  hold: {
    nominalClkToQPs: number | null;
    measuredHoldPs: number | null;
    runs: { offsetPs: number; capturedOld: boolean; clkToQPs: number | null }[];
  };
}

export interface GateSweepsData {
  simulator: string;
  pdkReference: string;
  netlistSource: string;
  vddV: number;
  inputSlewPs: number;
  loadCapFf: number;
  gates: { inv: GateSimulation; nand2: GateSimulation; nor2: GateSimulation };
  flop: {
    cell: string;
    transistorCount: number;
    loadCapFf: number;
    edgeSlewPs: number;
    story: {
      periodNs: number;
      stepNs: number;
      stopNs: number;
      risingEdgesNs: number[];
      dataEdgesNs: { tNs: number; to: number }[];
      signals: { clk: number[]; d: number[]; master: number[]; slave: number[]; q: number[] };
    };
    window: {
      startPs: number;
      stepPs: number;
      clockEdgeRampPs: number;
      dataEdgeRampPs: number;
      clockFallPs: number;
      testEdgeNs: number;
      rising: FlopWindowSweep;
      falling: FlopWindowSweep;
    };
  };
}

export interface LibertyArc {
  from: string;
  to: string;
  sense: string;
  type: string;
  /** Input transition axis (20% to 80%), ns */
  slewNs: number[];
  /** Output load axis, pF */
  loadPf: number[];
  /** Tables indexed [slewIndex][loadIndex], ns */
  cellRiseNs: number[][] | null;
  cellFallNs: number[][] | null;
  riseTransitionNs: number[][] | null;
  fallTransitionNs: number[][] | null;
}

export interface LefShape {
  layer: string;
  /** x0, y0, x1, y1 in um */
  rect: [number, number, number, number];
}

export interface LibraryCell {
  name: string;
  shortName: string;
  areaUm2: number | null;
  footprint: string | null;
  leakageNw: number | null;
  leakageStates: { when: string; nW: number }[];
  sequential: { clockedOn: string; nextState: string } | null;
  pins: {
    name: string;
    direction: string;
    capacitancePf: number | null;
    isClock: boolean;
    maxCapacitancePf: number | null;
    function: string | null;
  }[];
  arcs: LibertyArc[];
  constraints: {
    type: 'setup_rising' | 'hold_rising';
    pin: string;
    relatedPin: string;
    clockSlewNs: number[];
    dataSlewNs: number[];
    riseNs: number[][] | null;
    fallNs: number[][] | null;
  }[];
  lef: {
    class: string;
    site: string;
    widthUm: number;
    heightUm: number;
    pins: { name: string; direction: string; use: string; shapes: LefShape[] }[];
    obstructions: LefShape[];
  };
  siteCount: number;
  devices: { name: string; type: 'nmos' | 'pmos'; widthUm: number; lengthUm: number; fingers: number }[];
  layout: {
    bbox: [number, number, number, number];
    /** Per drawn layer, polygons as flat x, y lists in um */
    layers: Record<string, number[][]>;
    labels: { text: string; layer: string; x: number; y: number }[];
  } | null;
}

export interface FileExcerptSegment {
  /** Annotation key, or 'omitted' for a gap that is not shown */
  id: string;
  startLine?: number;
  text?: string;
  omittedLines?: number;
  note?: string;
}

export interface CellLibraryData {
  library: {
    name: string;
    cellCount: number;
    familyCount: number;
    families: Record<string, number[]>;
    corner: { process: string; voltageV: number; temperatureC: number };
    units: { time: string; voltage: string; leakagePower: string; capacitance: string };
    thresholds: { delayPct: number; slewLowerPct: number; slewUpperPct: number };
    site: { name: string; widthUm: number; heightUm: number };
    files: Record<string, { name: string; bytes: number; lines?: number }>;
  };
  cells: Record<string, LibraryCell>;
  excerpts: {
    cell: string;
    liberty: FileExcerptSegment[];
    techLef: FileExcerptSegment[];
    lef: FileExcerptSegment[];
    cdl: FileExcerptSegment[];
    netlistInstance: { file: string; startLine: number; text: string } | null;
  };
  usage: {
    specimenId: string;
    instanceCount: number;
    logicInstanceCount: number;
    distinctCells: number;
    top: { cell: string; count: number }[];
    counts: Record<string, number>;
    flopCount: number;
  }[];
}

/* -------------------------------------------------------------------------- */
/* Specification & RTL topic (public/data/rtl/design.json)                     */
/* -------------------------------------------------------------------------- */

export interface RtlExcerpt {
  name: string;
  /** Where the file lives in the flow or in this repository */
  path: string;
  lineCount: number;
  segments: FileExcerptSegment[];
}

/** One clock cycle of the riscv32i core, sampled after the logic settled and before the rising edge. Null means the simulator reported an unknown value. */
export interface CoreTraceRow {
  cycle: number;
  mnemonic: string;
  asm: string;
  pc: number;
  instr: number;
  /** Register indices decoded from the instruction */
  rs1: number;
  rs2: number;
  rd: number;
  /** Values read from the register file */
  srca: number | null;
  rs2val: number | null;
  signimm: number | null;
  /** The immediate after the optional shift for branch and jump offsets */
  pcextimm: number | null;
  /** Second ALU operand after the register / immediate selector */
  srcb: number | null;
  aluout: number | null;
  readdata: number | null;
  /** Value offered to the register file for writing */
  wdata: number | null;
  pcsum: number | null;
  pcimmsum: number | null;
  pcnext: number | null;
  regwrite: number | null;
  alusrc: number | null;
  memwrite: number | null;
  memread: number | null;
  memtoreg: number | null;
  branch: number | null;
  pcsrc: number | null;
  storepc: number | null;
  alu2src: number | null;
  eq: number | null;
  lt: number | null;
  gt: number | null;
  suspend: number | null;
  alucontrol: string;
  imm: string;
  /** Architectural state after the rising edge that ends this cycle */
  after: { x1: number | null; x2: number | null; x3: number | null; mem0: number | null };
}

export interface CoreBlockStat {
  id: string;
  label: string;
  cells: number;
  flops: number;
  areaUm2: number;
}

export interface ConstraintSummary {
  id: string;
  name: string;
  designName: string;
  clockPeriodNs: number;
  inputDelayNs: number | null;
  outputDelayNs: number | null;
  virtualClockLatencyNs: number | null;
  inputDelayCount: number;
  outputDelayCount: number;
  inputBits: number;
  outputBits: number;
  wnsSetupNs: number;
  wnsHoldNs: number;
}

export interface RtlDesignData {
  simulator: string;
  microPipe: {
    /** Indexed by (op_r << 8) | (a_r << 4) | b_r. Each row is [sum_ext, mix_val, next_res, next_cry]. */
    logic: [number, number, number, number][];
    timing: {
      clockPeriodNs: number;
      startpoint: string;
      endpoint: string;
      launchClockNs: number;
      arrivalNs: number;
      setupNs: number;
      slackNs: number;
      pathCells: string[];
      flopCount: number;
      logicCellCount: number;
    };
  };
  core: {
    program: { addr: number; mnemonic: string; asm: string; word: number; note: string; label: string | null }[];
    inputs: { a: number; b: number };
    trace: CoreTraceRow[];
    synthesis: {
      tool: string;
      blocks: CoreBlockStat[];
      totalCells: number;
      totalFlops: number;
      totalAreaUm2: number;
      flowCellCount: number;
      flowFlopCount: number;
    };
  };
  files: Record<
    | 'microPipe'
    | 'flopenr'
    | 'regfile'
    | 'alu'
    | 'datapath'
    | 'gcdControl'
    | 'synthLog'
    | 'sdcWritten'
    | 'sdcFlow'
    | 'sdcSlip'
    | 'flowLog',
    RtlExcerpt
  >;
  constraints: ConstraintSummary[];
}

/* -------------------------------------------------------------------------- */
/* Logic Synthesis topic (public/data/synthesis/design.json)                   */
/* -------------------------------------------------------------------------- */

export type SynthesisStageId = 'elaborated' | 'word' | 'gates' | 'adders' | 'mapped';

/** micro_pipe at one pause in the flow's synthesis recipe */
export interface SynthesisStage {
  id: SynthesisStageId;
  /** Yosys cell types: "$add" is a word-level operator, "$_AND_" a generic gate, "sky130_..." a library cell */
  cells: { type: string; count: number }[];
  total: number;
  /** The design written back out as Verilog at this pause, attributes left out */
  verilog: string;
}

/** The slowest path through a block on its own, from OpenSTA with no wires */
export interface SynthesisPath {
  delayNs: number;
  /** Cells on that path */
  depth: number;
  startpoint: string;
  endpoint: string;
  pathCells: string[];
}

export interface CellFamilyCount {
  /** Library cell name without prefix and drive strength: "a21oi" */
  family: string;
  count: number;
}

export interface AdderVariant extends SynthesisPath {
  id: string;
  label: string;
  cells: number;
  areaUm2: number;
  mix: CellFamilyCount[];
}

export interface MappingRun extends SynthesisPath {
  id: string;
  cellSet: 'nand' | 'simple' | 'full';
  goal: 'speed' | 'area';
  cells: number;
  areaUm2: number;
  /** Distinct cell families used */
  families: number;
  mix: CellFamilyCount[];
}

export interface SynthesisDesignSummary {
  id: string;
  name: string;
  designName: string;
  synthCells: number;
  synthAreaUm2: number;
  sequentialSharePct: number;
  flops: number;
  synthBuffers: number;
  finalCells: number;
  finalBuffers: number;
  synthFamilies: number;
}

export interface SynthesisDesignData {
  tool: string;
  stages: SynthesisStage[];
  /** The flow's own synthesis report for micro_pipe, which the last stage is checked against */
  flowCheck: { cells: number; areaUm2: number; sequentialAreaUm2: number; sequentialSharePct: number };
  adders: {
    design: string;
    operatorWidth: number;
    variants: AdderVariant[];
    synthesisPick: string;
    finalPick: string;
  };
  mapping: {
    design: string;
    source: string;
    cellSets: { id: MappingRun['cellSet']; label: string; families: string[] | null }[];
    libraryCellCount: number;
    libraryFamilyCount: number;
    dontUse: string[];
    runs: MappingRun[];
  };
  designs: SynthesisDesignSummary[];
  files: Record<'netlist' | 'stat' | 'final' | 'swapLog', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Floorplan & Power Grid topic (public/data/floorplan/design.json)            */
/* -------------------------------------------------------------------------- */

export interface FloorplanStripe {
  net: 'VDD' | 'VSS';
  layer: string;
  widthUm: number;
  /** True for the rails that run along the cell rows */
  followPin: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FloorplanPin {
  name: string;
  direction: 'input' | 'output' | 'inout';
  layer: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FloorplanDesign {
  id: string;
  name: string;
  designName: string;
  /** What the design's config.mk asks for: a utilization, or explicit boxes */
  request:
    | { mode: 'utilization'; utilizationPct: number }
    | { mode: 'explicit'; dieArea: number[]; coreArea: number[] };
  /** [x0, y0, x1, y1] in micrometres, y upward as in DEF */
  die: number[];
  core: number[];
  rowCount: number;
  sitesPerRow: number;
  rowHeightUm: number;
  /** Lower-left corner of each tap cell */
  taps: [number, number][];
  tracks: { layer: string; axis: 'X' | 'Y'; startUm: number; count: number; stepUm: number }[];
  stripes: FloorplanStripe[];
  /** Points where the grid changes layer, with the lowest and highest layer joined there */
  vias: { net: 'VDD' | 'VSS'; x: number; y: number; from: string; to: string }[];
  unplacedCells: number;
  netCount: number;
  /** Signal pins, from the placement DEF: this flow places pins at the start of placement */
  pins: FloorplanPin[];
  coreAreaUm2: number;
  instanceAreaUm2: number;
  instances: number;
  effectiveUtilization: number;
  tapCount: number;
  /** The "Design area ... utilization" line at the end of each later step */
  steps: { id: string; label: string; areaUm2: number; utilizationPct: number }[];
  power: { layer: string; stripes: number; sharePct: number }[];
}

export interface FloorplanDesignData {
  site: { name: string; widthUm: number; heightUm: number };
  layers: { name: string; direction: 'horizontal' | 'vertical'; pitchUm: number; widthUm: number; thicknessUm: number; ohmPerSquare: number }[];
  recipe: { layer: string; widthUm: number; pitchUm: number; offsetUm: number; followPins: boolean }[];
  tapDistanceUm: number;
  designs: FloorplanDesign[];
  files: Record<'config' | 'configExplicit' | 'log' | 'def' | 'placedPins' | 'pdn', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Placement & Optimization topic (public/data/placement/design.json)          */
/* -------------------------------------------------------------------------- */

export type PlacementSnapshotId = 'initial' | 'spreading' | 'global' | 'legal';

export interface PlacementSnapshot {
  id: PlacementSnapshotId;
  /** Iteration of global placement, or null once it is over */
  iteration: number | null;
  overflow: number | null;
  /** Estimated wirelength: the sum over all nets of half the perimeter of the box around its pins */
  hpwlUm: number;
  instances: number;
  movable: number;
  /** Buffers that repair added since global placement began */
  added: number;
  /** Lower-left corner and width of every instance, in hundredths of a micrometre */
  x: number[];
  y: number[];
  w: number[];
  /** One letter per instance: t tap cell, p port buffer, b buffer added by repair, f flip-flop, c other */
  kind: string;
}

export interface PlacementRepairPass {
  iteration: number;
  overflow: number;
  slewViolations: number;
  fanoutViolations: number;
  capViolations: number;
  resized: number;
  buffersForLimits: number;
  netsRepaired: number;
  buffersRemoved: number;
  buffersForTiming: number;
  areaDeltaUm2: number;
  worstSlackNs: number;
}

export interface PlacementStage {
  id: string;
  label: string;
  wsNs: number;
  tnsNs: number;
  holdWsNs: number;
  instances: number | null;
  areaUm2: number;
  utilizationPct: number;
}

export interface PlacementDesign {
  id: string;
  name: string;
  designName: string;
  die: number[];
  core: number[];
  rowHeightUm: number;
  siteWidthUm: number;
  /** The global placement command, as the flow's log printed it */
  command: string;
  targetDensity: number;
  startUtilizationPct: number;
  bins: { nx: number; ny: number; widthUm: number; heightUm: number };
  snapshots: PlacementSnapshot[];
  offGridAfterGlobal: number;
  convergence: { iteration: number; overflow: number; hpwlUm: number }[];
  repair: {
    synthesisBuffersRemoved: number;
    inputBuffers: number;
    outputBuffers: number;
    instancesAtStart: number;
    movableAtStart: number;
    fixedAtStart: number;
    passes: PlacementRepairPass[];
    originalAreaUm2: number;
    timingAreaPct: number;
    routabilityInflationPct: number;
    routabilityPasses: number;
  };
  legalization: {
    violationsBefore: number;
    illegalCellsBefore: number;
    moves: number;
    averageDisplacementUm: number;
    maxDisplacementUm: number;
    hpwlBeforeUm: number;
    hpwlLegalizedUm: number;
    relocated: number;
    hpwlImprovedUm: number;
    flips: number;
    mirrored: number;
    hpwlFinalUm: number;
  };
  stages: PlacementStage[];
  /** Length of the wires the router drew, for comparison with the estimates */
  routedWirelengthUm: number;
}

export interface SizingCase {
  fanout: number;
  option: 'x1' | 'x2' | 'x4' | 'x8' | 'buffer' | 'tree';
  driver: string;
  buffers: { cell: string; count: number } | null;
  addedAreaUm2: number;
  /** The capacitance the driver presents to the gate before it */
  driverInputFf: number;
  stages: { cell: string; delayNs: number; slewNs: number; loadFf: number }[];
  delayNs: number;
  slewAtLoadsNs: number;
  slewViolation: boolean;
  capViolation: boolean;
}

export interface PlacementDesignData {
  designs: PlacementDesign[];
  sizing: {
    fanouts: number[];
    loadCell: string;
    previousCell: string;
    wireUmPerLoad: number;
    wireLayer: string;
    wireFfPerUm: number;
    maxSlewNs: number;
    /** The largest load the library allows on the output of each cell used here */
    maxLoadFf: Record<string, number>;
    baseAreaUm2: number;
    cases: SizingCase[];
  };
  files: Record<'gpLog' | 'dpLog' | 'metrics' | 'placedDef', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Clock Tree topic (public/data/clock-tree/design.json)                        */
/* -------------------------------------------------------------------------- */

/** One buffer of the clock tree, as the flow placed it */
export interface ClockTreeNode {
  name: string;
  cell: string;
  /** Centre of the cell, in um */
  x: number;
  y: number;
  /** Index of the buffer that drives this one, or -1 for the buffer driven by the clock pin */
  parent: number;
  depth: number;
  /** Inputs on the net this buffer drives */
  fanout: number;
  loadFf: number;
  /** When the rising clock edge reaches the input of this buffer */
  arrivalNs: number;
}

export interface ClockTreeStage {
  id: string;
  label: string;
  skewNs: number;
  wsNs: number;
  holdWsNs: number;
}

export interface ClockTreeDesign {
  id: string;
  name: string;
  designName: string;
  /** [x0, y0, x1, y1] in um */
  die: [number, number, number, number];
  core: [number, number, number, number];
  rowHeightUm: number;
  clock: { name: string; periodNs: number };
  /** Centre of the clock pin, in um */
  port: [number, number];
  /** Every cell after clock tree synthesis. Positions in hundredths of a um. Kinds: t tap, k clock buffer, f flip-flop on the clock, d cell added only as a load, c any other cell */
  cells: { x: number[]; y: number[]; w: number[]; kind: string };
  nodes: ClockTreeNode[];
  /** Every input the tree feeds: flip-flops first, then the added loads */
  sinks: {
    x: number[];
    y: number[];
    parent: number[];
    arrivalNs: number[];
    flops: number;
    dummies: { cell: string; parent: number }[];
    /** Index of the flip-flop the edge reaches first, and last */
    earliest: number;
    latest: number;
    slowestEdgeNs: number;
  };
  /** The clock net after placement, before the tree */
  before: { pinFf: number; wireFf: number; totalFf: number; loads: number };
  latency: { minNs: number; maxNs: number; skewNs: number; minSink: string; maxSink: string; assumedNs: number | null };
  log: {
    command: string;
    rootBuffer: string;
    sinkBuffer: string;
    flops: number;
    buffers: number;
    minPathBuffers: number;
    maxPathBuffers: number;
    levels: number;
    dummyLoads: number;
    averageSinkWireUm: number;
    movesAfterTree: number;
    repair: {
      removed: number;
      resized: number;
      inserted: number;
      pinSwaps: number;
      areaPct: number;
      wnsBeforeNs: number;
      wnsAfterNs: number;
      failingBefore: number;
      failingAfter: number;
    } | null;
    holdViolations: number | null;
    lecPassed: boolean;
  };
  stages: ClockTreeStage[];
  power: Record<'afterTree' | 'finished', { clockMw: number; totalMw: number; clockPct: number }>;
}

export interface ClockTreeDesignData {
  designs: ClockTreeDesign[];
  library: {
    clockBuffers: Record<string, { maxLoadFf: number; inputFf: number; areaUm2: number }>;
    maxSlewNs: number;
  };
  files: Record<'ctsLog' | 'report' | 'sdc' | 'def', RtlExcerpt>;
}

/* ---------------------------------------------------------------------------
 * Routing topic (public/data/routing/design.json, from eda/scripts/bake_routing.py)
 * ------------------------------------------------------------------------- */

export interface RoutingGridLayer {
  name: string;
  direction: 'horizontal' | 'vertical';
  pitchUm: number;
  widthUm: number;
  spacingUm: number;
  /** Tracks crossing from each tile into the next one along the layer's direction, row by row from the bottom */
  capacity: number[];
  /** How many of those are taken: by power, pins and other obstacles, and by routed nets */
  usage: number[];
}

export interface RoutingCongestionRow {
  layer: string;
  resource: number;
  demand: number;
  usagePct: number;
  overflow: number;
}

export interface RoutingRound {
  violations: number;
  kinds: { kind: string; count: number; byLayer: Record<string, number> }[];
  wirelengthUm: number;
  vias: number;
}

export interface RoutedNet {
  name: string;
  /** [x0, y0, x1, y1] in um: the tiles and wires of the net */
  box: [number, number, number, number];
  pins: {
    instance: string;
    cell: string;
    pin: string;
    driver: boolean;
    box: [number, number, number, number];
    cellBox: [number, number, number, number];
  }[];
  /** Outlines of the cells under the net */
  cells: [number, number, number, number][];
  guides: { layer: string; box: [number, number, number, number] }[];
  wires: { layer: string; from: [number, number]; to: [number, number] }[];
  vias: { name: string; from: string; to: string; x: number; y: number }[];
  lengthUm: number;
  lengthByLayer: Record<string, number>;
}

export interface RoutingStage {
  id: string;
  label: string;
  setupSlackNs: number;
  failingEndpoints: number;
  holdViolations: number;
}

export interface RoutingDesign {
  id: string;
  designName: string;
  name: string;
  die: [number, number, number, number];
  rowHeightUm: number;
  /** Lower-left corner and width of every cell, in hundredths of a micrometre */
  cells: { x: number[]; y: number[]; w: number[] };
  grid: { stepUm: number; xs: number[]; ys: number[]; layers: RoutingGridLayer[] };
  tracks: Record<string, Record<'X' | 'Y', { startUm: number; count: number; stepUm: number }>>;
  global: {
    minLayer: string;
    maxLayer: string;
    nets: number;
    clockNets: number;
    maxDegree: number;
    wirelengthUm: number;
    vias: number;
    extraIterations: number;
    resources: { layer: string; direction: string; original: number; derated: number; reductionPct: number }[];
    congestion: RoutingCongestionRow[];
    total: RoutingCongestionRow;
    repair: { buffers: number; moves: number };
    antenna: { found: number; jumpers: number; diodes: number };
  };
  detailed: {
    runs: { iterations: RoutingRound[] }[];
    guides: number;
    pins: number;
    nets: number;
    wirelengthUm: number;
    byLayer: { layer: string; um: number }[];
    vias: number;
    viasByLayer: { from: string; count: number }[];
    seconds: number;
    antenna: { found: number; diodes: number };
  };
  net: RoutedNet;
  clockNets: { count: number; withRule: number; layers: string[] };
  placementEstimateUm: number;
  timing: RoutingStage[];
  runtime: { globalS: number; detailedS: number; totalS: number; routingPct: number };
}

export interface RoutingDesignData {
  designs: RoutingDesign[];
  files: Record<'grtLog' | 'guide' | 'drtLog' | 'def', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Timing topic, corners and variation (public/data/corners/design.json)       */
/* -------------------------------------------------------------------------- */

export type CornerId = 'ss' | 'tt' | 'ff';
export type TimingCheckId = 'setup' | 'hold';

/** One Liberty library of the SKY130 high-density cells, with the conditions written in its header */
export interface CornerLibrary {
  id: CornerId;
  label: string;
  /** As in the file name, for example ss_100C_1v60 */
  name: string;
  /** Name of the scene the timer was given for this library */
  scene: string;
  library: string;
  voltage: number;
  temperatureC: number;
  cells: number;
}

/** One table lookup made at the same input edge and load in all three libraries */
export interface CornerSample {
  id: 'inv' | 'nand' | 'clkbuf' | 'clk2q' | 'setup' | 'hold';
  cell: string;
  kind: string;
  from: string;
  to: string;
  ns: Record<CornerId, number>;
}

/** One line of a path in the timer's report */
export interface TimingReportLine {
  delay: number;
  time: number;
  /** A pin, a port, or the report's own words for the line */
  what: string;
  /** Library cell, when the line is a pin of a cell */
  cell?: string;
  port?: 'in' | 'out';
}

export interface TimingReportPath {
  start: string;
  end: string;
  group: string;
  scene: string;
  /** From the clock edge to the data arriving at the endpoint */
  launch: TimingReportLine[];
  /** From the clock edge to the time the data is required */
  capture: TimingReportLine[];
  arrival: number;
  required: number;
  slack: number;
}

export interface SceneCheck {
  worst: number;
  /** Sum of the negative slacks of all endpoints */
  total: number;
  failing: number;
  endpoints: number;
  path: TimingReportPath;
}

export interface VariationReading {
  /** Slack of the followed path */
  slack: number;
  required: number;
  /** Worst slack of the whole design for this check and scene */
  worst: number;
  failing: number;
}

export interface VariationStep {
  /** Derate in percent: early delays are multiplied by 1 - pct/100, late delays by 1 + pct/100 */
  pct: number;
  /** With the pessimism on the shared clock path removed, as the timer does by default */
  removed: VariationReading;
  /** With it left in */
  kept: VariationReading;
  /** The path as reported with the pessimism removed */
  path: TimingReportPath;
}

export interface CornersDesign {
  id: string;
  designName: string;
  clock: string;
  periodNs: number;
  scenes: Record<CornerId, Record<TimingCheckId, SceneCheck>>;
  variation: Record<TimingCheckId, { corner: CornerId; start: string; end: string; steps: VariationStep[] }>;
}

export interface CornersDesignData {
  source: { tool: string; image: string; pdk: string; mode: string; derates: number[]; sampleEdgeNs: number; sampleLoadPf: number };
  corners: CornerLibrary[];
  samples: CornerSample[];
  designs: CornersDesign[];
  /** The example margins of eda/scripts/sta_margins.tcl, and the slack of the two paths the report shows with them */
  margins: {
    early: number;
    late: number;
    setupUncertaintyNs: number;
    holdUncertaintyNs: number;
    setupSlowSlackNs: number;
    holdFastSlackNs: number;
  };
  files: Record<'scenes' | 'margins' | 'liberty' | 'report', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Late fixes: one change order carried through a finished layout              */
/* -------------------------------------------------------------------------- */

/** Worst slack, total negative slack and failing endpoints of one check in one scene */
export interface LateFixSlack {
  worst: number;
  total: number;
  failing: number;
  endpoints: number;
}

export type LateFixScenes = Record<CornerId, Record<TimingCheckId, LateFixSlack>>;

/** What the timer expects, without touching the layout */
export interface LateFixReading {
  worstNs: number;
  /** Slack of each endpoint the change is made for, in the order of `targets` */
  endpointsNs: number[];
  failing: number;
}

/** One cell on the failing path swapped for one stronger version of itself, in the timer only */
export interface LateFixCandidate extends LateFixReading {
  instance: string;
  from: string;
  to: string;
  /** True when this swap is on the change list */
  chosen: boolean;
}

export type LateFixCellKind = 'tap' | 'flop' | 'clock' | 'logic';

export interface LateFixCell {
  name: string;
  kind: LateFixCellKind;
  /** Library cell before the change, without the library prefix */
  cell: string;
  /** Outline in um: left, bottom, right, top */
  box: [number, number, number, number];
  /** Library cell after the change, when it was swapped */
  to?: string;
  /** Outline after the change, when it differs */
  after?: [number, number, number, number];
  /** How far the lower left corner moved, in um */
  shiftUm?: [number, number];
}

export interface LateFixNet {
  name: string;
  /** Wires after the change: layer index, then both ends in um */
  wires: number[][];
  /** Wires before the change, when they differ */
  before?: number[][];
  /** True when the extracted capacitance of the net changed */
  recapped?: boolean;
}

export interface LateFixCounts {
  cells: number;
  swapped: number;
  moved: number;
  maxShiftUm: number;
  nets: number;
  /** Nets whose wires or vias differ after the change */
  rewired: number;
  extractedNets: number;
  /** Nets whose extracted capacitance differs after the change */
  recapped: number;
  largestCapChangePct: number;
  fillersBefore: number;
  fillersAfter: number;
  wireUmBefore: number;
  wireUmAfter: number;
  viasBefore: number;
  viasAfter: number;
}

/** What the logs of the two scripts say about one change */
export interface LateFixRun {
  /** Worst slack the timer expected once the change is in the layout */
  predictedWorstNs: number;
  predictedTotalNs: number;
  /** Endpoints the timer expected to still fail */
  predictedFailing: number;
  /** Nets the global router gave a new corridor */
  reroutedNets: number;
  routerViolations: number;
  routerRounds: number;
  antennaViolations: number;
  fillers: number;
}

export interface LateFixTiming {
  scenes: LateFixScenes;
  /** Slowest path between flip-flops in the slow scene */
  path: TimingReportPath;
  /** Slack of each target endpoint in the slow scene */
  targets: number[];
}

export interface LateFixesData {
  source: { tools: string; scripts: string[]; note: string };
  request: { design: string; clock: string; periodBeforeNs: number; periodAfterNs: number };
  corners: { id: CornerId; scene: string; label: string }[];
  /** Worst slack in each scene with the clock period the layout was built for */
  original: Record<CornerId, Record<TimingCheckId, number>>;
  before: LateFixTiming;
  after: LateFixTiming;
  /** Endpoints that fail under the new requirement, worst first */
  targets: string[];
  whatIf: { endpoints: string[]; base: LateFixReading; chosen: LateFixReading; candidates: LateFixCandidate[] };
  change: LateFixRun & { list: { instance: string; from: string; to: string }[] };
  layout: {
    counts: LateFixCounts;
    moved: { name: string; cell: string; shiftUm: [number, number] }[];
    die: [number, number, number, number];
    core: [number, number, number, number];
    rows: [number, number][];
    layers: string[];
    cells: LateFixCell[];
    nets: LateFixNet[];
  };
  checks: { identical: boolean; outputsCompared: number };
  /** The same scripts on a design the flow left with violations far beyond a cell swap */
  counter: {
    design: string;
    designName: string;
    periodNs: number;
    before: LateFixSlack;
    after: LateFixSlack;
    change: LateFixRun & { list: { instance: string; to: string }[] };
    counts: LateFixCounts;
    moved: { name: string; cell: string; shiftUm: [number, number] }[];
    identical: boolean;
  };
  files: Record<'find' | 'changes' | 'apply' | 'log', RtlExcerpt>;
}

/* Building a Big Chip from Blocks topic (public/data/hierarchy/design.json) */

export interface BlockPin {
  name: string;
  dir: 'in' | 'out';
  layer: string;
  /** Metal shape of the pin in um: left, bottom, right, top */
  box: [number, number, number, number];
  side: 'left' | 'right' | 'top' | 'bottom';
}

/** What a timing model says about a block, counted and sampled */
export interface BlockTimingModel {
  arcs: { setup: number; hold: number; clockToOut: number; through: number; clockTree: number; total: number };
  /** From the clock pin to the flip-flops, slowest */
  insertionNs: number;
  /** Inputs that must arrive earliest before the clock edge at the clock pin */
  inputs: { pin: string; setupNs: number }[];
  smallestSetupNs: number;
  /** Outputs that appear latest after the clock edge at the clock pin, at the lightest load */
  outputs: { pin: string; delayNs: number }[];
  /** Slowest paths from an input pin to an output pin with no flip-flop between */
  through: { from: string; to: string; delayNs: number }[];
  throughInputs: number;
  throughOutputs: number;
}

export interface BlockView {
  design: string;
  name: string;
  inside: { cells: number; flops: number; nets: number; endpoints: number };
  bytes: { layout: number; netlist: number; parasitics: number; abstract: number; abstractDetailed: number; model: number };
  sizeUm: [number, number];
  rowHeightUm: number;
  /** Every cell but the fillers: left, bottom and width, in hundredths of a um */
  cells: number[];
  pins: BlockPin[];
  power: { name: string; layer: string; straps: [number, number, number, number][] }[];
  blockedLayers: string[];
  model: BlockTimingModel;
}

export interface FlowRuntime {
  design: string;
  name: string;
  cells: number;
  flowSeconds: number;
  routeSeconds: number;
  peakMemoryMb: number;
}

export interface MemoryMacro {
  name: string;
  words: number;
  wordBits: number;
  bits: number;
  widthUm: number;
  heightUm: number;
  areaUm2: number;
  um2PerBit: number;
  pins: number;
  blockedLayers: string[];
  /** Rectangles in the abstract that mark where the macro has wires of its own */
  blockedShapes: number;
  bytes: Record<'lef' | 'gds' | 'v' | 'sp' | 'lib', number>;
}

export interface CellGroup {
  cells: number;
  areaUm2: number;
}

export interface MemoryData {
  macros: MemoryMacro[];
  compare: {
    macro: string;
    /** The same memory synthesized from flip-flops. Not placed. */
    flops: CellGroup & { flops: CellGroup; muxes: CellGroup; other: CellGroup; flopCell: string; synthSeconds: number };
    utilizationPct: number;
    /** Cell area divided by that utilization */
    flopFootprintUm2: number;
  };
  /** What the Liberty file of the compared macro states */
  timing: { setupNs: number; holdNs: number; outputNs: [number, number]; outputEdge: string; minPulseNs: number; leakageMw: number };
  reference: { name: string; sizeUm: [number, number] };
}

export type BoundaryKind = 'in2reg' | 'reg2out' | 'in2out';

export interface BoundaryCheck {
  worst: number;
  failing: number;
  endpoints: number;
}

/** The slowest path of one kind, with nothing kept for the outside */
export interface BoundaryPath {
  start: string;
  end: string;
  /** When the data sets off */
  clockNs: number;
  /** Time spent inside the block */
  insideNs: number;
  /** When it must have arrived */
  deadlineNs: number;
}

export interface BudgetDesign {
  id: string;
  name: string;
  periodNs: number;
  inputs: number;
  outputs: number;
  /** Share the flow's constraints kept on both sides, or null when they did not */
  builtWithPct: number | null;
  asBuilt: Record<BoundaryKind, BoundaryCheck | null>;
  shares: ({ pct: number } & Record<BoundaryKind, BoundaryCheck | null>)[];
  paths: Record<BoundaryKind, BoundaryPath | null>;
}

export interface HierarchyData {
  source: { tools: string; scripts: string[]; note: string };
  block: BlockView;
  runtime: FlowRuntime[];
  memory: MemoryData;
  budgets: { shares: number[]; designs: BudgetDesign[]; finalSdc: { inputDelays: number; outputDelays: number } };
  files: Record<'sdc' | 'abstract' | 'model' | 'ram', RtlExcerpt>;
}

/* Modern Transistors & Manufacturing Rules topic (public/data/processes/design.json) */

export type ProcessId = 'sky130' | 'asap7';

export interface ProcessLayer {
  name: string;
  direction: 'horizontal' | 'vertical';
  /** Distance between neighbouring tracks */
  pitchNm: number;
  widthNm: number;
  spacingNm: number;
  /** As the flow estimates a wire on this layer before it is routed */
  ohmPerUm: number;
  fFPerUm: number;
}

export interface ProcessTech {
  file: string;
  lines: number;
  layers: ProcessLayer[];
  /** Every statement inside the routing and via layers of the file, by keyword */
  rules: [string, number][];
}

export interface ProcessInfo {
  id: ProcessId;
  name: string;
  library: string;
  tech: ProcessTech;
}

/** A NAND gate of the SKY130 library: drawn polygons as flat x, y lists in um */
export interface PlanarCell {
  name: string;
  widthUm: number;
  heightUm: number;
  bbox: [number, number, number, number];
  layers: Record<'nwell' | 'diff' | 'poly', number[][]>;
  devices: { type: 'nmos' | 'pmos'; widthUm: number; lengthUm: number }[];
  siteWidthUm: number;
  library: { cells: number; transistors: number; widthsUm: [number, number][] };
}

type UmBox = [number, number, number, number];

/** A NAND gate of the ASAP7 library: drawn rectangles in um */
export interface FinCell {
  name: string;
  widthUm: number;
  heightUm: number;
  layers: Record<'nwell' | 'fin' | 'active' | 'gate', UmBox[]>;
  /** Strips of active silicon, bottom first, with the fins inside each */
  strips: { box: UmBox; fins: number }[];
  devices: { type: 'nmos' | 'pmos'; fins: number; gates: number }[];
  /** Left edge of each gate that crosses active silicon */
  realGates: number[];
  finPitchNm: number;
  finWidthNm: number;
  gatePitchNm: number;
  gateLengthNm: number;
  siteWidthUm: number;
  library: { cells: number; strips: number; finsPerStrip: [number, number][] };
}

export interface ProcessGcd {
  process: ProcessId;
  cells: number;
  flops: number;
  nets: number;
  dieUm: [number, number];
  dieAreaUm2: number;
  cellAreaUm2: number;
  /** Conditions of the typical library the layout was timed with */
  corner: { voltageV: number; temperatureC: number };
  /** The clock the flow was asked for */
  clockNs: number;
  /** The shortest clock the finished layout meets */
  minPeriodNs: number;
  fmaxMhz: number;
  /** At the clock the flow was asked for */
  powerMw: number;
  leakageNw: number;
  wireUm: number;
  vias: number;
  layers: { name: string; direction: 'horizontal' | 'vertical'; wireUm: number; wrongWayUm: number; segments: number; wrongWaySegments: number }[];
  /** Left, bottom, width, height of every cell but the fillers, in nm */
  cellBoxes: number[];
  /** Both ends of every wire segment in nm: with and against the preferred direction of its layer */
  wires: { right: number[]; wrong: number[] };
}

export interface ProcessesData {
  source: { tools: string; scripts: string[]; note: string };
  processes: ProcessInfo[];
  cells: { sky130: PlanarCell; asap7: FinCell };
  gcd: ProcessGcd[];
  files: Record<ProcessId, RtlExcerpt>;
}

/* Low-Power Techniques topic (public/data/lowpower/design.json) */

export interface PowerGroup {
  name: 'Sequential' | 'Combinational' | 'Clock';
  /** Spent inside cells when they or their clock pins switch */
  internalMw: number;
  /** Spent charging the wires and pins the cells drive */
  switchingMw: number;
  totalMw: number;
}

export interface PowerTable {
  totalMw: number;
  leakageNw: number;
  groups: PowerGroup[];
}

/** One clock gate as synthesis made it, with the copies the clock tree builder split it into. */
export interface ClockGateGroup {
  name: string;
  /** Copies of the gate in the finished layout */
  gates: number;
  /** Flip-flops the gated clock reaches */
  flops: number;
  /** Share of clock edges the timer expects the gate to let through */
  share: number;
  /** The enable is tied to 0 or 1 and never changes */
  constant: boolean;
}

export interface GatingVariant {
  id: 'plain' | 'gated';
  label: string;
  clockNs: number;
  slackNs: number;
  minPeriodNs: number;
  cells: number;
  cellAreaUm2: number;
  utilization: number;
  wireUm: number;
  flops: number;
  /** Library cell of the flip-flops, most used first */
  flopCells: [string, number][];
  gatedFlops: number;
  /** Clock gating cells in the finished layout */
  gateCells: number;
  gatesAtSynthesis: number;
  /** What the clock tree builder reported doing to the gates */
  split: { from: number; into: number } | null;
  gateGroups: ClockGateGroup[];
  /** Clock buffers and inverters */
  clockCells: number;
  /** With the timer's own estimate of how often each enable is high */
  power: PowerTable;
  /** The same layout with every enable set high for a stated share of cycles */
  whatIf: { share: number; power: PowerTable } | null;
  /** Internal and switching power of the flip-flops, the clock gates, and the clock buffers */
  flopPowerMw: number;
  gatePowerMw: number;
  clockCellPowerMw: number;
  dieNm: [number, number];
  /** Left, bottom, width, height in nm, then the index of the gate group in front of the flip-flop or -1 */
  flopBoxes: number[];
  /** Left, bottom, width, height in nm, then the index of the gate group */
  gateBoxes: number[];
}

export interface GatingData {
  design: string;
  variants: [GatingVariant, GatingVariant];
  cellAreasUm2: Record<'edfxtp_1' | 'dfxtp_1' | 'dlclkp_1', number>;
}

export interface PowerDomainsData {
  design: string;
  block: string;
  clockNs: number;
  dieNm: [number, number];
  coreNm: [number, number, number, number];
  /** The area given to the block that can be switched off */
  regionNm: [number, number, number, number];
  domains: { name: string; elements: string }[];
  /** Left, bottom, width, height in nm, then 0 for the wrapper, 1 for the block, 2 for an isolation cell */
  cellBoxes: number[];
  pins: { name: string; dir: 'in' | 'out'; x: number; y: number; added: boolean }[];
  counts: {
    cellsBefore: number;
    cellsAfter: number;
    portsBefore: number;
    portsAfter: number;
    block: number;
    wrapper: number;
    isolation: number;
    isolationInsideRegion: number;
  };
  /** Outputs of the block that received an isolation cell */
  isolated: string[];
  isolationCell: { name: string; areaUm2: number; function: string };
  leakageNw: { block: number; isolation: number; wrapper: number };
  power: PowerTable;
  /** What the SKY130 library offers for switched and mixed supplies */
  library: {
    cells: number;
    isolationCells: number;
    levelShifters: number;
    keepAliveCells: number;
    clockGates: number;
    switchCells: number;
    levelShifter: { name: string; areaUm2: number; supplyPins: string[]; inputRangeV: [number, number] };
    inverterAreaUm2: number;
  };
}

export interface SupplyPoint {
  supplyV: number;
  delayPs: number;
  energyFj: number;
  leakagePw: number;
  /** Each against the value at the nominal supply */
  delayRatio: number;
  energyRatio: number;
  leakageRatio: number;
}

export interface SupplyData {
  cell: string;
  temperatureC: number;
  nominalV: number;
  fanout: number;
  points: SupplyPoint[];
}

export type VtId = 'RVT' | 'LVT' | 'SLVT';

export interface VtRun {
  id: 'rvt' | 'lvt' | 'slvt' | 'mixed';
  label: string;
  offered: VtId[];
  /** Logic cells: fillers and well taps left out */
  cells: number;
  byFlavour: Record<VtId, number>;
  clockPs: number;
  minPeriodPs: number;
  fmaxMhz: number;
  powerMw: number;
  leakageNw: number;
  /** Worst setup slack in the flow's own final report, at the corner the flow works in */
  flowWorstSlackPs: number;
  dieNm: [number, number];
  /** Left, bottom, width, height in nm, then the index of the flavour */
  cellBoxes: number[];
}

export interface VtData {
  design: string;
  process: string;
  corner: { voltageV: number; temperatureC: number };
  flavours: { id: VtId; name: string; inverter: { cell: string; areaUm2: number; leakagePw: number; delayPs: number; slewPs: number; loadFf: number } }[];
  runs: VtRun[];
}

export interface LowPowerData {
  source: { tools: string; scripts: string[]; note: string };
  gating: GatingData;
  domains: PowerDomainsData;
  supply: SupplyData;
  vt: VtData;
  files: Record<'upf' | 'report' | 'netlist' | 'liberty', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Design for Test                                                             */
/* -------------------------------------------------------------------------- */

/** How many faults a test has caught after a number of tester clock cycles. */
export interface FaultPoint {
  /** Scan patterns applied so far. Absent for a test through the pins. */
  patterns?: number;
  cycles: number;
  caught: number;
}

/** Stuck-at faults of one routed netlist and what three kinds of test catch, from the course's own simulator. */
export interface FaultCount {
  design: string;
  logicCells: number;
  flops: number;
  inputPins: number;
  outputPins: number;
  faults: number;
  /** Clock cycles one scan pattern costs: one for each flip-flop on the longest chain, and one to capture */
  patternCycles: number;
  /** Scan with random patterns */
  random: FaultPoint[];
  /** Scan with one pattern worked out for each fault still free */
  computed: { patterns: number; cycles: number; caught: number; /** Faults caught after each pattern */ curve: number[] };
  /** Random values on the input pins on every cycle, with no scan */
  functional: FaultPoint[];
  /** Faults the test through the pins had not caught at its end, although a scan pattern catches them */
  functionalMissedCatchable: number;
}

export interface TestFaultsData extends FaultCount {
  clockCells: number;
  /** Faults that a solver proved no scan pattern can catch */
  impossible: { faults: number; neverDiffers: number; tieCells: number; neverSeen: number };
  /** What the random patterns left, and the computed patterns that finish the job */
  topUp: {
    randomPatterns: number;
    missed: number;
    catchable: number;
    patterns: number;
    hardest: { cell: string; kind: string; faults: number; reads: string[] }[];
  };
  scanOnly: number;
}

export interface CoreFaultsData extends FaultCount {
  impossible: {
    faults: number;
    neverDiffers: number;
    neverSeen: number;
    /** Faults on the flip-flops of register 0 and on the cells that tie their enables low */
    registerZero: number;
    registerZeroFlops: number;
  };
  topUp: { randomPatterns: number; patterns: number };
}

export interface ScanBuild {
  id: 'plain' | 'scan';
  label: string;
  clockNs: number;
  minPeriodNs: number;
  setupSlackNs: number;
  holdSlackNs: number;
  /** Least hold margin among paths that end at a data input of a flip-flop */
  dataHoldNs: number | null;
  /** Least hold margin among paths that end at a scan input. Null without scan. */
  scanHoldNs: number | null;
  /** Setup time of the flip-flop at the end of the slowest path */
  librarySetupNs: number;
  worstEndpointCell: string;
  cells: number;
  cellAreaUm2: number;
  utilization: number;
  wireUm: number;
  flops: number;
  flopCells: [string, number][];
  flopAreaUm2: number;
  holdBuffers: number;
  dieNm: [number, number];
}

export interface ScanPort {
  name: string;
  /** Centre of the pin, nm */
  x: number;
  y: number;
  /** For an output: the flip-flop that drives it */
  from: string;
  buffers: number;
  /** True when the chain ends at an output pin the design already had */
  shared?: boolean;
}

export interface ScanChain {
  in: ScanPort;
  out: ScanPort;
  /** Flip-flops in chain order, as positions in the flat box list */
  order: number[];
  /** Length of the straight hops from flip-flop to flip-flop in chain order, um */
  hopsUm: number;
  /** The same flip-flops chained in the order of their names */
  nameOrder: number[];
  nameHopsUm: number;
}

export interface ScanDesign {
  id: 'gcd' | 'core';
  design: string;
  builds: [ScanBuild, ScanBuild];
  chains: ScanChain[];
  enable: ScanPort;
  /** Whether the timer finds any constrained path through the scan enable pins */
  enableTimed: boolean;
  chainsAllowed: number;
  pinsAdded: number;
  buffersOnChain: number;
  /** Flat list, six numbers for each flip-flop: x, y, width, height in nm, chain, position on the chain */
  flopBoxes: number[];
  flopNames?: string[];
}

/** One computed pattern taken through the gcd scan chain. Bit lists are in chain order unless noted. */
export interface ScanPatternData {
  load: number[];
  capture: number[];
  /** Bits in the order they leave the scan output: the last flip-flop on the chain first */
  stream: number[];
  inputs: { reqMsg: number; reqVal: number; reset: number; respRdy: number };
  outputs: { respMsg: number; reqRdy: number; respVal: number };
  /** Faults that this one pattern exposes by itself */
  caught: number;
  cycles: number;
}

export interface ScanFlopKind {
  name: string;
  areaUm2: number;
  pins: number;
  nextState: string;
}

export interface TestData {
  source: { tools: string; scripts: string[]; note: string };
  faults: TestFaultsData;
  coreFaults: CoreFaultsData;
  flipFlops: { plain: ScanFlopKind; scan: ScanFlopKind }[];
  designs: ScanDesign[];
  pattern: ScanPatternData;
  check: { message: string; inputsBefore: number; inputsAfter: number; matched: number };
  files: Record<'script' | 'plan' | 'def' | 'liberty', RtlExcerpt>;
}

/* -------------------------------------------------------------------------- */
/* Tapeout: the layout stream, and one window of it                            */
/* -------------------------------------------------------------------------- */

/** One layer and purpose of a layout stream, with the shapes on it counted by who drew them */
export interface StreamLayer {
  name: string;
  purpose: string;
  /** Layer and datatype numbers, as "68/20" */
  gds: string;
  library: number;
  router: number;
}

export interface StreamStats {
  id: 'gcd' | 'core';
  name: string;
  dieUm: number;
  fileBytes: number;
  cellsDefined: number;
  libraryCells: number;
  viaCells: number;
  /** Placements of library cells in the design, fillers included */
  placed: number;
  logicCells: number;
  fillerCells: number;
  viaReferences: number;
  wires: number;
  /** Shapes once every placement is counted: a cell placed twice counts twice */
  shapes: number;
  libraryShapes: number;
  routerShapes: number;
  labels: number;
  mostPlaced: { cell: string; count: number; shapes: number };
  layers: StreamLayer[];
}

export interface StreamWindow {
  originUm: [number, number];
  sizeNm: [number, number];
  /** Outlines in nanometers from the corner of the window: x0, y0, x1, y1 */
  cells: { kind: string; filler: boolean; box: [number, number, number, number]; cut: boolean }[];
  /** Shapes are flat lists of x, y pairs in nanometers from the corner of the window */
  layers: { name: string; narrowestNm: number | null; library: number[][]; router: number[][] }[];
  shapes: { library: number; router: number };
}

export interface TapeoutData {
  source: { tools: string; scripts: string[]; note: string };
  streams: StreamStats[];
  libraryFile: { fileBytes: number; cells: number };
  records: { total: number; kinds: Record<string, number> };
  window: StreamWindow;
  fill: { total: number; layers: { name: string; shapes: number }[]; fileBytes: number; shapes: number };
  files: Record<'script' | 'def' | 'stream' | 'log', RtlExcerpt>;
}
