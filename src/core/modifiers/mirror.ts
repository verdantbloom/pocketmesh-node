import { append, mapEdgeAttrs } from '../mesh/topology.ts';
import { CORNER_CHANNELS, type MeshData } from '../mesh/types.ts';

/** Appends a copy reflected through the plane where coordinate `axis` is 0, with reversed winding. */
export function mirror(mesh: MeshData, axis: number, mergeDistance: number | undefined): MeshData {
  const positions = mesh.positions.slice();
  const vertices = positions.length / 3;
  /** Mirror image of each vertex. A merged vertex is its own image. */
  const image = new Int32Array(vertices);
  let count = vertices;
  for (let v = 0; v < vertices; v++) {
    const at = 3 * v + axis;
    if (mergeDistance !== undefined && Math.abs(positions[at]) <= mergeDistance) {
      positions[at] = 0;
      image[v] = v;
      continue;
    }
    for (let k = 0; k < 3; k++) positions.push(k === axis ? -positions[3 * v + k] : positions[3 * v + k]);
    image[v] = count++;
  }

  const out: MeshData = { positions, faceSizes: mesh.faceSizes.slice(), corners: mesh.corners.slice() };
  const faceMaterial = mesh.faceMaterial?.slice();
  const faceSmooth = mesh.faceSmooth?.slice();
  /** For each new corner, the corner it copies. */
  const from: number[] = [];
  let start = 0;
  mesh.faceSizes.forEach((n, f) => {
    let onPlane = true;
    for (let i = 0; i < n; i++)
      if (image[mesh.corners[start + i]] !== mesh.corners[start + i]) onPlane = false;
    if (!onPlane) {
      out.faceSizes.push(n);
      if (faceMaterial) faceMaterial.push(faceMaterial[f]);
      if (faceSmooth) faceSmooth.push(faceSmooth[f]);
      for (let i = 0; i < n; i++) from.push(start + ((n - i) % n));
    }
    start += n;
  });
  for (const c of from) out.corners.push(image[mesh.corners[c]]);
  if (faceMaterial) out.faceMaterial = faceMaterial;
  if (faceSmooth) out.faceSmooth = faceSmooth;
  if (mesh.looseEdges) {
    out.looseEdges = mesh.looseEdges.slice();
    for (let i = 0; i < mesh.looseEdges.length; i += 2) {
      const [a, b] = [mesh.looseEdges[i], mesh.looseEdges[i + 1]];
      if (image[a] !== a || image[b] !== b) out.looseEdges.push(image[a], image[b]);
    }
  }
  if (mesh.edgeAttrs)
    out.edgeAttrs = mapEdgeAttrs(mesh.edgeAttrs, (a, b) => [
      [a, b],
      [image[a], image[b]],
    ]);
  if (mesh.cornerAttrs) {
    out.cornerAttrs = {};
    for (const [name, size] of CORNER_CHANNELS) {
      const values = mesh.cornerAttrs[name];
      if (!values) continue;
      const copy = values.slice();
      for (const c of from) append(copy, values.slice(size * c, size * (c + 1)));
      out.cornerAttrs[name] = copy;
    }
  }
  return out;
}
