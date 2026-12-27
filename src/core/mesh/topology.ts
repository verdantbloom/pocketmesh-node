import type { EdgeAttrs, MeshData } from './types.ts';
import { EDGE_CHANNELS } from './types.ts';

/** Edges and adjacency derived from the corner list. */
export interface Topology {
  /** First corner of each face, plus the total at the end. */
  starts: Int32Array;
  cornerFace: Int32Array;
  /** Edge from a corner to the next corner of its face. */
  cornerEdge: Int32Array;
  /** Two vertices per edge, in the direction of the first corner that uses it. */
  edges: number[];
  /** Edges [0, faceEdges) belong to a face; the rest are loose. */
  faceEdges: number;
  /** Number of corners (that is, faces) on each edge. */
  uses: number[];
  /** First and second corner on each edge, or -1. */
  first: number[];
  second: number[];
}

export function buildTopology(mesh: MeshData): Topology {
  const { corners, faceSizes } = mesh;
  const vertices = mesh.positions.length / 3;
  const starts = new Int32Array(faceSizes.length + 1);
  const cornerFace = new Int32Array(corners.length);
  const cornerEdge = new Int32Array(corners.length);
  const edges: number[] = [];
  const uses: number[] = [];
  const first: number[] = [];
  const second: number[] = [];
  const byPair = new Map<number, number>();
  const edgeOf = (a: number, b: number): number => {
    const key = a < b ? a * vertices + b : b * vertices + a;
    let e = byPair.get(key);
    if (e === undefined) {
      e = uses.length;
      byPair.set(key, e);
      edges.push(a, b);
      uses.push(0);
      first.push(-1);
      second.push(-1);
    }
    return e;
  };
  for (let f = 0, c = 0; f < faceSizes.length; f++) {
    starts[f] = c;
    const end = c + faceSizes[f];
    for (; c < end; c++) {
      const e = edgeOf(corners[c], corners[c + 1 < end ? c + 1 : starts[f]]);
      cornerFace[c] = f;
      cornerEdge[c] = e;
      if (uses[e] === 0) first[e] = c;
      else if (uses[e] === 1) second[e] = c;
      uses[e]++;
    }
    starts[f + 1] = c;
  }
  const faceEdges = uses.length;
  const loose = mesh.looseEdges ?? [];
  for (let i = 0; i < loose.length; i += 2) edgeOf(loose[i], loose[i + 1]);
  return { starts, cornerFace, cornerEdge, edges, faceEdges, uses, first, second };
}

/** The corner after `c` in its face. */
export function nextCorner(t: Topology, c: number): number {
  const f = t.cornerFace[c];
  return c + 1 < t.starts[f + 1] ? c + 1 : t.starts[f];
}

/**
 * Joins the corners at each vertex that can reach one another by stepping across edges with exactly two
 * faces for which `crossable` holds. Returns one representative corner per corner.
 */
export function cornerFans(mesh: MeshData, t: Topology, crossable?: (edge: number) => boolean): Int32Array {
  const parent = Int32Array.from(mesh.corners, (_, i) => i);
  const find = (c: number): number => {
    while (parent[c] !== c) {
      parent[c] = parent[parent[c]];
      c = parent[c];
    }
    return c;
  };
  for (let e = 0; e < t.faceEdges; e++) {
    if (t.uses[e] !== 2 || (crossable && !crossable(e))) continue;
    const [a, b] = [t.first[e], t.second[e]];
    const [an, bn] = [nextCorner(t, a), nextCorner(t, b)];
    const same = mesh.corners[a] === mesh.corners[b];
    parent[find(a)] = find(same ? b : bn);
    parent[find(an)] = find(same ? bn : b);
  }
  return parent.map((_, c) => find(c));
}

/** Copies edge attributes to the edges that `expand` names for each old pair. Later duplicates are dropped. */
export function mapEdgeAttrs(
  attrs: EdgeAttrs | undefined,
  expand: (a: number, b: number) => [number, number][],
): EdgeAttrs | undefined {
  if (!attrs) return undefined;
  const entries = new Map<string, { a: number; b: number; from: number }>();
  for (let i = 0; 2 * i < attrs.edges.length; i++)
    for (const [p, q] of expand(attrs.edges[2 * i], attrs.edges[2 * i + 1])) {
      const [a, b] = p < q ? [p, q] : [q, p];
      const key = `${a} ${b}`;
      if (!entries.has(key)) entries.set(key, { a, b, from: i });
    }
  const sorted = [...entries.values()].sort((x, y) => x.a - y.a || x.b - y.b);
  const out: EdgeAttrs = { edges: sorted.flatMap(({ a, b }) => [a, b]) };
  for (const channel of EDGE_CHANNELS) {
    const values = attrs[channel];
    if (values) out[channel] = sorted.map(({ from }) => values[from]);
  }
  return out;
}

/** Appends without spreading into a call, which would overflow the stack on large arrays. */
export function append(to: number[], from: ArrayLike<number>): void {
  for (let i = 0; i < from.length; i++) to.push(from[i]);
}
