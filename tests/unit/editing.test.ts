import { expect, test } from 'vitest';
import { normalize } from '../../src/core/math/vec.ts';
import { SELECT, validateEditMesh } from '../../src/core/mesh/editmesh.ts';
import { measure } from '../../src/core/mesh/measure.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import type { MeshData } from '../../src/core/mesh/types.ts';
import { extrudeFaces } from '../../src/core/ops/extrude.ts';
import { moveVerts } from '../../src/core/ops/move.ts';
import {
  flush,
  readSelection,
  type SelectMode,
  selectAll,
  selectOne,
  writeSelection,
} from '../../src/core/select/select.ts';
import { decoratedCube, editable, grid } from '../helpers/doc.ts';

test('mesh to edit structure and back changes nothing', () => {
  const mesh = decoratedCube();
  expect(editable(mesh).toMesh(mesh)).toEqual(mesh);
  expect(editable(cube(1)).toMesh()).toEqual(cube(1));
});

test('killing faces, edges and vertices keeps the cycles intact', () => {
  const m = editable(cube(1));
  m.killFace(1);
  expect(validateEditMesh(m)).toEqual([]);
  expect(m.toMesh().faceSizes).toHaveLength(5);
  // The top and two sides that meet are gone: three edges have no face left.
  m.killFace(2);
  m.killFace(3);
  const e = m.findEdge(1, 5);
  expect(m.loopsAround(e)).toEqual([]);
  expect(m.toMesh().looseEdges).toEqual([4, 5, 5, 6, 1, 5]);
  expect(() => m.killVert(5)).toThrow();
  for (const wire of [e, m.findEdge(4, 5), m.findEdge(5, 6)]) m.killEdge(wire);
  expect(validateEditMesh(m)).toEqual([]);
  m.killVert(5);
  expect(validateEditMesh(m)).toEqual([]);
  expect(measure(m.toMesh())).toMatchObject({ vertices: 7, edges: 9, faces: 3 });
  expect(() => m.killEdge(m.findEdge(0, 3))).toThrow();
});

test('the structure holds wire edges and three faces on one edge', () => {
  const m = editable({
    positions: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, -1, 0, 3, 3, 3],
    faceSizes: [3, 3, 3],
    corners: [0, 1, 2, 0, 1, 3, 0, 1, 4],
    looseEdges: [2, 5],
  });
  expect(m.loopsAround(m.findEdge(0, 1))).toHaveLength(3);
  expect(m.edgesAt(2)).toHaveLength(3);
  // An edge that exists is not made twice, whatever the direction.
  expect(m.makeEdge(5, 2)).toBe(m.findEdge(2, 5));
});

test('moving a vertex changes that vertex only', () => {
  const m = editable(cube(1000));
  moveVerts(m, [6], m.co.slice(), [0, 0, 500]);
  const expected = cube(1000);
  expected.positions[3 * 6 + 2] = 1500;
  expect(m.toMesh()).toEqual(expected);
});

const counts = (m: ReturnType<typeof editable>) => {
  const s = readSelection(m);
  return [s.verts.length, s.edges.length, s.faces.length];
};

test('selecting: the three kinds follow the select mode', () => {
  const m = editable(cube(1));
  const select = (mode: SelectMode, list: number[]) => {
    selectAll(m, mode, false);
    for (const i of list) selectOne(m, mode, i, true);
    return counts(m);
  };
  expect(select('vertex', [0])).toEqual([1, 0, 0]);
  expect(select('vertex', [0, 1])).toEqual([2, 1, 0]);
  expect(select('vertex', [0, 1, 2, 3])).toEqual([4, 4, 1]);
  expect(select('face', [0])).toEqual([4, 4, 1]);
  // All vertices of two opposite sides: in face mode the four sides between them are not selected.
  expect(select('face', [0, 1])).toEqual([8, 8, 2]);
  flush(m, 'vertex');
  expect(counts(m)).toEqual([8, 12, 6]);
  const ring = [m.findEdge(0, 1), m.findEdge(1, 2), m.findEdge(2, 3)];
  expect(select('edge', ring)).toEqual([4, 3, 0]);
  selectOne(m, 'edge', ring[1], true);
  expect(counts(m)).toEqual([4, 2, 0]);
  // From edges to faces only complete faces stay.
  flush(m, 'face');
  expect(counts(m)).toEqual([0, 0, 0]);
});

test('a selection can be stored and put back', () => {
  const m = editable(cube(1));
  selectOne(m, 'face', 3, false);
  const stored = readSelection(m);
  selectAll(m, 'face', true);
  writeSelection(m, stored, 'face');
  expect(readSelection(m)).toEqual(stored);
});

function extruded(mesh: MeshData, faces: number[], distance: number) {
  const m = editable(mesh);
  for (const f of faces) selectOne(m, 'face', f, true);
  const { normal } = extrudeFaces(m)!;
  expect(validateEditMesh(m)).toEqual([]);
  const out = m.compact(mesh);
  expect(validateEditMesh(out)).toEqual([]);
  flush(out, 'face');
  const { verts } = readSelection(out);
  moveVerts(out, verts, out.co.slice(), normal.map((c) => c * distance) as [number, number, number]);
  return { mesh: out.toMesh(mesh), edit: out, normal };
}

test('extrude one face of a cube', () => {
  const { mesh, edit, normal } = extruded(cube(1), [1], 3);
  expect(normal).toEqual([0, 0, 1]);
  const m = measure(mesh);
  expect([m.vertices, m.edges, m.faces, m.closed]).toEqual([12, 20, 10, true]);
  expect(m.volume).toBeCloseTo(8 + 4 * 3, 12);
  expect(m.bbox![1][2]).toBe(4);
  expect(counts(edit)).toEqual([4, 4, 1]);
});

test('extrude two neighbouring faces as one region', () => {
  // 6 outline edges. Two vertices on the shared edge ends belong to the outline as well.
  const { mesh, normal } = extruded(cube(1), [1, 3], 1);
  const half = Math.SQRT1_2;
  normal.forEach((c, k) => {
    expect(c).toBeCloseTo([half, 0, half][k], 12);
  });
  const m = measure(mesh);
  expect([m.vertices, m.faces, m.closed]).toEqual([8 + 6, 6 + 6, true]);
  expect(m.vertices - m.edges + m.faces).toBe(2);
});

test('extrude a region with an inner vertex: no loose parts stay behind', () => {
  const floor = grid(4, 4);
  // The four faces around the middle vertex, 12.
  const { mesh } = extruded(floor, [5, 6, 9, 10], 1);
  const m = measure(mesh);
  // 9 new vertices, the old middle one gone; 8 walls; 4 inner edges gone and 12 + 8 made.
  expect([m.vertices, m.faces, m.edges]).toEqual([25 + 9 - 1, 16 + 8, 40 - 4 + 12 + 8]);
  expect(mesh.looseEdges).toBeUndefined();
});

test('extrude a single quad gives a closed box', () => {
  const m = measure(extruded(grid(1, 1), [0], 2).mesh);
  expect([m.vertices, m.edges, m.faces, m.closed]).toEqual([8, 12, 6, true]);
  expect(m.volume).toBeCloseTo(2, 12);
});

test('regions that touch in a corner stay manifold', () => {
  const m = measure(extruded(grid(2, 2), [0, 3], 1).mesh);
  // Two regions of one quad, each with four vertices and four walls of its own. Both are attached to the others.
  expect([m.vertices, m.faces]).toEqual([9 + 8, 4 + 8]);
});

test('extrude everything only moves it', () => {
  const m = measure(extruded(cube(1), [0, 1, 2, 3, 4, 5], 1).mesh);
  expect([m.vertices, m.edges, m.faces, m.closed]).toEqual([8, 12, 6, true]);
  expect(m.volume).toBeCloseTo(8, 12);
});

test('extrude carries material, smoothing, corner values and edge marks', () => {
  const mesh = decoratedCube();
  // Face 0 has corners 0 3 2 1; the marked edges 0-1 and 1-2 lie on it.
  const { mesh: out, normal } = extruded(mesh, [0], 1);
  expect(normalize(normal)).toEqual([0, 0, -1]);
  expect(out.faceSizes).toHaveLength(10);
  expect(out.edgeAttrs!.edges).toHaveLength(6 + 4);
  expect(out.edgeAttrs!.crease!.filter((c) => c === 0.5)).toHaveLength(2);
  expect(out.cornerAttrs!.uv0).toHaveLength(2 * out.corners.length);
  expect(out.looseEdges).toEqual([8, 9]);
});

test('nothing selected, nothing extruded', () => {
  const m = editable(cube(1));
  expect(extrudeFaces(m)).toBeUndefined();
  expect(m.toMesh()).toEqual(cube(1));
  expect(m.fFlags.some((f) => f & SELECT)).toBe(false);
});
