import type { Vec3 } from './vec.ts';

/** 4 x 4 matrix, 16 numbers, column by column. */
export type Mat4 = number[];

export const IDENTITY: Mat4 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

/** Cosine and sine of an angle in degrees, exact at quarter turns. */
export function cosSin(degrees: number): [number, number] {
  const turns = degrees / 90;
  if (Number.isInteger(turns)) {
    const q = ((turns % 4) + 4) % 4;
    return [[1, 0, -1, 0][q], [0, 1, 0, -1][q]];
  }
  const r = (degrees * Math.PI) / 180;
  return [Math.cos(r), Math.sin(r)];
}

/** T * Rz * Ry * Rx * S, angles in degrees. */
export function compose(translate: Vec3, rotate: Vec3, scale: Vec3): Mat4 {
  const [cx, sx] = cosSin(rotate[0]);
  const [cy, sy] = cosSin(rotate[1]);
  const [cz, sz] = cosSin(rotate[2]);
  const [x, y, z] = scale;
  return [
    ...[cz * cy * x, sz * cy * x, -sy * x, 0],
    ...[(cz * sy * sx - sz * cx) * y, (sz * sy * sx + cz * cx) * y, cy * sx * y, 0],
    ...[(cz * sy * cx + sz * sx) * z, (sz * sy * cx - cz * sx) * z, cy * cx * z, 0],
    ...[...translate, 1],
  ];
}

export function multiply(a: Mat4, b: Mat4): Mat4 {
  const out: Mat4 = new Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[4 * k + r] * b[4 * c + k];
      out[4 * c + r] = s;
    }
  return out;
}

/** Multiplies (p, w) and returns all four components. */
export function apply(m: Mat4, p: Vec3, w = 1): [number, number, number, number] {
  const row = (r: number) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r] * w;
  return [row(0), row(1), row(2), row(3)];
}

export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  const [x, y, z] = apply(m, p);
  return [x, y, z];
}

export function transformDirection(m: Mat4, d: Vec3): Vec3 {
  const [x, y, z] = apply(m, d, 0);
  return [x, y, z];
}

/** Inverse by Gauss-Jordan elimination with row pivoting, or undefined when there is none. */
export function invert(m: Mat4): Mat4 | undefined {
  const rows = [0, 1, 2, 3].map((r) => [
    ...[m[r], m[4 + r], m[8 + r], m[12 + r]],
    ...[0, 1, 2, 3].map((c) => (c === r ? 1 : 0)),
  ]);
  for (let c = 0; c < 4; c++) {
    let best = c;
    for (let r = c + 1; r < 4; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[best][c])) best = r;
    [rows[c], rows[best]] = [rows[best], rows[c]];
    const pivot = rows[c][c];
    if (pivot === 0 || !Number.isFinite(pivot)) return undefined;
    for (let k = 0; k < 8; k++) rows[c][k] /= pivot;
    for (let r = 0; r < 4; r++) {
      const f = rows[r][c];
      if (r === c || f === 0) continue;
      for (let k = 0; k < 8; k++) rows[r][k] -= f * rows[c][k];
    }
  }
  return [0, 1, 2, 3].flatMap((c) => rows.map((row) => row[4 + c]));
}
