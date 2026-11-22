/**
 * Layer by Layer - Exact 3/4 Architectural Isometric Cutaway Projection
 *
 * Coordinate convention:
 *   +X: left -> right across device (e.g. Source -> Channel -> Drain)
 *   +Y: back -> front depth (y = yMax is the wide sliced cutaway face)
 *   +Z: bottom -> top stack elevation
 */

export interface IsoProjectionConfig {
  readonly originX: number;
  readonly originY: number;
  readonly ux: number;
  readonly uy: number;
  readonly vx: number;
  readonly vy: number;
  readonly zy: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface BoxBounds3D {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  readonly z0: number;
  readonly z1: number;
}

export interface IsoBoxFaces {
  readonly right: string;
  readonly front: string;
  readonly top: string;
}

export const ISO_CUTAWAY_DEFAULT: IsoProjectionConfig = {
  originX: 216,
  originY: 226,
  ux: 36,
  uy: 7.5,
  vx: -22,
  vy: 17.5,
  zy: -31,
};

/**
 * Angle (in degrees) of the front cutaway wall (+X axis) for aligned SVG text labels.
 */
export function frontWallTiltDeg(config: IsoProjectionConfig = ISO_CUTAWAY_DEFAULT): number {
  return (Math.atan2(config.uy, config.ux) * 180) / Math.PI;
}

export function projectIso(
  x: number,
  y: number,
  z: number,
  config: IsoProjectionConfig = ISO_CUTAWAY_DEFAULT,
): Point2D {
  return {
    x: config.originX + x * config.ux + y * config.vx,
    y: config.originY + x * config.uy + y * config.vy + z * config.zy,
  };
}

export function formatSvgPoints(points: readonly Point2D[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/**
 * Builds the three visible polygon point strings (right +X, front +Y, top +Z)
 * for an axis-aligned 3D block in exact painter's draw order.
 */
export function buildIsoBoxFaces(
  bounds: BoxBounds3D,
  config: IsoProjectionConfig = ISO_CUTAWAY_DEFAULT,
): IsoBoxFaces {
  const { x0, x1, y0, y1, z0, z1 } = bounds;
  const p = (x: number, y: number, z: number) => projectIso(x, y, z, config);

  return {
    right: formatSvgPoints([p(x1, y1, z0), p(x1, y0, z0), p(x1, y0, z1), p(x1, y1, z1)]),
    front: formatSvgPoints([p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)]),
    top: formatSvgPoints([p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1)]),
  };
}
