import { useId, type CSSProperties } from 'react';
import {
  ACCENTS,
  INK,
  LAYOUT,
  SILICON_MATERIALS,
  SURFACES,
  TYPOGRAPHY,
  buildIsoBoxFaces,
  formatSvgPoints,
  frontWallTiltDeg,
  projectIso,
  type BoxBounds3D,
  type IsoFacePalette,
  type IsoProjectionConfig,
} from '../../design-system';

export interface MosfetLayers {
  doped: boolean;
  oxide: boolean;
  poly: boolean;
  contacts: boolean;
}

export interface MosfetMasks {
  poly: boolean;
  oxide: boolean;
  channel: boolean;
  field: boolean;
}

export type MosfetView = 'iso' | 'section';

interface MosfetStageProps {
  view: MosfetView;
  layers: MosfetLayers;
  masks: MosfetMasks;
  vgs: number;
  vds: number;
  vth: number;
  /** Knee of the simulated output curve at this gate voltage */
  kneeV: number;
  /** 0..1 share of the maximum on-current, drives electron speed */
  currentShare: number;
  /** Show live terminal voltages on the contact tags */
  showBias: boolean;
  vddV: number;
}

/* World geometry: x is source to drain, y is depth (y = 5 is the cut face), z is height */
const DEPTH = 5;
const SURFACE_Z = 2.2;
const WELL_FLOOR_Z = 1.25;
const SOURCE = { x0: 0.6, x1: 3.2 };
const DRAIN = { x0: 6.8, x1: 9.4 };
const OXIDE: BoxBounds3D = { x0: 3.05, x1: 6.95, y0: 0, y1: DEPTH, z0: SURFACE_Z, z1: 2.5 };
const POLY: BoxBounds3D = { x0: 3.2, x1: 6.8, y0: 0, y1: DEPTH, z0: 2.5, z1: 3.55 };
const SUBSTRATE: BoxBounds3D = { x0: 0, x1: 10, y0: 0, y1: DEPTH, z0: 0, z1: SURFACE_Z };
const SOURCE_PLUG: BoxBounds3D = { x0: 1.4, x1: 2.4, y0: 1.8, y1: 3.2, z0: SURFACE_Z, z1: 3.5 };
const DRAIN_PLUG: BoxBounds3D = { x0: 7.6, x1: 8.6, y0: 1.8, y1: 3.2, z0: SURFACE_Z, z1: 3.5 };
const GATE_PLUG: BoxBounds3D = { x0: 4.5, x1: 5.5, y0: 1.8, y1: 3.2, z0: 3.55, z1: 4.2 };

const ISO_VIEW: IsoProjectionConfig = { originX: 240, originY: 236, ux: 36, uy: 7.5, vx: -22, vy: 17.5, zy: -31 };
const SECTION_VIEW: IsoProjectionConfig = { originX: 70, originY: 366, ux: 56, uy: 0, vx: 0, vy: 0, zy: -58 };

const STROKE = SURFACES.inkLine;
const STROKE_W = LAYOUT.isoStrokeWidthPx;

function Block({
  bounds,
  palette,
  cfg,
  flat,
  fillOpacity = 1,
  className,
}: {
  bounds: BoxBounds3D;
  palette: IsoFacePalette;
  cfg: IsoProjectionConfig;
  flat: boolean;
  fillOpacity?: number;
  className?: string;
}) {
  const faces = buildIsoBoxFaces(bounds, cfg);
  const common = { stroke: STROKE, strokeWidth: STROKE_W, strokeLinejoin: 'round' as const, fillOpacity };
  return (
    <g className={className}>
      {!flat && <polygon points={faces.right} fill={palette.right ?? 'none'} {...common} />}
      <polygon points={faces.front} fill={palette.front ?? 'none'} {...common} />
      {!flat && <polygon points={faces.top} fill={palette.top ?? 'none'} {...common} />}
    </g>
  );
}

/** Rounded-bottom tub drawn on the cut face (used for implanted wells and depletion halos). */
function tubPath(
  cfg: IsoProjectionConfig,
  x0: number,
  x1: number,
  zFloor: number,
  radius: number,
): string {
  const p = (x: number, z: number) => {
    const pt = projectIso(x, DEPTH, z, cfg);
    return `${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
  };
  return [
    `M ${p(x0, SURFACE_Z)}`,
    `L ${p(x1, SURFACE_Z)}`,
    `L ${p(x1, zFloor + radius)}`,
    `Q ${p(x1, zFloor)} ${p(x1 - radius, zFloor)}`,
    `L ${p(x0 + radius, zFloor)}`,
    `Q ${p(x0, zFloor)} ${p(x0, zFloor + radius)}`,
    'Z',
  ].join(' ');
}

function TerminalTag({
  x,
  y,
  anchorX,
  anchorY,
  name,
  value,
}: {
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  name: string;
  value?: string;
}) {
  const width = value ? 124 : 78;
  return (
    <g>
      <line x1={anchorX} y1={anchorY} x2={x} y2={y + 13} stroke={STROKE} strokeWidth={1.5} />
      <circle cx={anchorX} cy={anchorY} r={3} fill={SURFACES.sheet} stroke={STROKE} strokeWidth={1.5} />
      <rect
        x={x - width / 2}
        y={y - 13}
        width={width}
        height={26}
        rx={8}
        fill={SURFACES.sheet}
        stroke={STROKE}
        strokeWidth={1.5}
      />
      <text
        x={x}
        y={y + 4.5}
        textAnchor="middle"
        fontFamily={TYPOGRAPHY.mono}
        fontSize={12}
        fontWeight={700}
        fill={INK.primary}
      >
        {name}
        {value && (
          <tspan fontWeight={600} fill={INK.muted}>
            {`  ${value}`}
          </tspan>
        )}
      </text>
    </g>
  );
}

export function MosfetStage({
  view,
  layers,
  masks,
  vgs,
  vds,
  vth,
  kneeV,
  currentShare,
  showBias,
  vddV,
}: MosfetStageProps) {
  const uid = useId().replace(/:/g, '');
  const cfg = view === 'iso' ? ISO_VIEW : SECTION_VIEW;
  const flat = view === 'section';
  const tilt = frontWallTiltDeg(cfg);
  const P = (x: number, y: number, z: number) => projectIso(x, y, z, cfg);
  const face = (x: number, z: number) => P(x, DEPTH, z);

  const gateBuilt = layers.doped && layers.oxide && layers.poly;
  const overdrive = Math.max(0, vgs - vth);
  const conducting = gateBuilt && overdrive > 0;
  const pinched = conducting && kneeV > 0 && vds >= kneeV;
  const pinchRetreat = pinched ? 0.75 * Math.min(1, (vds - kneeV) / Math.max(0.05, vddV - kneeV)) : 0;
  const channelEndX = DRAIN.x0 - pinchRetreat;
  const depthAtSource = 0.14 + 0.26 * Math.min(1, overdrive / Math.max(0.1, vddV - vth));
  const squeeze = kneeV > 0 ? Math.min(1, vds / kneeV) : 0;
  const depthAtEnd = pinched ? 0.02 : depthAtSource * (1 - 0.88 * squeeze);

  const drainHalo = 0.16 + 0.34 * Math.min(1, vds / vddV);
  const sourceHalo = 0.16;

  const showChannel = conducting && masks.channel;
  const showElectrons = showChannel && vds > 0.02;
  const showField = gateBuilt && masks.field && masks.oxide && vgs > 0.04;

  /* Channel wedge on the cut face */
  const channelFront = formatSvgPoints([
    face(SOURCE.x1, SURFACE_Z),
    face(channelEndX, SURFACE_Z),
    face(channelEndX, SURFACE_Z - depthAtEnd),
    face(SOURCE.x1, SURFACE_Z - depthAtSource),
  ]);
  const channelTop = formatSvgPoints([
    P(SOURCE.x1, 0, SURFACE_Z),
    P(channelEndX, 0, SURFACE_Z),
    P(channelEndX, DEPTH, SURFACE_Z),
    P(SOURCE.x1, DEPTH, SURFACE_Z),
  ]);

  /* Electron drift path (straight in screen space for both projections) */
  const eStart = face(SOURCE.x1 - 0.15, SURFACE_Z - Math.max(0.07, depthAtSource * 0.5));
  const eEnd = face(DRAIN.x0 + 0.25, SURFACE_Z - 0.08);
  const electronCount = 4 + Math.round(5 * Math.min(1, currentShare));
  const driftSeconds = Math.max(0.75, 3.2 - 2.5 * Math.min(1, currentShare));

  const wellTop = (x0: number, x1: number) =>
    formatSvgPoints([P(x0, 0, SURFACE_Z), P(x1, 0, SURFACE_Z), P(x1, DEPTH, SURFACE_Z), P(x0, DEPTH, SURFACE_Z)]);

  const fieldXs = [3.55, 4.13, 4.71, 5.29, 5.87, 6.45];
  const fieldOpacity = 0.3 + 0.7 * Math.min(1, vgs / vddV);

  const latticeOrigin = P(0, DEPTH, 0);
  const substrateFaces = buildIsoBoxFaces(SUBSTRATE, cfg);

  const sourceTop = P(1.9, 2.5, 3.5);
  const gateTop = P(5, 2.5, 4.2);
  const drainTop = P(8.1, 2.5, 3.5);
  const tagLift = flat ? { source: 50, gate: 48, drain: 50 } : { source: 52, gate: 76, drain: 84 };

  const frontLabel = (x: number, z: number, text: string, fill: string, anchor: 'start' | 'middle' = 'middle') => {
    const pt = face(x, z);
    return (
      <text
        x={pt.x}
        y={pt.y}
        transform={`rotate(${tilt.toFixed(2)} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`}
        textAnchor={anchor}
        fontFamily={TYPOGRAPHY.mono}
        fontSize={12}
        fontWeight={700}
        fill={fill}
      >
        {text}
      </text>
    );
  };

  const dimA = face(POLY.x0, 0.62);
  const dimB = face(POLY.x1, 0.62);

  return (
    <svg
      viewBox={flat ? '46 44 608 340' : '108 84 514 334'}
      role="img"
      aria-label={`${flat ? 'Front cross-section' : 'Isometric cutaway'} of an NMOS transistor${
        showBias ? `, gate at ${vgs.toFixed(2)} volts, drain at ${vds.toFixed(2)} volts` : ''
      }`}
      className="block h-[clamp(280px,46vh,520px)] w-full select-none"
    >
      <defs>
        <pattern
          id={`${uid}-lattice`}
          width="0.4"
          height="0.4"
          patternUnits="userSpaceOnUse"
          patternTransform={`matrix(${cfg.ux} ${cfg.uy} 0 ${cfg.zy} ${latticeOrigin.x} ${latticeOrigin.y})`}
        >
          <circle cx="0.2" cy="0.2" r="0.034" fill={SILICON_MATERIALS.substrate.right} />
        </pattern>
        <marker id={`${uid}-arrow`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M 0 0.5 L 10 5 L 0 9.5 Z" fill={ACCENTS.fieldArrow} />
        </marker>
      </defs>

      {/* Hard offset shadow under the wafer block (isometric only) */}
      {!flat && (
        <polygon
          points={formatSvgPoints([
            P(0, DEPTH, 0),
            P(10, DEPTH, 0),
            P(10, 0, 0),
            { x: P(10, 0, 0).x, y: P(10, 0, 0).y + 8 },
            { x: P(10, DEPTH, 0).x, y: P(10, DEPTH, 0).y + 8 },
            { x: P(0, DEPTH, 0).x, y: P(0, DEPTH, 0).y + 8 },
          ])}
          fill={SURFACES.sheetShadow}
        />
      )}

      {/* 1. P-type substrate */}
      <Block bounds={SUBSTRATE} palette={SILICON_MATERIALS.substrate} cfg={cfg} flat={flat} />
      <polygon points={substrateFaces.front} fill={`url(#${uid}-lattice)`} pointerEvents="none" />

      {/* 2. Implanted N+ source and drain, with their depletion halos */}
      {layers.doped && (
        <g className="ds-layer-in">
          <path
            d={tubPath(cfg, SOURCE.x0 - sourceHalo, SOURCE.x1 + sourceHalo, WELL_FLOOR_Z - sourceHalo, 0.5)}
            fill={SURFACES.sheet}
            fillOpacity={0.55}
            stroke={INK.separator}
            strokeWidth={1.2}
            strokeDasharray="4 4"
          />
          <path
            d={tubPath(cfg, DRAIN.x0 - drainHalo, DRAIN.x1 + drainHalo * 0.6, WELL_FLOOR_Z - drainHalo, 0.5)}
            fill={SURFACES.sheet}
            fillOpacity={0.55}
            stroke={INK.separator}
            strokeWidth={1.2}
            strokeDasharray="4 4"
          />
          {!flat && (
            <>
              <polygon points={wellTop(SOURCE.x0, SOURCE.x1)} fill={SILICON_MATERIALS.nWell.top} stroke={STROKE} strokeWidth={STROKE_W} strokeLinejoin="round" />
              <polygon points={wellTop(DRAIN.x0, DRAIN.x1)} fill={SILICON_MATERIALS.nWell.top} stroke={STROKE} strokeWidth={STROKE_W} strokeLinejoin="round" />
            </>
          )}
          <path d={tubPath(cfg, SOURCE.x0, SOURCE.x1, WELL_FLOOR_Z, 0.34)} fill={SILICON_MATERIALS.nWell.front} stroke={STROKE} strokeWidth={STROKE_W} strokeLinejoin="round" />
          <path d={tubPath(cfg, DRAIN.x0, DRAIN.x1, WELL_FLOOR_Z, 0.34)} fill={SILICON_MATERIALS.nWell.front} stroke={STROKE} strokeWidth={STROKE_W} strokeLinejoin="round" />
          {frontLabel((SOURCE.x0 + SOURCE.x1) / 2, 1.58, 'N+', INK.skyLabel)}
          {frontLabel((DRAIN.x0 + DRAIN.x1) / 2, 1.58, 'N+', INK.skyLabel)}
        </g>
      )}

      {frontLabel(0.3, 0.26, 'P-TYPE SILICON', INK.substrateLabel, 'start')}

      {/* 3. Inversion channel */}
      {showChannel && (
        <g>
          {!flat && (
            <polygon points={channelTop} fill={SILICON_MATERIALS.channel.top} stroke={STROKE} strokeWidth={1.2} strokeLinejoin="round" />
          )}
          <polygon points={channelFront} fill={SILICON_MATERIALS.channel.front} stroke={STROKE} strokeWidth={1.4} strokeLinejoin="round" />
        </g>
      )}

      {/* 4. Source contact sits behind the gate stack in painter's order */}
      {layers.contacts && (
        <Block bounds={SOURCE_PLUG} palette={SILICON_MATERIALS.metal} cfg={cfg} flat={flat} className="ds-layer-in" />
      )}

      {/* 5. Gate oxide */}
      {layers.oxide && masks.oxide && (
        <Block
          bounds={OXIDE}
          palette={SILICON_MATERIALS.oxide}
          cfg={cfg}
          flat={flat}
          fillOpacity={SILICON_MATERIALS.oxide.opacity}
          className="ds-layer-in"
        />
      )}

      {/* Electrons drifting source to drain along the cut face */}
      {showElectrons && (
        <g>
          {Array.from({ length: electronCount }, (_, i) => (
            <circle
              key={`${electronCount}-${i}`}
              cx={eStart.x}
              cy={eStart.y}
              r={3.3}
              fill={ACCENTS.mintDeep}
              stroke={SURFACES.sheet}
              strokeWidth={1.3}
              className="ds-electron"
              style={
                {
                  '--edx': `${(eEnd.x - eStart.x).toFixed(1)}px`,
                  '--edy': `${(eEnd.y - eStart.y).toFixed(1)}px`,
                  animationDuration: `${driftSeconds.toFixed(2)}s`,
                  animationDelay: `${(-(i / electronCount) * driftSeconds).toFixed(2)}s`,
                } as CSSProperties
              }
            />
          ))}
        </g>
      )}

      {/* 6. Polysilicon gate */}
      {layers.poly && masks.poly && (
        <g className="ds-layer-in">
          <Block bounds={POLY} palette={SILICON_MATERIALS.poly} cfg={cfg} flat={flat} />
          {frontLabel((POLY.x0 + POLY.x1) / 2, 2.9, 'POLY GATE', INK.primary)}
        </g>
      )}

      {/* Vertical gate field through the oxide */}
      {showField &&
        fieldXs.map((fx) => {
          const a = face(fx, 2.5);
          const b = face(fx, SURFACE_Z - 0.3);
          return (
            <line
              key={fx}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={ACCENTS.fieldArrow}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={fieldOpacity}
              markerEnd={`url(#${uid}-arrow)`}
            />
          );
        })}

      {/* 7. Gate and drain contacts sit in front of the gate stack */}
      {layers.contacts && (
        <g className="ds-layer-in">
          {layers.poly && masks.poly && (
            <Block bounds={GATE_PLUG} palette={SILICON_MATERIALS.metal} cfg={cfg} flat={flat} />
          )}
          <Block bounds={DRAIN_PLUG} palette={SILICON_MATERIALS.metal} cfg={cfg} flat={flat} />
        </g>
      )}

      {/* Channel length dimension (cross-section only) */}
      {flat && layers.poly && (
        <g>
          <line x1={dimA.x} y1={dimA.y} x2={dimB.x} y2={dimB.y} stroke={INK.muted} strokeWidth={1.3} />
          <line x1={dimA.x} y1={dimA.y - 6} x2={dimA.x} y2={dimA.y + 6} stroke={INK.muted} strokeWidth={1.3} />
          <line x1={dimB.x} y1={dimB.y - 6} x2={dimB.x} y2={dimB.y + 6} stroke={INK.muted} strokeWidth={1.3} />
          <text
            x={(dimA.x + dimB.x) / 2}
            y={dimA.y + 20}
            textAnchor="middle"
            fontFamily={TYPOGRAPHY.mono}
            fontSize={12}
            fontWeight={600}
            fill={INK.muted}
          >
            L = 150 nm (SKY130)
          </text>
        </g>
      )}

      {/* Terminal tags */}
      {layers.contacts && (
        <g>
          <TerminalTag
            x={sourceTop.x}
            y={sourceTop.y - tagLift.source}
            anchorX={sourceTop.x}
            anchorY={sourceTop.y}
            name="SOURCE"
            value={showBias ? '0.00 V' : undefined}
          />
          {layers.poly && masks.poly && (
            <TerminalTag
              x={gateTop.x}
              y={gateTop.y - tagLift.gate}
              anchorX={gateTop.x}
              anchorY={gateTop.y}
              name="GATE"
              value={showBias ? `${vgs.toFixed(2)} V` : undefined}
            />
          )}
          <TerminalTag
            x={drainTop.x + (flat ? 0 : 26)}
            y={drainTop.y - tagLift.drain}
            anchorX={drainTop.x}
            anchorY={drainTop.y}
            name="DRAIN"
            value={showBias ? `${vds.toFixed(2)} V` : undefined}
          />
        </g>
      )}
    </svg>
  );
}
