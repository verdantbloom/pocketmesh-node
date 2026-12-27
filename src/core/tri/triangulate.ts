import { newell } from '../mesh/normals.ts';
import type { MeshData } from '../mesh/types.ts';

export interface Triangles {
  /** Three corner indices (into `mesh.corners`) per triangle. */
  corners: number[];
  /** Face each triangle came from. */
  face: number[];
}

/** Splits every face into n - 2 triangles that use all of its corners. */
export function triangulate(mesh: MeshData): Triangles {
  const out: Triangles = { corners: [], face: [] };
  let start = 0;
  mesh.faceSizes.forEach((n, f) => {
    if (n === 3) out.corners.push(start, start + 1, start + 2);
    else if (n === 4) splitQuad(mesh, start, out.corners);
    else clipEars(mesh, start, n, out.corners);
    for (let i = 0; i < n - 2; i++) out.face.push(f);
    start += n;
  });
  return out;
}

/** Shorter diagonal, first to third corner on a tie. */
function splitQuad({ positions, corners }: MeshData, s: number, out: number[]): void {
  const squared = (i: number, j: number) => {
    const [a, b] = [3 * corners[i], 3 * corners[j]];
    return [0, 1, 2].reduce((sum, k) => sum + (positions[a + k] - positions[b + k]) ** 2, 0);
  };
  if (squared(s, s + 2) <= squared(s + 1, s + 3)) out.push(s, s + 1, s + 2, s, s + 2, s + 3);
  else out.push(s, s + 1, s + 3, s + 1, s + 2, s + 3);
}

/**
 * Ear clipping on the Newell plane. An ear is a corner that turns left and whose triangle holds no other
 * remaining corner, not even on its border. That last part keeps corners in the middle of a straight side, so
 * the result stays joined to the neighbouring faces. Bent or self-crossing faces may run out of ears; then the
 * corner that turns left the most is taken.
 */
function clipEars({ positions, corners }: MeshData, start: number, n: number, out: number[]): void {
  const normal = newell(positions, corners, start, n);
  // Drop the axis along which the face is thinnest. Affine, so it changes neither turns nor containment.
  const drop = [0, 1, 2].reduce((best, k) => (Math.abs(normal[k]) > Math.abs(normal[best]) ? k : best), 0);
  const sign = normal[drop] < 0 ? -1 : 1;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const origin = 3 * corners[start];
  let size = 0;
  for (let i = 0; i < n; i++) {
    const p = 3 * corners[start + i];
    // On the plane through the first corner, the dropped coordinate follows from the other two.
    const [u, v] = [(drop + 1) % 3, (drop + 2) % 3];
    x[i] = positions[p + u] - positions[origin + u];
    y[i] = sign * (positions[p + v] - positions[origin + v]);
    size = Math.max(size, Math.abs(x[i]), Math.abs(y[i]));
  }
  const tiny = 1e-12 * size * size;
  const turn = (a: number, b: number, c: number) =>
    (x[b] - x[a]) * (y[c] - y[a]) - (y[b] - y[a]) * (x[c] - x[a]);
  const next = Int32Array.from({ length: n }, (_, i) => (i + 1) % n);
  const previous = Int32Array.from({ length: n }, (_, i) => (i + n - 1) % n);

  const isEar = (b: number): boolean => {
    const [a, c] = [previous[b], next[b]];
    if (turn(a, b, c) <= tiny) return false;
    for (let p = next[c]; p !== a; p = next[p]) {
      const onCorner = [a, b, c].some((q) => x[p] === x[q] && y[p] === y[q]);
      if (!onCorner && turn(a, b, p) >= -tiny && turn(b, c, p) >= -tiny && turn(c, a, p) >= -tiny)
        return false;
    }
    return true;
  };

  let at = 0;
  for (let left = n; left > 3; left--) {
    let ear = -1;
    let widest = -1;
    for (let i = 0, b = at; i < left; i++, b = next[b]) {
      if (isEar(b)) {
        ear = b;
        break;
      }
      if (widest < 0 || turn(previous[b], b, next[b]) > turn(previous[widest], widest, next[widest]))
        widest = b;
    }
    if (ear < 0) ear = widest;
    const [a, c] = [previous[ear], next[ear]];
    out.push(start + a, start + ear, start + c);
    next[a] = c;
    previous[c] = a;
    // Going on after the next corner gives better shapes than a fan around one corner.
    at = next[c];
  }
  out.push(start + previous[at], start + at, start + next[at]);
}
