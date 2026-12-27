import { expect } from 'vitest';
import type { DocMesh, MeshDocument, SceneObject } from '../../src/core/doc/types.ts';
import { EditMesh, validateEditMesh } from '../../src/core/mesh/editmesh.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import type { MeshData } from '../../src/core/mesh/types.ts';

/** Document with one object, "o1", that shows the mesh "m1". */
export function docWith(mesh: MeshData, object: Partial<SceneObject> = {}): MeshDocument {
  return {
    format: 'pocketmesh',
    version: 1,
    materials: [],
    meshes: [{ id: 'm1', ...mesh } as DocMesh],
    objects: [{ id: 'o1', mesh: 'm1', translate: [0, 0, 0], rotate: [0, 0, 0], scale: [1, 1, 1], ...object }],
  };
}

/** Flat grid of nx by ny unit quads, facing up. */
export function grid(nx: number, ny: number): MeshData {
  const mesh: MeshData = { positions: [], faceSizes: [], corners: [] };
  for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) mesh.positions.push(x, y, 0);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const v = y * (nx + 1) + x;
      mesh.faceSizes.push(4);
      mesh.corners.push(v, v + 1, v + nx + 2, v + nx + 1);
    }
  return mesh;
}

/** Cube with a value in every optional list, each different so that mix-ups show. */
export function decoratedCube(): MeshData {
  const mesh = cube(1);
  return {
    ...mesh,
    positions: [...mesh.positions, 5, 5, 5, 6, 6, 6],
    faceMaterial: [0, 1, 0, 1, 0, 1],
    faceSmooth: [0, 1, 1, 0, 1, 1],
    looseEdges: [8, 9],
    edgeAttrs: { edges: [0, 1, 1, 2, 8, 9], crease: [0.25, 0.5, 0.75], sharp: [1, 0, 0], seam: [0, 1, 0] },
    cornerAttrs: {
      uv0: mesh.corners.flatMap((_, c) => [c / 100, c / 50]),
      color0: mesh.corners.flatMap((_, c) => [c / 24, 0.5, 0.25, 1]),
    },
  };
}

export function editable(mesh: MeshData): EditMesh {
  const m = EditMesh.fromMesh(mesh);
  expect(validateEditMesh(m)).toEqual([]);
  return m;
}
