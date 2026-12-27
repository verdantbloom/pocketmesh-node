import type { Vec3 } from '../math/vec.ts';
import { cornerFans, type Topology } from './topology.ts';
import type { MeshData } from './types.ts';

/** Newell normal of a face. Its length is twice the area. Relative to the first corner, for accuracy. */
export function newell(
  positions: ArrayLike<number>,
  corners: ArrayLike<number>,
  start: number,
  n: number,
): Vec3 {
  const o = 3 * corners[start];
  const [ox, oy, oz] = [positions[o], positions[o + 1], positions[o + 2]];
  const out: Vec3 = [0, 0, 0];
  let q = 3 * corners[start + n - 1];
  for (let i = 0; i < n; i++) {
    const p = 3 * corners[start + i];
    const [ax, ay, az] = [positions[q] - ox, positions[q + 1] - oy, positions[q + 2] - oz];
    const [bx, by, bz] = [positions[p] - ox, positions[p + 1] - oy, positions[p + 2] - oz];
    out[0] += ay * bz - az * by;
    out[1] += az * bx - ax * bz;
    out[2] += ax * by - ay * bx;
    q = p;
  }
  return out;
}

/** Representative corner of the group that shares one normal. Corners of flat faces stand alone. */
export function normalGroups(mesh: MeshData, t: Topology): Int32Array {
  const smooth = mesh.faceSmooth;
  if (!smooth?.includes(1)) return Int32Array.from(mesh.corners, (_, c) => c);
  const sharp = new Set<string>();
  const { edges = [], sharp: flags } = mesh.edgeAttrs ?? {};
  flags?.forEach((s, i) => {
    if (s) sharp.add(`${edges[2 * i]} ${edges[2 * i + 1]}`);
  });
  return cornerFans(mesh, t, (e) => {
    if (!smooth[t.cornerFace[t.first[e]]] || !smooth[t.cornerFace[t.second[e]]]) return false;
    if (sharp.size === 0) return true;
    const [a, b] = [t.edges[2 * e], t.edges[2 * e + 1]];
    return !sharp.has(`${Math.min(a, b)} ${Math.max(a, b)}`);
  });
}

/**
 * Unit normal per corner: the face's Newell normal for flat faces, the area-weighted average for smooth ones,
 * split at sharp edges and at flat faces. A face without area gets (0, 0, 1), so that every normal has length 1.
 */
export function cornerNormals(mesh: MeshData, t: Topology, groups = normalGroups(mesh, t)): Float64Array {
  const sums = new Float64Array(3 * mesh.corners.length);
  for (let f = 0; f < mesh.faceSizes.length; f++) {
    const n = newell(mesh.positions, mesh.corners, t.starts[f], mesh.faceSizes[f]);
    for (let c = t.starts[f]; c < t.starts[f + 1]; c++)
      for (let k = 0; k < 3; k++) sums[3 * groups[c] + k] += n[k];
  }
  const out = new Float64Array(sums.length);
  for (let c = 0; c < mesh.corners.length; c++) {
    const g = 3 * groups[c];
    const l = Math.hypot(sums[g], sums[g + 1], sums[g + 2]);
    if (l > 0 && Number.isFinite(l)) for (let k = 0; k < 3; k++) out[3 * c + k] = sums[g + k] / l;
    else out[3 * c + 2] = 1;
  }
  return out;
}
