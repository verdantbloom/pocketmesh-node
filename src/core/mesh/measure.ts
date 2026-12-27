import { type Box3, boundsOf, cross, dot, pointAt, sub } from '../math/vec.ts';
import { triangulate } from '../tri/triangulate.ts';
import { buildTopology } from './topology.ts';
import type { MeshData } from './types.ts';

export interface Measures {
  vertices: number;
  edges: number;
  faces: number;
  /** Every edge of a face is matched by exactly one edge in the opposite direction. */
  closed: boolean;
  /** Only meaningful when closed. */
  volume: number;
  area: number;
  bbox?: Box3;
}

export function measure(mesh: MeshData): Measures {
  const t = buildTopology(mesh);
  let closed = mesh.faceSizes.length > 0;
  for (let e = 0; e < t.faceEdges; e++)
    if (t.uses[e] !== 2 || mesh.corners[t.first[e]] === mesh.corners[t.second[e]]) closed = false;

  const bbox = boundsOf(mesh.positions);
  const { corners } = triangulate(mesh);
  let volume = 0;
  let area = 0;
  for (let i = 0; i < corners.length; i += 3) {
    // Measured from a point on the mesh, so that a mesh far from the origin loses no accuracy.
    const [a, b, c] = [0, 1, 2].map((k) =>
      sub(pointAt(mesh.positions, mesh.corners[corners[i + k]]), bbox![0]),
    );
    area += Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;
    volume += dot(a, cross(b, c)) / 6;
  }
  return {
    vertices: mesh.positions.length / 3,
    edges: t.uses.length,
    faces: mesh.faceSizes.length,
    closed,
    volume,
    area,
    bbox,
  };
}
