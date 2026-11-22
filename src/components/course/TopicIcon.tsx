import {
  IconBatteryEco,
  IconBinaryTree,
  IconBolt,
  IconBuildingFactory2,
  IconCircuitResistor,
  IconCircuitSwitchOpen,
  IconEqual,
  IconFileCode,
  IconHierarchy3,
  IconLayoutBoardSplit,
  IconLayoutGrid,
  IconLogicNand,
  IconMicroscope,
  IconRoute2,
  IconRulerMeasure,
  IconSchema,
  IconShieldCheck,
  IconTestPipe,
  IconTool,
  IconTransform,
  IconWaveSquare,
  IconWavesElectricity,
  type Icon,
} from '@tabler/icons-react';

/* One Tabler outline icon per topic id in src/data/course.ts. A new topic needs an entry here. */
const TOPIC_ICONS: Record<string, Icon> = {
  flow: IconSchema,
  transistors: IconCircuitSwitchOpen,
  gates: IconLogicNand,
  rtl: IconFileCode,
  synthesis: IconTransform,
  equivalence: IconEqual,
  floorplan: IconLayoutBoardSplit,
  placement: IconLayoutGrid,
  'clock-tree': IconBinaryTree,
  routing: IconRoute2,
  extraction: IconCircuitResistor,
  timing: IconWaveSquare,
  noise: IconWavesElectricity,
  power: IconBolt,
  reliability: IconShieldCheck,
  'physical-verification': IconRulerMeasure,
  'late-fixes': IconTool,
  hierarchy: IconHierarchy3,
  'modern-processes': IconMicroscope,
  'low-power': IconBatteryEco,
  test: IconTestPipe,
  tapeout: IconBuildingFactory2,
};

interface TopicIconProps {
  topicId: string;
  size?: number;
  className?: string;
}

/* Decorative: the topic title always sits beside it, so it is hidden from assistive technology. */
export function TopicIcon({ topicId, size = 20, className }: TopicIconProps) {
  const Glyph = TOPIC_ICONS[topicId];
  if (!Glyph) return null;
  return <Glyph size={size} stroke={1.9} className={className} aria-hidden="true" />;
}
