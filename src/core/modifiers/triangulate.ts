import { append } from '../mesh/topology.ts';
import { CORNER_CHANNELS, type MeshData } from '../mesh/types.ts';
import { triangulate } from '../tri/triangulate.ts';

/** Replaces every face by triangles. Vertices, loose edges and the attributes of old edges stay. */
export function triangulateMesh(mesh: MeshData): MeshData {
  const { corners, face } = triangulate(mesh);
  const out: MeshData = {
    ...mesh,
    faceSizes: face.map(() => 3),
    corners: corners.map((c) => mesh.corners[c]),
  };
  if (mesh.faceMaterial) out.faceMaterial = face.map((f) => mesh.faceMaterial![f]);
  if (mesh.faceSmooth) out.faceSmooth = face.map((f) => mesh.faceSmooth![f]);
  if (mesh.cornerAttrs) {
    out.cornerAttrs = {};
    for (const [name, size] of CORNER_CHANNELS) {
      const values = mesh.cornerAttrs[name];
      if (!values) continue;
      const copy: number[] = [];
      for (const c of corners) append(copy, values.slice(size * c, size * (c + 1)));
      out.cornerAttrs[name] = copy;
    }
  }
  return out;
}
