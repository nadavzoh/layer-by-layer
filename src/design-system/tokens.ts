/**
 * Layer by Layer - TypeScript Design Tokens
 *
 * Single typed source of truth for SVG diagrams, Canvas renderers, sparklines,
 * and React components. Mirrors src/design-system/tokens.css and DESIGN.md.
 */

export const SURFACES = {
  canvas: '#EDF3EE',
  sheet: '#FFFFFF',
  draft: '#F7FAF8',
  line: '#CBD7CE',
  inkLine: '#1C2620',
  sheetShadow: '#D2DDD4',
  dotGrid: '#C9D7CD',
  grid2d: '#E0EAE3',
  fiducial: '#7A9484',
} as const;

export const INK = {
  primary: '#18211C',
  body: '#25332B',
  muted: '#3A4B41',
  separator: '#4A5D52',
  substrateLabel: '#2A3A31',
  skyLabel: '#133A63',
  oxideLabel: '#1E5278',
  violetLabel: '#221B4D',
  mintDoneLabel: '#1B421E',
} as const;

export const ACCENTS = {
  mint: '#C6E6AB',
  mintTint: '#ECF7E3',
  mintBorder: '#7BB569',
  mintDoneBorder: '#8FC47D',
  mintDeep: '#246828',
  amber: '#FAD885',
  amberDeep: '#9A5804',
  fieldArrow: '#B86204',
  sky: '#BCE0FD',
  violet: '#E3DAFE',
  violetBg: '#F4F1FF',
  violetBorder: '#B7A8EF',
  rose: '#FDD6DC',
} as const;

export const SCOPE_DARK = {
  bg: '#0B0F17',
  panel: '#111827',
  grid: '#1A2233',
  border: '#263148',
  ink: '#F8FAFC',
  muted: '#B8C4D8',
} as const;

/**
 * Operating regime and signoff status badge tokens.
 */
export const STATUS_BADGES = {
  cutoff: { label: 'CUTOFF', bg: ACCENTS.rose, ink: INK.primary },
  inverted: { label: 'INVERTED', bg: ACCENTS.mint, ink: INK.primary },
  linear: { label: 'LINEAR', bg: ACCENTS.mint, ink: INK.primary },
  saturation: { label: 'SATURATION', bg: ACCENTS.amber, ink: INK.primary },
  pass: { label: 'PASS', bg: ACCENTS.mint, ink: INK.primary },
  warn: { label: 'WARN', bg: ACCENTS.amber, ink: INK.primary },
  fail: { label: 'FAIL', bg: ACCENTS.rose, ink: INK.primary },
} as const;

export type StatusBadgeKey = keyof typeof STATUS_BADGES;

/**
 * 3-face isometric shading ramps for semiconductor fabrication materials.
 * Top (+Z) is lightest, Front (+Y cutaway) is midtone, Right (+X depth) is shaded.
 */
export interface IsoFacePalette {
  readonly top: string | null;
  readonly front: string | null;
  readonly right: string | null;
  readonly opacity?: number;
}

export const SILICON_MATERIALS = {
  substrate: {
    top: '#EFF4F0',
    front: '#DCE5DE',
    right: '#C6D4CA',
  },
  nWell: {
    top: '#C4E3FD',
    front: '#9ACBF9',
    right: '#74B4F2',
  },
  pWell: {
    top: '#FDE4E8',
    front: '#F9C3CC',
    right: '#EE9FAC',
  },
  channel: {
    top: '#8BD987',
    front: '#5BB85D',
    right: '#3E9942',
  },
  oxide: {
    top: '#E0F2FE',
    front: '#BAE6FD',
    right: '#7DD3FC',
    opacity: 0.78,
  },
  poly: {
    top: '#FDE7A9',
    front: '#F8CE6E',
    right: '#E2AC3E',
  },
  metal: {
    top: '#E2E8F0',
    front: '#CBD5E1',
    right: '#94A3B8',
  },
  metal2: {
    top: '#DDD6FE',
    front: '#C4B5FD',
    right: '#A78BFA',
  },
  via: {
    top: '#94A3B8',
    front: '#64748B',
    right: '#475569',
  },
} as const satisfies Record<string, IsoFacePalette>;

export type SiliconMaterialKey = keyof typeof SILICON_MATERIALS;

export const TYPOGRAPHY = {
  display: '"Bricolage Grotesque", system-ui, -apple-system, sans-serif',
  sans: '"DM Sans", system-ui, -apple-system, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
} as const;

export const LAYOUT = {
  maxWidthPx: 1420,
  guideColumnPx: 400,
  gapPx: 18,
  minUiFontPx: 12,
  borderWidthPx: 1.5,
  isoStrokeWidthPx: 1.8,
} as const;

export const RADII = {
  sheet: 18,
  stage: 14,
  tile: 12,
  button: 11,
  control: 9,
  pill: 999,
} as const;

export const SHADOWS = {
  sheet: '0 4px 0 #D2DDD4',
  button: '0 3px 0 #1C2620',
  buttonPressed: '0 1px 0 #1C2620',
  chip: '0 2px 0 #1C2620',
} as const;
