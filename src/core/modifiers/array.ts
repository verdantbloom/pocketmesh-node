import type { Vec3 } from '../math/vec.ts';
import { append, mapEdgeAttrs } from '../mesh/topology.ts';
import { CORNER_CHANNELS, type MeshData } from '../mesh/types.ts';

/** `count` copies; copy k is moved by k * offset. Nothing is merged. */
export function array(mesh: MeshData, count: number, offset: Vec3): MeshData {
  const vertices = mesh.positions.length / 3;
  const copies = Array.from({ length: count }, (_, k) => k);
  const repeat = (values: number[], step = 0): number[] => {
    const out: number[] = [];
    for (const k of copies) append(out, step === 0 ? values : values.map((v) => v + k * step));
    return out;
  };
  const positions: number[] = [];
  for (const k of copies) mesh.positions.forEach((p, i) => void positions.push(p + k * offset[i % 3]));
  const out: MeshData = {
    positions,
    faceSizes: repeat(mesh.faceSizes),
    corners: repeat(mesh.corners, vertices),
  };
  if (mesh.faceMaterial) out.faceMaterial = repeat(mesh.faceMaterial);
  if (mesh.faceSmooth) out.faceSmooth = repeat(mesh.faceSmooth);
  if (mesh.looseEdges) out.looseEdges = repeat(mesh.looseEdges, vertices);
  if (mesh.edgeAttrs)
    out.edgeAttrs = mapEdgeAttrs(mesh.edgeAttrs, (a, b) =>
      copies.map((k) => [a + k * vertices, b + k * vertices]),
    );
  if (mesh.cornerAttrs) {
    out.cornerAttrs = {};
    for (const [name] of CORNER_CHANNELS) {
      const values = mesh.cornerAttrs[name];
      if (values) out.cornerAttrs[name] = repeat(values);
    }
  }
  return out;
}
