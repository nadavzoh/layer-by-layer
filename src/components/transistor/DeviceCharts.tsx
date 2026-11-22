import type { ReactNode } from 'react';
import type { MosfetSweepsData } from '../../types/chip';
import { ACCENTS, INK, SURFACES, TYPOGRAPHY } from '../../design-system';
import { outputCurveUa } from '../../lib/mosfet';

type NfetData = MosfetSweepsData['nfet'];
type InverterData = MosfetSweepsData['inverter'];

export interface Frame {
  w: number;
  h: number;
  pl: number;
  pr: number;
  pt: number;
  pb: number;
}

export const FRAME: Frame = { w: 560, h: 320, pl: 58, pr: 20, pt: 18, pb: 46 };

export function scale(domain: [number, number], range: [number, number]) {
  const span = domain[1] - domain[0] || 1;
  return (v: number) => range[0] + ((v - domain[0]) / span) * (range[1] - range[0]);
}

export function linePath(xs: readonly number[], ys: readonly number[], sx: (v: number) => number, sy: (v: number) => number) {
  return xs.map((x, i) => `${i === 0 ? 'M' : 'L'} ${sx(x).toFixed(1)} ${sy(ys[i]).toFixed(1)}`).join(' ');
}

export const axisText = {
  fontFamily: TYPOGRAPHY.mono,
  fontSize: 12,
  fill: INK.muted,
} as const;

export function ChartShell({
  frame,
  label,
  xTicks,
  yTicks,
  sx,
  sy,
  xLabel,
  yLabel,
  xFormat,
  yFormat,
  children,
}: {
  frame: Frame;
  label: string;
  xTicks: number[];
  yTicks: number[];
  sx: (v: number) => number;
  sy: (v: number) => number;
  xLabel: string;
  yLabel: string;
  xFormat: (v: number) => string;
  yFormat: (v: number) => string;
  children: ReactNode;
}) {
  const x0 = frame.pl;
  const x1 = frame.w - frame.pr;
  const y0 = frame.h - frame.pb;
  const y1 = frame.pt;
  return (
    <svg viewBox={`0 0 ${frame.w} ${frame.h}`} role="img" aria-label={label} className="block h-auto w-full">
      {yTicks.map((t) => (
        <g key={`y${t}`}>
          <line x1={x0} y1={sy(t)} x2={x1} y2={sy(t)} stroke={SURFACES.grid2d} strokeWidth={1} />
          <text x={x0 - 8} y={sy(t) + 4} textAnchor="end" {...axisText}>
            {yFormat(t)}
          </text>
        </g>
      ))}
      {xTicks.map((t) => (
        <g key={`x${t}`}>
          <line x1={sx(t)} y1={y0} x2={sx(t)} y2={y1} stroke={SURFACES.grid2d} strokeWidth={1} />
          <text x={sx(t)} y={y0 + 17} textAnchor="middle" {...axisText}>
            {xFormat(t)}
          </text>
        </g>
      ))}
      <line x1={x0} y1={y0} x2={x1} y2={y0} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      <line x1={x0} y1={y0} x2={x0} y2={y1} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      <text x={(x0 + x1) / 2} y={frame.h - 8} textAnchor="middle" {...axisText} fontWeight={600}>
        {xLabel}
      </text>
      <text
        x={14}
        y={(y0 + y1) / 2}
        textAnchor="middle"
        transform={`rotate(-90 14 ${(y0 + y1) / 2})`}
        {...axisText}
        fontWeight={600}
      >
        {yLabel}
      </text>
      {children}
    </svg>
  );
}

const FAMILY_VGS = [0.9, 1.2, 1.5, 1.8];

/** Simulated Id versus Vds: ghost family curves, the live curve, knee, and operating point. */
export function OutputCurveChart({
  nfet,
  vgs,
  vds,
  kneeV,
  idUa,
}: {
  nfet: NfetData;
  vgs: number;
  vds: number;
  kneeV: number;
  idUa: number;
}) {
  const f = FRAME;
  const vMax = nfet.vdsAxisV[nfet.vdsAxisV.length - 1];
  const iMax = Math.ceil(nfet.metrics.ionUa / 100) * 100;
  const sx = scale([0, vMax], [f.pl, f.w - f.pr]);
  const sy = scale([0, iMax], [f.h - f.pb, f.pt]);
  const live = outputCurveUa(nfet, vgs);
  const conducting = nfet.metrics.vthV !== null && vgs >= nfet.metrics.vthV;

  return (
    <ChartShell
      frame={f}
      label={`Simulated drain current versus drain voltage at a gate voltage of ${vgs.toFixed(2)} volts`}
      xTicks={[0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8]}
      yTicks={Array.from({ length: iMax / 100 + 1 }, (_, i) => i * 100)}
      sx={sx}
      sy={sy}
      xLabel="Drain voltage Vds (V)"
      yLabel="Drain current Id (uA per um)"
      xFormat={(v) => v.toFixed(1)}
      yFormat={(v) => v.toFixed(0)}
    >
      {FAMILY_VGS.map((g) => {
        const curve = outputCurveUa(nfet, g);
        return (
          <g key={g}>
            <path d={linePath(nfet.vdsAxisV, curve, sx, sy)} fill="none" stroke={SURFACES.fiducial} strokeWidth={1.3} strokeDasharray="3 4" />
            <text x={sx(vMax) - 4} y={sy(curve[curve.length - 1]) - 6} textAnchor="end" {...axisText}>
              {`Vgs ${g.toFixed(1)}`}
            </text>
          </g>
        );
      })}
      {conducting && kneeV > 0 && (
        <g>
          <line x1={sx(kneeV)} y1={f.h - f.pb} x2={sx(kneeV)} y2={f.pt} stroke={ACCENTS.amberDeep} strokeWidth={1.5} strokeDasharray="5 4" />
          <text x={sx(kneeV) + 6} y={f.pt + 12} {...axisText} fill={ACCENTS.amberDeep} fontWeight={700}>
            knee
          </text>
        </g>
      )}
      <path d={linePath(nfet.vdsAxisV, live, sx, sy)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth={2.8} strokeLinejoin="round" />
      <circle cx={sx(vds)} cy={sy(idUa)} r={6.5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.8} />
    </ChartShell>
  );
}

/** Tiny live curve for the instrument strip. */
export function OutputCurveSparkline({ nfet, vgs, vds, idUa }: { nfet: NfetData; vgs: number; vds: number; idUa: number }) {
  const w = 220;
  const h = 58;
  const vMax = nfet.vdsAxisV[nfet.vdsAxisV.length - 1];
  const sx = scale([0, vMax], [6, w - 6]);
  const sy = scale([0, nfet.metrics.ionUa * 1.05], [h - 6, 6]);
  const live = outputCurveUa(nfet, vgs);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="block h-[58px] w-full" role="img" aria-label="Live drain current curve">
      <line x1={6} y1={h - 6} x2={w - 6} y2={h - 6} stroke={SURFACES.line} strokeWidth={1.2} />
      <path d={linePath(nfet.vdsAxisV, outputCurveUa(nfet, vMax), sx, sy)} fill="none" stroke={SURFACES.fiducial} strokeWidth={1.1} strokeDasharray="3 4" />
      <path d={linePath(nfet.vdsAxisV, live, sx, sy)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth={2.4} strokeLinejoin="round" />
      <circle cx={sx(vds)} cy={sy(idUa)} r={5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.6} />
    </svg>
  );
}

/** Simulated Id versus Vgs on a log axis: shows that "off" still leaks. */
export function TransferLogChart({ nfet, vgs }: { nfet: NfetData; vgs: number }) {
  const f = FRAME;
  const xs = nfet.transfer.vgsV;
  const logs = nfet.transfer.idSatA.map((a) => Math.log10(Math.max(a, 1e-14)));
  const sx = scale([0, xs[xs.length - 1]], [f.pl, f.w - f.pr]);
  const sy = scale([-12, -3], [f.h - f.pb, f.pt]);
  const vth = nfet.metrics.vthV ?? 0;

  let idx = 0;
  for (let i = 0; i < xs.length; i += 1) if (xs[i] <= vgs) idx = i;
  const next = Math.min(xs.length - 1, idx + 1);
  const t = next === idx ? 0 : (vgs - xs[idx]) / (xs[next] - xs[idx]);
  const liveLog = logs[idx] + (logs[next] - logs[idx]) * t;

  const units: Record<number, string> = { [-12]: '1 pA', [-9]: '1 nA', [-6]: '1 uA', [-3]: '1 mA' };

  return (
    <ChartShell
      frame={f}
      label="Simulated drain current versus gate voltage on a logarithmic axis"
      xTicks={[0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8]}
      yTicks={[-12, -11, -10, -9, -8, -7, -6, -5, -4, -3]}
      sx={sx}
      sy={sy}
      xLabel="Gate voltage Vgs (V), drain held at 1.8 V"
      yLabel="Drain current Id (log scale)"
      xFormat={(v) => v.toFixed(1)}
      yFormat={(v) => units[v] ?? ''}
    >
      <rect x={sx(0)} y={f.pt} width={sx(vth) - sx(0)} height={f.h - f.pb - f.pt} fill={ACCENTS.rose} opacity={0.35} />
      <text x={sx(0) + 8} y={f.pt + 16} {...axisText} fill={INK.primary} fontWeight={700}>
        below threshold
      </text>
      <line x1={sx(vth)} y1={f.h - f.pb} x2={sx(vth)} y2={f.pt} stroke={SURFACES.inkLine} strokeWidth={1.4} strokeDasharray="5 4" />
      <text x={sx(vth) + 6} y={f.h - f.pb - 8} {...axisText} fill={INK.primary} fontWeight={700}>
        {`Vth ${vth.toFixed(2)} V`}
      </text>
      <path d={linePath(xs, logs, sx, sy)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth={2.8} strokeLinejoin="round" />
      <circle cx={sx(vgs)} cy={sy(liveLog)} r={6.5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.8} />
    </ChartShell>
  );
}

/** Simulated inverter transfer curve with the supply (crowbar) current overlaid. */
export function InverterTransferChart({ inverter, vin }: { inverter: InverterData; vin: number }) {
  const f = FRAME;
  const { vinV, voutV, supplyUa } = inverter.vtc;
  const vdd = inverter.vddV;
  const sx = scale([0, vdd], [f.pl, f.w - f.pr]);
  const sy = scale([0, vdd], [f.h - f.pb, f.pt]);
  const iPeak = inverter.metrics.peakCrowbarUa;
  const si = scale([0, iPeak * 1.6], [f.h - f.pb, f.pt]);
  const vm = inverter.metrics.switchingThresholdV;

  let idx = 0;
  for (let i = 0; i < vinV.length; i += 1) if (vinV[i] <= vin) idx = i;
  const next = Math.min(vinV.length - 1, idx + 1);
  const t = next === idx ? 0 : (vin - vinV[idx]) / (vinV[next] - vinV[idx]);
  const vout = voutV[idx] + (voutV[next] - voutV[idx]) * t;

  const area =
    `M ${sx(vinV[0]).toFixed(1)} ${si(0).toFixed(1)} ` +
    vinV.map((v, i) => `L ${sx(v).toFixed(1)} ${si(supplyUa[i]).toFixed(1)}`).join(' ') +
    ` L ${sx(vinV[vinV.length - 1]).toFixed(1)} ${si(0).toFixed(1)} Z`;

  return (
    <ChartShell
      frame={f}
      label="Simulated inverter output voltage versus input voltage"
      xTicks={[0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8]}
      yTicks={[0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8]}
      sx={sx}
      sy={sy}
      xLabel="Input voltage Vin (V)"
      yLabel="Output voltage Vout (V)"
      xFormat={(v) => v.toFixed(1)}
      yFormat={(v) => v.toFixed(1)}
    >
      <path d={area} fill={ACCENTS.amber} opacity={0.55} stroke={ACCENTS.amberDeep} strokeWidth={1.3} />
      <text x={sx(inverter.metrics.peakCrowbarAtVinV) + 62} y={si(iPeak * 0.62)} {...axisText} fill={ACCENTS.amberDeep} fontWeight={700}>
        <tspan x={sx(inverter.metrics.peakCrowbarAtVinV) + 62}>supply current</tspan>
        <tspan x={sx(inverter.metrics.peakCrowbarAtVinV) + 62} dy={16}>{`peaks at ${iPeak.toFixed(1)} uA`}</tspan>
      </text>
      <line x1={sx(0)} y1={sy(0)} x2={sx(vdd)} y2={sy(vdd)} stroke={SURFACES.fiducial} strokeWidth={1.2} strokeDasharray="3 4" />
      <text x={sx(vdd * 0.97)} y={sy(vdd * 0.97) + 24} textAnchor="end" {...axisText}>
        Vout = Vin
      </text>
      {vm !== null && (
        <circle cx={sx(vm)} cy={sy(vm)} r={4} fill={SURFACES.sheet} stroke={SURFACES.inkLine} strokeWidth={1.5} />
      )}
      <path d={linePath(vinV, voutV, sx, sy)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth={2.8} strokeLinejoin="round" />
      <line x1={sx(vin)} y1={f.h - f.pb} x2={sx(vin)} y2={sy(vout)} stroke={SURFACES.inkLine} strokeWidth={1.2} strokeDasharray="4 4" />
      <circle cx={sx(vin)} cy={sy(vout)} r={6.5} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.8} />
    </ChartShell>
  );
}

/** Simulated inverter switching waveform with both propagation delays marked. */
export function InverterTransientChart({ inverter }: { inverter: InverterData }) {
  const f: Frame = { ...FRAME, w: 760, h: 300 };
  const { tNs, vIn, vOut, tphlPs, tplhPs } = inverter.transient;
  const vdd = inverter.vddV;
  const tMax = tNs[tNs.length - 1];
  const sx = scale([0, tMax], [f.pl, f.w - f.pr]);
  const sy = scale([-0.1, vdd + 0.15], [f.h - f.pb, f.pt]);
  const half = vdd / 2;

  const cross = (ys: number[], from: number, to: number) => {
    for (let i = Math.max(1, from); i < to; i += 1) {
      const a = ys[i - 1] - half;
      const b = ys[i] - half;
      if (a * b <= 0 && a !== b) return tNs[i - 1] + (a / (a - b)) * (tNs[i] - tNs[i - 1]);
    }
    return null;
  };
  const mid = tNs.findIndex((v) => v >= 0.45);
  const marks = [
    { a: cross(vIn, 1, mid), b: cross(vOut, 1, mid), label: tphlPs !== null ? `falls after ${tphlPs.toFixed(0)} ps` : '' },
    { a: cross(vIn, mid, tNs.length), b: cross(vOut, mid, tNs.length), label: tplhPs !== null ? `rises after ${tplhPs.toFixed(0)} ps` : '' },
  ];

  return (
    <ChartShell
      frame={f}
      label="Simulated inverter input and output voltage versus time"
      xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.2]}
      yTicks={[0, 0.9, 1.8]}
      sx={sx}
      sy={sy}
      xLabel="Time (ns)"
      yLabel="Voltage (V)"
      xFormat={(v) => v.toFixed(1)}
      yFormat={(v) => v.toFixed(1)}
    >
      <line x1={f.pl} y1={sy(half)} x2={f.w - f.pr} y2={sy(half)} stroke={SURFACES.fiducial} strokeWidth={1.2} strokeDasharray="3 4" />
      <path d={linePath(tNs, vIn, sx, sy)} fill="none" stroke={INK.skyLabel} strokeWidth={2.2} strokeLinejoin="round" />
      <path d={linePath(tNs, vOut, sx, sy)} fill="none" stroke={ACCENTS.mintDeep} strokeWidth={2.8} strokeLinejoin="round" />
      {marks.map((m) =>
        m.a !== null && m.b !== null ? (
          <g key={m.label}>
            <rect x={sx(m.a)} y={sy(half) - 9} width={Math.max(2, sx(m.b) - sx(m.a))} height={18} fill={ACCENTS.amber} stroke={SURFACES.inkLine} strokeWidth={1.3} />
            <text x={sx(m.b) + 10} y={sy(half) - 16} {...axisText} fill={INK.primary} fontWeight={700}>
              {m.label}
            </text>
          </g>
        ) : null,
      )}
      <text x={sx(0.4)} y={sy(vdd) - 9} textAnchor="middle" {...axisText} fill={INK.skyLabel} fontWeight={700}>
        input
      </text>
      <text x={sx(0.4)} y={sy(0) - 9} textAnchor="middle" {...axisText} fill={ACCENTS.mintDeep} fontWeight={700}>
        output
      </text>
    </ChartShell>
  );
}
