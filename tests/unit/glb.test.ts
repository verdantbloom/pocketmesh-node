import { validateBytes } from 'gltf-validator';
import { expect, test } from 'vitest';
import { newDocument } from '../../src/core/doc/edit.ts';
import type { MeshDocument } from '../../src/core/doc/types.ts';
import { writeGlb } from '../../src/core/io/glb.ts';
import { compose, transformPoint } from '../../src/core/math/mat4.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import type { MeshData } from '../../src/core/mesh/types.ts';
import { decoratedCube, docWith } from '../helpers/doc.ts';
import { readGlb } from '../helpers/glb.ts';

async function exported(doc: MeshDocument) {
  const { bytes, issues } = writeGlb(doc);
  const report = await validateBytes(bytes);
  // Severity 0 is an error, 1 a warning; 2 and 3 are remarks, such as an empty node.
  expect(report.issues.messages.filter((m) => m.severity < 2)).toEqual([]);
  expect(report.issues.numErrors).toBe(0);
  return { report, issues, bytes, glb: readGlb(bytes) };
}

test('the default cube: 12 triangles, one metre each way, Z becomes Y', async () => {
  const doc = newDocument();
  // Marks the corner at +X +Y +Z, to see where the axes go.
  doc.meshes[0].positions.splice(18, 3, 1000, 1000, 1000);
  const { report, glb } = await exported(doc);
  expect(report.info.totalTriangleCount).toBe(12);
  const position = glb.json.accessors[glb.json.meshes[0].primitives[0].attributes.POSITION];
  expect([position.min, position.max]).toEqual([
    [-1, -1, -1],
    [1, 1, 1],
  ]);
  expect(glb.json.nodes).toEqual([{ name: 'Cube', mesh: 0 }]);
  // The top of the cube, Z = 1000, faces +Y in glTF.
  const { POSITION, NORMAL } = glb.attributes(0, 0);
  const top = NORMAL.map((n, i) => [n, i]).filter(([n, i]) => i % 3 === 1 && n === 1);
  expect(top).toHaveLength(4);
  for (const [, i] of top) expect(POSITION[i]).toBe(1);
});

test('positive Y goes to negative Z, and triangles still face outwards', async () => {
  const mesh = cube(1000);
  mesh.positions = mesh.positions.map((p, i) => p + [5000, 6000, 7000][i % 3]);
  const { glb } = await exported(docWith(mesh));
  const { POSITION, NORMAL, indices } = glb.attributes(0, 0);
  const point = (i: number) => POSITION.slice(3 * i, 3 * i + 3);
  expect([0, 1, 2].map((k) => Math.min(...POSITION.filter((_, i) => i % 3 === k)))).toEqual([4, 6, -7]);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => point(indices[t + k]));
    const [u, v] = [b, c].map((p) => p.map((x, k) => x - a[k]));
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const stored = NORMAL.slice(3 * indices[t], 3 * indices[t] + 3);
    expect(n[0] * stored[0] + n[1] * stored[1] + n[2] * stored[2]).toBeGreaterThan(0);
  }
});

test('materials, UVs, colours, smooth faces and a tree of objects', async () => {
  const doc: MeshDocument = {
    ...docWith(decoratedCube(), { name: 'Base', materialSlots: ['red'], translate: [10, 20, 30] }),
    materials: [
      { id: 'red', name: 'Red', baseColor: [1, 0, 0, 0.5], alphaMode: 'MASK', emissive: [0, 0.5, 2] },
      { id: 'unused' },
    ],
  };
  const placed = {
    rotate: [30, 40, 50] as [number, number, number],
    scale: [2, 3, -4] as [number, number, number],
  };
  doc.objects.push(
    { ...doc.objects[0], id: 'o2', name: 'Child', parent: 'o1', ...placed },
    { ...doc.objects[0], id: 'o3', name: 'Empty', parent: 'o2', mesh: null },
    { ...doc.objects[0], id: 'o4', name: 'Hidden', visible: false },
  );
  const { glb } = await exported(doc);
  const { nodes, materials, meshes, scenes } = glb.json;
  expect(scenes[0].nodes).toEqual([0, 3]);
  expect(nodes.map((n: { children?: number[] }) => n.children)).toEqual([[1], [2], undefined, undefined]);
  expect(nodes.map((n: { mesh?: number }) => n.mesh)).toEqual([0, 1, undefined, undefined]);
  // Slot 0 is red; slot 1 does not exist and gets the plain material.
  expect(meshes[0].primitives.map((p: { material: number }) => p.material)).toEqual([0, 1]);
  expect(materials.map((m: { name: string }) => m.name)).toEqual(['Red', 'Default']);
  expect(materials[0]).toMatchObject({ alphaMode: 'MASK', alphaCutoff: 0.5, emissiveFactor: [0, 0.5, 1] });
  // The first corner of the file has uv 0, 0; v is measured from the other end in glTF.
  expect(Array.from(glb.attributes(0, 0).TEXCOORD_0!.slice(0, 2))).toEqual([0, 1]);

  // The node transform must do in glTF's axes what the object transform does in ours.
  const { rotation: q, scale, translation } = nodes[1];
  const rotate = ([x, y, z]: number[]) => {
    const t = [2 * (q[1] * z - q[2] * y), 2 * (q[2] * x - q[0] * z), 2 * (q[0] * y - q[1] * x)];
    return [
      x + q[3] * t[0] + q[1] * t[2] - q[2] * t[1],
      y + q[3] * t[1] + q[2] * t[0] - q[0] * t[2],
      z + q[3] * t[2] + q[0] * t[1] - q[1] * t[0],
    ];
  };
  const swap = ([x, y, z]: number[]) => [x / 1000, z / 1000, -y / 1000];
  const p: [number, number, number] = [300, -200, 700];
  const got = rotate(swap(p).map((c, k) => c * scale[k])).map((c, k) => c + translation[k]);
  const want = swap(transformPoint(compose([10, 20, 30], placed.rotate, placed.scale), p));
  got.forEach((c, k) => {
    expect(c).toBeCloseTo(want[k], 12);
  });
});

test('smooth faces share vertices, sharp edges split them', async () => {
  const smooth: MeshData = { ...cube(1), faceSmooth: [1, 1, 1, 1, 1, 1] };
  const count = async (mesh: MeshData) => (await exported(docWith(mesh))).report.info.totalVertexCount;
  expect(await count(cube(1))).toBe(24);
  expect(await count(smooth)).toBe(8);
  // A closed ring of sharp edges around the bottom separates its four vertices.
  const edges = [0, 1, 0, 3, 1, 2, 2, 3];
  expect(await count({ ...smooth, edgeAttrs: { edges, sharp: [1, 1, 1, 1] } })).toBe(12);
  const { glb } = await exported(docWith(smooth));
  for (const n of glb.attributes(0, 0).NORMAL) expect(Math.abs(n)).toBeCloseTo(Math.sqrt(1 / 3), 6);
});

test('modifiers are applied, and one that is unknown is reported', async () => {
  const modifiers = [
    { id: 'a', type: 'array', enabled: true, params: { count: 2, offset: [0, 5, 0] } },
    { id: 'b', type: 'later', enabled: true, params: {} },
  ];
  const { report, issues } = await exported(docWith(cube(1), { modifiers }));
  expect(report.info.totalTriangleCount).toBe(24);
  expect(issues).toHaveLength(1);
});

test('scenes with nothing to draw are still valid', async () => {
  await exported({ ...docWith(cube(1)), objects: [] });
  await exported(docWith({ positions: [0, 0, 0, 1, 0, 0], faceSizes: [], corners: [], looseEdges: [0, 1] }));
  // A face without area has no normal of its own.
  await exported(docWith({ positions: [0, 0, 0, 1, 0, 0, 2, 0, 0], faceSizes: [3], corners: [0, 1, 2] }));
});

test('more than 65535 vertices use 32-bit indices', async () => {
  const modifiers = [{ id: 'a', type: 'array', enabled: true, params: { count: 2800, offset: [3, 0, 0] } }];
  const { report, glb } = await exported(docWith(cube(1), { modifiers }));
  expect(report.info.totalVertexCount).toBe(67200);
  expect(glb.json.accessors[glb.json.meshes[0].primitives[0].indices].componentType).toBe(5125);
});

test('the same document gives the same bytes', () => {
  expect(writeGlb(docWith(decoratedCube())).bytes).toEqual(writeGlb(docWith(decoratedCube())).bytes);
});

test('coordinates beyond 32-bit range are refused', () => {
  expect(() => writeGlb(docWith(cube(1e300)))).toThrow(/too large/);
});
