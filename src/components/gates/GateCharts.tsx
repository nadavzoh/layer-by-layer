import type { FlopWindowSweep, GateTransition } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';
import { ChartShell, axisText, linePath, scale, type Frame } from '../transistor/DeviceCharts';

const INPUT_COLOR = ACCENTS.amberDeep;
const OUTPUT_COLOR = ACCENTS.mintDeep;

function crossingTime(xs: readonly number[], ys: readonly number[], level: number): number | null {
  for (let i = 1; i < xs.length; i += 1) {
    const y0 = ys[i - 1];
    const y1 = ys[i];
    if ((y0 - level) * (y1 - level) <= 0 && y0 !== y1) {
      return xs[i - 1] + ((level - y0) / (y1 - y0)) * (xs[i] - xs[i - 1]);
    }
  }
  return null;
}

/** One simulated input edge and the output's response, with the 50% to 50% delay marked. */
export function TransitionChart({ transition, vddV }: { transition: GateTransition; vddV: number }) {
  const f: Frame = { w: 560, h: 300, pl: 58, pr: 20, pt: 18, pb: 46 };
  const tMax = 600;
  const sx = scale([0, tMax], [f.pl, f.w - f.pr]);
  const sy = scale([-0.2, 2.0], [f.h - f.pb, f.pt]);
  const half = vddV / 2;
  const tIn = crossingTime(transition.tPs, transition.vIn, half);
  const tOut = transition.outputSwitches ? crossingTime(transition.tPs, transition.vOut, half) : null;
  const keep = transition.tPs.map((t) => t <= tMax);
  const xs = transition.tPs.filter((_, i) => keep[i]);
  const vin = transition.vIn.filter((_, i) => keep[i]);
  const vout = transition.vOut.filter((_, i) => keep[i]);
  const rising = transition.to[transition.pin] === 1;

  return (
    <ChartShell
      frame={f}
      label={`Simulated waveform: input ${transition.pin} ${rising ? 'rises' : 'falls'} and the output ${
        transition.outputSwitches ? `responds after ${transition.delayPs} picoseconds` : 'does not change'
      }`}
      xTicks={[0, 100, 200, 300, 400, 500, 600]}
      yTicks={[0, 0.9, 1.8]}
      sx={sx}
      sy={sy}
      xLabel="Time (ps)"
      yLabel="Voltage (V)"
      xFormat={(v) => v.toFixed(0)}
      yFormat={(v) => v.toFixed(1)}
    >
      <line x1={f.pl} y1={sy(half)} x2={f.w - f.pr} y2={sy(half)} stroke={SURFACES.fiducial} strokeWidth={1.3} strokeDasharray="4 4" />
      <path d={linePath(xs, vin, sx, sy)} fill="none" stroke={INPUT_COLOR} strokeWidth={2.4} strokeLinejoin="round" />
      <path d={linePath(xs, vout, sx, sy)} fill="none" stroke={OUTPUT_COLOR} strokeWidth={2.8} strokeLinejoin="round" />
      <text x={f.w - f.pr - 6} y={sy(vin[vin.length - 1]) + (rising ? 16 : -8)} textAnchor="end" {...axisText} fontWeight={700} fill={INPUT_COLOR}>
        {`input ${transition.pin}`}
      </text>
      <text
        x={f.w - f.pr - 6}
        y={sy(vout[vout.length - 1]) + (vout[vout.length - 1] > half ? (rising && !transition.outputSwitches ? 32 : 16) : -8)}
        textAnchor="end"
        {...axisText}
        fontWeight={700}
        fill={OUTPUT_COLOR}
      >
        output Y
      </text>
      {tIn !== null && tOut !== null && (
        <g>
          <line x1={sx(tIn)} y1={sy(half) - 30} x2={sx(tIn)} y2={sy(half) + 30} stroke={INK.primary} strokeWidth={1.5} />
          <line x1={sx(tOut)} y1={sy(half) - 30} x2={sx(tOut)} y2={sy(half) + 30} stroke={INK.primary} strokeWidth={1.5} />
          <line x1={sx(tIn)} y1={sy(half) + 24} x2={sx(tOut)} y2={sy(half) + 24} stroke={INK.primary} strokeWidth={1.5} />
          <text x={sx(tOut) + 8} y={sy(half) + 28} {...axisText} fontWeight={700} fill={INK.primary}>
            {`${transition.delayPs?.toFixed(0)} ps`}
          </text>
        </g>
      )}
    </ChartShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Stacked waveform strips                                                     */
/* -------------------------------------------------------------------------- */

export interface Strip {
  label: string;
  sublabel?: string;
  color: string;
  xs: readonly number[];
  ys: readonly number[];
}

const STRIP_H = 50;
const STRIP_GAP = 20;

/** Several signals on a shared time axis, one strip each, the way a waveform viewer shows them. */
export function StripChart({
  strips,
  xDomain,
  vMax,
  xTicks,
  xFormat,
  xLabel,
  cursorX,
  bands = [],
  edges = [],
  ariaLabel,
  width = 860,
}: {
  strips: Strip[];
  xDomain: [number, number];
  vMax: number;
  xTicks: number[];
  xFormat: (v: number) => string;
  xLabel: string;
  cursorX?: number;
  /** Shaded time spans drawn behind every strip */
  bands?: { x0: number; x1: number; fill: string }[];
  /** Labelled vertical markers */
  edges?: { x: number; label?: string }[];
  ariaLabel: string;
  width?: number;
}) {
  const pl = 104;
  const pr = 18;
  const pt = 26;
  const pb = 44;
  const h = pt + strips.length * STRIP_H + (strips.length - 1) * STRIP_GAP + pb;
  const sx = scale(xDomain, [pl, width - pr]);
  const bottom = h - pb;

  return (
    <svg viewBox={`0 0 ${width} ${h}`} role="img" aria-label={ariaLabel} className="block h-auto w-full">
      {bands.map((b, i) => (
        <rect key={i} x={sx(b.x0)} y={pt - 8} width={Math.max(0, sx(b.x1) - sx(b.x0))} height={bottom - pt + 8} fill={b.fill} />
      ))}
      {edges.map((e, i) => (
        <g key={i}>
          <line x1={sx(e.x)} y1={pt - 8} x2={sx(e.x)} y2={bottom} stroke={SURFACES.fiducial} strokeWidth={1.3} strokeDasharray="4 4" />
          {e.label && (
            <text x={sx(e.x)} y={pt - 13} textAnchor="middle" {...axisText}>
              {e.label}
            </text>
          )}
        </g>
      ))}
      {strips.map((s, i) => {
        const top = pt + i * (STRIP_H + STRIP_GAP);
        const sy = scale([0, vMax], [top + STRIP_H - 4, top + 4]);
        return (
          <g key={s.label}>
            <line x1={pl} y1={top + STRIP_H} x2={width - pr} y2={top + STRIP_H} stroke={SURFACES.line} strokeWidth={1.2} />
            <text x={pl - 12} y={top + STRIP_H / 2 + (s.sublabel ? -2 : 4)} textAnchor="end" fontFamily={TYPOGRAPHY.mono} fontSize={12.5} fontWeight={700} fill={INK.primary}>
              {s.label}
            </text>
            {s.sublabel && (
              <text x={pl - 12} y={top + STRIP_H / 2 + 14} textAnchor="end" {...axisText} fontSize={11.5}>
                {s.sublabel}
              </text>
            )}
            <path d={linePath(s.xs, s.ys, sx, sy)} fill="none" stroke={s.color} strokeWidth={2.4} strokeLinejoin="round" />
          </g>
        );
      })}
      {xTicks.map((t) => (
        <text key={t} x={sx(t)} y={bottom + 17} textAnchor="middle" {...axisText}>
          {xFormat(t)}
        </text>
      ))}
      <text x={(pl + width - pr) / 2} y={h - 8} textAnchor="middle" {...axisText} fontWeight={600}>
        {xLabel}
      </text>
      {cursorX !== undefined && (
        <line x1={sx(cursorX)} y1={pt - 8} x2={sx(cursorX)} y2={bottom} stroke={INK.primary} strokeWidth={2} />
      )}
    </svg>
  );
}

/* -------------------------------------------------------------------------- */
/* Clock-to-Q delay against data arrival                                       */
/* -------------------------------------------------------------------------- */

/**
 * Clock-to-Q delay of each simulated capture against when the data edge arrived.
 * The delay stretches as the data edge approaches the clock edge, then the capture fails.
 */
export function ClkToQChart({ sweep, offsetPs }: { sweep: FlopWindowSweep; offsetPs: number }) {
  const f: Frame = { w: 560, h: 320, pl: 58, pr: 20, pt: 30, pb: 46 };
  const xMin = -300;
  const xMax = 100;
  const captured = sweep.runs.filter((r) => r.captured && r.clkToQPs !== null && r.offsetPs >= xMin);
  const nominal = sweep.nominalClkToQPs ?? 0;
  const yMin = Math.floor((nominal * 0.8) / 50) * 50;
  const yMax = Math.ceil(Math.max(...captured.map((r) => r.clkToQPs ?? 0), nominal * 1.5) / 50) * 50;
  const sx = scale([xMin, xMax], [f.pl, f.w - f.pr]);
  const sy = scale([yMin, yMax], [f.h - f.pb, f.pt]);
  const boundary = sweep.lastCapturedOffsetPs;
  const setup = sweep.libertySetupPs;
  const hold = sweep.libertyHoldPs;
  const current = sweep.runs.find((r) => r.offsetPs === offsetPs);
  const yTicks: number[] = [];
  for (let v = yMin; v <= yMax; v += 50) yTicks.push(v);

  return (
    <ChartShell
      frame={f}
      label={`Simulated clock-to-Q delay against data arrival time. The delay is ${nominal.toFixed(
        0,
      )} picoseconds for early data, grows as the data edge approaches the clock edge, and the capture fails for data arriving later than ${Math.abs(
        boundary,
      ).toFixed(0)} picoseconds before the clock edge.`}
      xTicks={[-300, -200, -100, 0, 100]}
      yTicks={yTicks}
      sx={sx}
      sy={sy}
      xLabel="Data edge arrives, relative to the clock edge (ps)"
      yLabel="Clock-to-Q delay (ps)"
      xFormat={(v) => (v > 0 ? `+${v}` : v.toFixed(0))}
      yFormat={(v) => v.toFixed(0)}
    >
      {/* Capture fails to the right of the boundary */}
      <rect x={sx(boundary)} y={f.pt} width={sx(xMax) - sx(boundary)} height={f.h - f.pb - f.pt} fill={ACCENTS.rose} opacity={0.55} />
      {/* The window the library forbids */}
      {setup !== null && hold !== null && (
        <rect x={sx(-setup)} y={f.pt} width={sx(hold) - sx(-setup)} height={f.h - f.pb - f.pt} fill={ACCENTS.amber} opacity={0.7} />
      )}
      {setup !== null && (
        <g>
          <line x1={sx(-setup)} y1={f.pt} x2={sx(-setup)} y2={f.h - f.pb} stroke={ACCENTS.amberDeep} strokeWidth={1.6} />
          <text x={sx(-setup) - 6} y={f.pt - 10} textAnchor="end" {...axisText} fontWeight={700} fill={ACCENTS.amberDeep}>
            setup
          </text>
        </g>
      )}
      {hold !== null && (
        <g>
          <line x1={sx(hold)} y1={f.pt} x2={sx(hold)} y2={f.h - f.pb} stroke={ACCENTS.amberDeep} strokeWidth={1.6} />
          <text x={sx(hold) + 6} y={f.pt - 10} {...axisText} fontWeight={700} fill={ACCENTS.amberDeep}>
            hold
          </text>
        </g>
      )}
      <line x1={sx(0)} y1={f.pt} x2={sx(0)} y2={f.h - f.pb} stroke={INK.primary} strokeWidth={1.5} strokeDasharray="5 4" />
      <text x={sx(0) + 6} y={f.h - f.pb - 8} {...axisText} fontWeight={700} fill={INK.primary}>
        clock edge
      </text>
      <text x={sx(xMax) - 6} y={f.pt + 18} textAnchor="end" {...axisText} fontWeight={700} fill={INK.primary}>
        missed
      </text>
      <path
        d={linePath(
          captured.map((r) => r.offsetPs),
          captured.map((r) => r.clkToQPs ?? 0),
          sx,
          sy,
        )}
        fill="none"
        stroke={OUTPUT_COLOR}
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
      {current &&
        (current.captured && current.clkToQPs !== null ? (
          <circle cx={sx(Math.max(xMin, Math.min(xMax, current.offsetPs)))} cy={sy(current.clkToQPs)} r={6.5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.8} />
        ) : (
          <g transform={`translate(${sx(Math.max(xMin, Math.min(xMax, current.offsetPs)))} ${sy(yMin) - 16})`}>
            <line x1={-6} y1={-6} x2={6} y2={6} stroke={INK.primary} strokeWidth={2.6} strokeLinecap="round" />
            <line x1={-6} y1={6} x2={6} y2={-6} stroke={INK.primary} strokeWidth={2.6} strokeLinecap="round" />
          </g>
        ))}
    </ChartShell>
  );
}

/* -------------------------------------------------------------------------- */
/* Delay against load for several drive strengths                              */
/* -------------------------------------------------------------------------- */

export interface DelayCurve {
  id: string;
  label: string;
  loadFf: number[];
  delayPs: number[];
  maxLoadFf: number;
}

/** Library delay against output load, one curve per drive strength, on a log load axis. */
/** Linear interpolation along one row of a library table, the way timing tools read it. */
function tableValue(c: DelayCurve, ff: number): number {
  let i = 0;
  while (i < c.loadFf.length - 2 && ff > c.loadFf[i + 1]) i += 1;
  const t = (ff - c.loadFf[i]) / (c.loadFf[i + 1] - c.loadFf[i]);
  return c.delayPs[i] + (c.delayPs[i + 1] - c.delayPs[i]) * t;
}

export function DelayVsLoadChart({
  curves,
  selectedId,
  loadFf,
  delayPs,
}: {
  curves: DelayCurve[];
  selectedId: string;
  loadFf: number;
  delayPs: number;
}) {
  const f: Frame = { w: 620, h: 340, pl: 58, pr: 56, pt: 18, pb: 46 };
  const xMin = Math.log10(1);
  const xMax = Math.log10(200);
  const yMax = 1100;
  const sx = scale([xMin, xMax], [f.pl, f.w - f.pr]);
  const sy = scale([0, yMax], [f.h - f.pb, f.pt]);
  const lx = (ff: number) => sx(Math.log10(ff));
  const ticks = [1, 2, 5, 10, 20, 50, 100, 200];

  return (
    <ChartShell
      frame={f}
      label={`Library delay against output load for ${curves.length} drive strengths. At ${loadFf.toFixed(
        1,
      )} femtofarads the selected cell takes ${delayPs.toFixed(0)} picoseconds.`}
      xTicks={ticks.map((t) => Math.log10(t))}
      yTicks={[0, 200, 400, 600, 800, 1000]}
      sx={sx}
      sy={sy}
      xLabel="Load on the output (fF, log scale)"
      yLabel="Delay, output rising (ps)"
      xFormat={(v) => String(Math.round(10 ** v))}
      yFormat={(v) => v.toFixed(0)}
    >
      <clipPath id="delay-load-clip">
        <rect x={f.pl} y={f.pt} width={f.w - f.pl - f.pr} height={f.h - f.pt - f.pb} />
      </clipPath>
      {curves.map((c) => {
        const active = c.id === selectedId;
        // Tools interpolate linearly between table points; sample densely so the
        // drawn curve is that interpolation and not a straight line on a log axis.
        const endFf = Math.min(c.loadFf[c.loadFf.length - 1], 10 ** xMax);
        const startFf = Math.max(c.loadFf[0], 10 ** xMin);
        const xs: number[] = [];
        const ys: number[] = [];
        for (let i = 0; i <= 120; i += 1) {
          const ff = startFf * (endFf / startFf) ** (i / 120);
          xs.push(Math.log10(ff));
          ys.push(tableValue(c, ff));
        }
        const endDelay = ys[ys.length - 1];
        return (
          <g key={c.id}>
            <path
              d={linePath(xs, ys, sx, sy)}
              fill="none"
              stroke={active ? OUTPUT_COLOR : SURFACES.fiducial}
              strokeWidth={active ? 3 : 1.6}
              strokeDasharray={active ? undefined : '4 4'}
              strokeLinejoin="round"
              clipPath="url(#delay-load-clip)"
            />
            <text
              x={lx(endFf) + 8}
              y={Math.max(sy(Math.min(endDelay, yMax)) + 4, f.pt + 12)}
              {...axisText}
              fontWeight={700}
              fill={active ? OUTPUT_COLOR : INK.muted}
            >
              {c.label}
            </text>
          </g>
        );
      })}
      <line x1={lx(loadFf)} y1={f.pt} x2={lx(loadFf)} y2={f.h - f.pb} stroke={INK.primary} strokeWidth={1.4} strokeDasharray="5 4" />
      {delayPs <= yMax && (
        <circle cx={lx(loadFf)} cy={sy(delayPs)} r={6.5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.8} />
      )}
    </ChartShell>
  );
}
