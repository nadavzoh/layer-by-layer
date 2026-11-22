import type { MosfetSweepsData } from '../types/chip';

export type MosfetRegime = 'cutoff' | 'linear' | 'saturation';

type NfetData = MosfetSweepsData['nfet'];

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Bilinear interpolation of the simulated drain current grid, in uA. */
export function interpolateIdUa(nfet: NfetData, vgs: number, vds: number): number {
  const step = nfet.gridStepV;
  const last = nfet.vgsAxisV.length - 1;
  const gPos = clamp(vgs / step, 0, last);
  const dPos = clamp(vds / step, 0, last);
  const g0 = Math.min(last - 1, Math.floor(gPos));
  const d0 = Math.min(last - 1, Math.floor(dPos));
  const gt = gPos - g0;
  const dt = dPos - d0;
  const grid = nfet.idGridUa;
  const a = grid[g0][d0] * (1 - dt) + grid[g0][d0 + 1] * dt;
  const b = grid[g0 + 1][d0] * (1 - dt) + grid[g0 + 1][d0 + 1] * dt;
  return a * (1 - gt) + b * gt;
}

/** Simulated Id (uA) across the whole Vds axis for one gate voltage. */
export function outputCurveUa(nfet: NfetData, vgs: number): number[] {
  return nfet.vdsAxisV.map((vds) => interpolateIdUa(nfet, vgs, vds));
}

/**
 * Knee of a simulated output curve: the first Vds where the slope has fallen
 * below 15% of its starting slope. Past this point the current has levelled off.
 */
export function kneeVdsV(axis: readonly number[], curve: readonly number[]): number {
  if (curve.length < 3) return 0;
  const slope0 = (curve[1] - curve[0]) / (axis[1] - axis[0]);
  if (!(slope0 > 0)) return 0;
  for (let i = 1; i < curve.length - 1; i += 1) {
    const slope = (curve[i + 1] - curve[i]) / (axis[i + 1] - axis[i]);
    if (slope < 0.15 * slope0) return axis[i];
  }
  return axis[axis.length - 1];
}

export function classifyRegime(vgs: number, vds: number, vth: number, knee: number): MosfetRegime {
  if (vgs < vth) return 'cutoff';
  return vds < knee ? 'linear' : 'saturation';
}

/** Formats a current given in uA with an adaptive unit (pA, nA, uA, mA). */
export function formatCurrentUa(ua: number): { value: string; unit: string } {
  const abs = Math.abs(ua);
  if (abs < 1e-9) return { value: '0', unit: 'pA' };
  if (abs < 1e-3) return { value: (ua * 1e6).toFixed(abs < 1e-5 ? 1 : 0), unit: 'pA' };
  if (abs < 1) return { value: (ua * 1e3).toFixed(abs < 0.01 ? 1 : 0), unit: 'nA' };
  if (abs < 1000) return { value: ua.toFixed(abs < 10 ? 2 : 1), unit: 'uA' };
  return { value: (ua / 1000).toFixed(2), unit: 'mA' };
}
