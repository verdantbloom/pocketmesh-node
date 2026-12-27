import { cornerNormals } from '../mesh/normals.ts';
import { buildTopology } from '../mesh/topology.ts';
import type { MeshData } from '../mesh/types.ts';
import { triangulate } from './triangulate.ts';

/** What the 3D view needs to draw a mesh and to pick on it. */
export interface DisplayMesh {
  /** Nine numbers per triangle. */
  positions: Float32Array;
  normals: Float32Array;
  /** Face of each triangle. */
  face: number[];
  /** Six numbers per polygon edge. Diagonals of the triangulation are not edges. */
  edges: Float32Array;
}

export function displayMesh(mesh: MeshData): DisplayMesh {
  const t = buildTopology(mesh);
  const normal = cornerNormals(mesh, t);
  const { corners, face } = triangulate(mesh);
  const positions = new Float32Array(3 * corners.length);
  const normals = new Float32Array(3 * corners.length);
  corners.forEach((c, i) => {
    for (let k = 0; k < 3; k++) {
      positions[3 * i + k] = mesh.positions[3 * mesh.corners[c] + k];
      normals[3 * i + k] = normal[3 * c + k];
    }
  });
  const edges = new Float32Array(3 * t.edges.length);
  t.edges.forEach((v, i) => {
    for (let k = 0; k < 3; k++) edges[3 * i + k] = mesh.positions[3 * v + k];
  });
  return { positions, normals, face, edges };
}
