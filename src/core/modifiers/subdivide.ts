import { buildTopology, cornerFans, mapEdgeAttrs, type Topology } from '../mesh/topology.ts';
import { CORNER_CHANNELS, type MeshData } from '../mesh/types.ts';

export type Scheme = 'catmull-clark' | 'simple';

/**
 * One level of subdivision. Vertices come out in the order old vertices, edge points, face points. Each
 * n-corner face becomes n quads: (vertex, next edge point, face point, previous edge point).
 *
 * The smooth rules are those of Catmull and Clark, "Recursively generated B-spline surfaces on arbitrary
 * topological meshes", 1978. That paper has no rule for boundaries; the ones here are the cubic B-spline curve
 * rules, the same as OpenSubdiv's crease masks with VTX_BOUNDARY_EDGE_ONLY.
 *
 * Loose edges are passed on as they are, and do not influence the surface.
 */
export function subdivide(mesh: MeshData, scheme: Scheme): MeshData {
  const t = buildTopology(mesh);
  const { positions: p, corners, faceSizes } = mesh;
  const vertices = p.length / 3;
  const positions = p.slice();

  const facePoints: number[] = [];
  faceSizes.forEach((n, f) => {
    for (let k = 0; k < 3; k++) {
      let sum = 0;
      for (let c = t.starts[f]; c < t.starts[f + 1]; c++) sum += p[3 * corners[c] + k];
      facePoints.push(sum / n);
    }
  });
  for (let e = 0; e < t.faceEdges; e++) {
    const [a, b] = [t.edges[2 * e], t.edges[2 * e + 1]];
    const smooth = scheme === 'catmull-clark' && t.uses[e] === 2;
    const [f, g] = smooth ? [t.cornerFace[t.first[e]], t.cornerFace[t.second[e]]] : [0, 0];
    for (let k = 0; k < 3; k++) {
      const ends = p[3 * a + k] + p[3 * b + k];
      positions.push(smooth ? (ends + facePoints[3 * f + k] + facePoints[3 * g + k]) / 4 : ends / 2);
    }
  }
  for (const value of facePoints) positions.push(value);
  if (scheme === 'catmull-clark') moveVertices(mesh, t, facePoints, positions);

  const edgePoint = (c: number) => vertices + t.cornerEdge[c];
  const out: MeshData = { positions, faceSizes: corners.map(() => 4), corners: [] };
  for (let c = 0; c < corners.length; c++) {
    const f = t.cornerFace[c];
    const before = c > t.starts[f] ? c - 1 : t.starts[f + 1] - 1;
    out.corners.push(corners[c], edgePoint(c), vertices + t.faceEdges + f, edgePoint(before));
  }
  if (mesh.faceMaterial) out.faceMaterial = corners.map((_, c) => mesh.faceMaterial![t.cornerFace[c]]);
  if (mesh.faceSmooth) out.faceSmooth = corners.map((_, c) => mesh.faceSmooth![t.cornerFace[c]]);
  if (mesh.looseEdges) out.looseEdges = mesh.looseEdges;
  if (mesh.edgeAttrs) {
    const points = new Map<string, number>();
    for (let e = 0; e < t.faceEdges; e++) {
      const [a, b] = [t.edges[2 * e], t.edges[2 * e + 1]];
      points.set(`${Math.min(a, b)} ${Math.max(a, b)}`, vertices + e);
    }
    out.edgeAttrs = mapEdgeAttrs(mesh.edgeAttrs, (a, b) => {
      const m = points.get(`${Math.min(a, b)} ${Math.max(a, b)}`);
      return m === undefined
        ? [[a, b]]
        : [
            [a, m],
            [m, b],
          ];
    });
  }
  if (mesh.cornerAttrs) out.cornerAttrs = subdivideCorners(mesh, t);
  return out;
}

/** Moves the old vertices in `out`, whose first entries are still the old positions. */
function moveVertices(mesh: MeshData, t: Topology, facePoints: number[], out: number[]): void {
  const { positions: p, corners } = mesh;
  const vertices = p.length / 3;
  const faces = new Int32Array(vertices);
  const fans = new Int32Array(vertices);
  const boundary = new Int32Array(vertices);
  const crowded = new Uint8Array(vertices);
  const faceSum = new Float64Array(p.length);
  const midpointSum = new Float64Array(p.length);
  const boundarySum = new Float64Array(p.length);

  const fan = cornerFans(mesh, t);
  for (let c = 0; c < corners.length; c++) {
    const v = corners[c];
    faces[v]++;
    if (fan[c] === c) fans[v]++;
    for (let k = 0; k < 3; k++) faceSum[3 * v + k] += facePoints[3 * t.cornerFace[c] + k];
  }
  for (let e = 0; e < t.faceEdges; e++) {
    const ends = [t.edges[2 * e], t.edges[2 * e + 1]];
    ends.forEach((v, i) => {
      const other = ends[1 - i];
      if (t.uses[e] === 1) boundary[v]++;
      if (t.uses[e] > 2) crowded[v] = 1;
      for (let k = 0; k < 3; k++) {
        midpointSum[3 * v + k] += (p[3 * v + k] + p[3 * other + k]) / 2;
        if (t.uses[e] === 1) boundarySum[3 * v + k] += p[3 * other + k];
      }
    });
  }
  for (let v = 0; v < vertices; v++) {
    // Anything but a single fan of faces is non-manifold and stays.
    if (crowded[v] || fans[v] !== 1) continue;
    const n = faces[v];
    for (let i = 3 * v; i < 3 * v + 3; i++) {
      if (boundary[v] === 0) out[i] = (faceSum[i] / n + (2 * midpointSum[i]) / n + (n - 3) * p[i]) / n;
      else if (boundary[v] === 2) out[i] = boundarySum[i] / 8 + (3 * p[i]) / 4;
    }
  }
}

/** Corner values are interpolated linearly inside each face. */
function subdivideCorners(mesh: MeshData, t: Topology): MeshData['cornerAttrs'] {
  const out: MeshData['cornerAttrs'] = {};
  for (const [name, size] of CORNER_CHANNELS) {
    const values = mesh.cornerAttrs![name];
    if (!values) continue;
    const result: number[] = [];
    mesh.faceSizes.forEach((n, f) => {
      const start = t.starts[f];
      const at = (i: number, k: number) => values[size * (start + ((i + n) % n)) + k];
      const centre = Array.from({ length: size }, (_, k) => {
        let sum = 0;
        for (let i = 0; i < n; i++) sum += at(i, k);
        return sum / n;
      });
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < size; k++) result.push(at(i, k));
        for (let k = 0; k < size; k++) result.push((at(i, k) + at(i + 1, k)) / 2);
        result.push(...centre);
        for (let k = 0; k < size; k++) result.push((at(i, k) + at(i - 1, k)) / 2);
      }
    });
    out[name] = result;
  }
  return out;
}
