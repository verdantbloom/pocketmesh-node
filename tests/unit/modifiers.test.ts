import { expect, test } from 'vitest';
import type { Modifier } from '../../src/core/doc/types.ts';
import { validateDocument } from '../../src/core/doc/validate.ts';
import { pointAt, type Vec3 } from '../../src/core/math/vec.ts';
import { measure } from '../../src/core/mesh/measure.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import type { MeshData } from '../../src/core/mesh/types.ts';
import { evaluate } from '../../src/core/modifiers/stack.ts';
import { subdivide } from '../../src/core/modifiers/subdivide.ts';
import { triangulate } from '../../src/core/tri/triangulate.ts';
import { decoratedCube, docWith, grid } from '../helpers/doc.ts';

const modifier = (type: string, params: Record<string, unknown>, enabled = true): Modifier => ({
  id: 'mod',
  type,
  enabled,
  params,
});
const run = (mesh: MeshData, type: string, params: Record<string, unknown>) => {
  const { mesh: out, issues } = evaluate(mesh, [modifier(type, params)]);
  expect(issues).toEqual([]);
  expect(validateDocument(docWith(out))).toEqual([]);
  return out;
};
const expectPoint = (mesh: MeshData, v: number, expected: Vec3) => {
  pointAt(mesh.positions, v).forEach((c, k) => {
    expect(c).toBeCloseTo(expected[k], 12);
  });
};

test('catmull-clark on a cube: the values worked out by hand', () => {
  // Corner: F = 1/3 (1,1,1), R = 2/3 (1,1,1), n = 3, so (F + 2R) / 3 = 5/9. Edge: (1 + 1 + 1 + 0) / 4 = 3/4.
  const out = subdivide(cube(1), 'catmull-clark');
  const sizes = Array.from({ length: 26 }, (_, v) =>
    pointAt(out.positions, v)
      .map((c) => Math.abs(c))
      .sort(),
  );
  sizes.forEach((p, v) => {
    const expected = v < 8 ? [5 / 9, 5 / 9, 5 / 9] : v < 20 ? [0, 0.75, 0.75] : [0, 0, 1];
    p.forEach((c, k) => {
      expect(c).toBeCloseTo(expected[k], 12);
    });
  });
});

test('catmull-clark on an open sheet: boundary and interior rules', () => {
  // 2 x 2 quads with the middle raised to 16. Vertex 4 is the middle, 1 is mid-side, 0 a corner.
  const sheet = grid(2, 2);
  sheet.positions[3 * 4 + 2] = 16;
  const out = subdivide(sheet, 'catmull-clark');
  // Interior, n = 4: F = 4, R = 8, P = 16, so (4 + 16 + 16) / 4 = 9.
  expectPoint(out, 4, [1, 1, 9]);
  // Mid-side, neighbours along the boundary (0,0,0) and (2,0,0): stays, and ignores the raised middle.
  expectPoint(out, 1, [1, 0, 0]);
  // Corner, neighbours (1,0,0) and (0,1,0): 1/8 + 1/8 along each axis.
  expectPoint(out, 0, [1 / 8, 1 / 8, 0]);
  // Edge 1-4 is interior: (0 + 16 + 4 + 4) / 4 = 6. Edge 0-1 is on the boundary: its midpoint.
  const heights = Array.from({ length: out.positions.length / 3 }, (_, v) => pointAt(out.positions, v));
  expect(heights).toContainEqual([1, 0.5, 6]);
  expect(heights).toContainEqual([0.5, 0, 0]);
  expect(measure(out).faces).toBe(16);
});

test('catmull-clark agrees with the bicubic B-spline mask on a regular grid', () => {
  // The vertex mask of uniform bicubic B-splines is (1, 6, 1) x (1, 6, 1) / 64.
  const sheet = grid(4, 4);
  const height = (x: number, y: number) => 3 * x * x - 2 * x * y + y * y * y;
  for (let v = 0; v < 25; v++) sheet.positions[3 * v + 2] = height(v % 5, Math.floor(v / 5));
  let expected = 0;
  [-1, 0, 1].forEach((i) => {
    [-1, 0, 1].forEach((j) => {
      expected += ((i ? 1 : 6) * (j ? 1 : 6) * height(2 + i, 2 + j)) / 64;
    });
  });
  expect(subdivide(sheet, 'catmull-clark').positions[3 * 12 + 2]).toBeCloseTo(expected, 10);
});

test('catmull-clark leaves non-manifold vertices where they are', () => {
  // Two triangles that touch in vertex 0 only, and three quads on one edge.
  const bow = subdivide(
    {
      positions: [0, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, -1, -1, 0],
      faceSizes: [3, 3],
      corners: [0, 1, 2, 0, 3, 4],
    },
    'catmull-clark',
  );
  expectPoint(bow, 0, [0, 0, 0]);
  const fins = subdivide(
    {
      positions: [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 1, -1, 0, 0, -1, 0, 1, 0, 1, 0, 0, 1, 1],
      faceSizes: [4, 4, 4],
      corners: [0, 2, 3, 1, 0, 1, 5, 4, 0, 6, 7, 1],
    },
    'catmull-clark',
  );
  expectPoint(fins, 0, [0, 0, 0]);
  expectPoint(fins, 1, [0, 0, 1]);
});

test('levels multiply the faces by four and keep the solid closed', () => {
  for (const scheme of ['simple', 'catmull-clark']) {
    const m = measure(run(cube(1), 'subdivide', { levels: 3, scheme }));
    // F = 6 * 4^3, E = 2F and V = F + 2 on a closed quad mesh without holes.
    expect([m.faces, m.edges, m.vertices, m.closed]).toEqual([384, 768, 386, true]);
  }
  expect(run(cube(1), 'subdivide', { levels: 0, scheme: 'simple' })).toEqual(cube(1));
});

test('mirror on all three axes builds a cube from one eighth', () => {
  const corner = cube(1);
  corner.positions = corner.positions.map((p) => (p + 1) / 2);
  // Keep the three outer faces only.
  const open: MeshData = {
    positions: corner.positions,
    faceSizes: [4, 4, 4],
    corners: [4, 5, 6, 7, 1, 2, 6, 5, 2, 3, 7, 6],
  };
  const merged = measure(
    run(open, 'mirror', { axes: [true, true, true], merge: true, mergeDistance: 0.001 }),
  );
  // Vertex 0 at the origin is loose and stays. The rest is a cube of 2 x 2 quads per side: 26 vertices.
  expect([merged.vertices, merged.edges, merged.faces, merged.closed]).toEqual([27, 48, 24, true]);
  expect(merged.volume).toBeCloseTo(8, 12);
});

test('mirror: snaps to the plane, drops faces on it, and doubles everything without merge', () => {
  const box = cube(1);
  box.positions = box.positions.map((p, i) => (i % 3 === 0 ? p + 1.0005 : p));
  const merged = run(box, 'mirror', { axes: [true, false, false], merge: true, mergeDistance: 0.001 });
  const m = measure(merged);
  // The face at x = 0 is kept once, inside.
  expect([m.vertices, m.faces]).toEqual([12, 11]);
  expect(merged.positions.filter((p, i) => i % 3 === 0 && p === 0)).toHaveLength(4);
  const apart = measure(run(box, 'mirror', { axes: [true, false, false], merge: false }));
  expect([apart.vertices, apart.faces, apart.closed]).toEqual([16, 12, true]);
  expect(apart.volume).toBeCloseTo(16, 12);
});

test('every modifier carries the attributes along', () => {
  const mesh = decoratedCube();
  const mirrored = run(mesh, 'mirror', { axes: [false, true, false], merge: false });
  expect(mirrored.faceMaterial).toEqual([...mesh.faceMaterial!, ...mesh.faceMaterial!]);
  expect(mirrored.looseEdges).toEqual([8, 9, 18, 19]);
  expect(mirrored.edgeAttrs).toEqual({
    edges: [0, 1, 1, 2, 8, 9, 10, 11, 11, 12, 18, 19],
    crease: [0.25, 0.5, 0.75, 0.25, 0.5, 0.75],
    sharp: [1, 0, 0, 1, 0, 0],
    seam: [0, 1, 0, 0, 1, 0],
  });
  // The first face, corners 0 1 2 3, comes back as 0 3 2 1.
  expect(mirrored.cornerAttrs!.uv0!.slice(48, 56)).toEqual([0, 3, 2, 1].flatMap((c) => [c / 100, c / 50]));

  const row = run(mesh, 'array', { count: 3, offset: [10, 0, -1] });
  expect(pointAt(row.positions, 20)).toEqual([19, -1, -3]);
  expect(row.edgeAttrs!.edges).toHaveLength(18);
  expect(row.looseEdges).toEqual([8, 9, 18, 19, 28, 29]);

  const split = run(mesh, 'subdivide', { levels: 1, scheme: 'simple' });
  expect(split.faceSmooth!.slice(0, 8)).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
  // Edges 0-1 and 1-2 become two edges each; the loose edge stays whole.
  expect(split.edgeAttrs!.edges).toHaveLength(10);
  expect(split.looseEdges).toEqual([8, 9]);
  expect(split.cornerAttrs!.uv0!.slice(0, 8)).toEqual([0, 0, 0.005, 0.01, 0.015, 0.03, 0.015, 0.03]);

  const triangles = run(mesh, 'triangulate', {});
  expect(triangles.faceMaterial).toEqual([0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1]);
  expect(triangles.cornerAttrs!.uv0).toHaveLength(72);
});

test('quads split on the shorter diagonal, first to third corner on a tie', () => {
  const quad = (x: number): MeshData => ({
    positions: [0, 0, 0, 1, 0, 0, x, x, 0, 0, 1, 0],
    faceSizes: [4],
    corners: [0, 1, 2, 3],
  });
  expect(triangulate(quad(1)).corners).toEqual([0, 1, 2, 0, 2, 3]);
  expect(triangulate(quad(0.8)).corners).toEqual([0, 1, 2, 0, 2, 3]);
  expect(triangulate(quad(1.2)).corners).toEqual([0, 1, 3, 1, 2, 3]);
});

test.each([
  ['L shape', [0, 0, 2, 0, 2, 1, 1, 1, 1, 2, 0, 2], 3],
  ['triangle with a corner in the middle of each side', [0, 0, 1, 0, 2, 0, 1, 1, 0, 2, 0, 1], 2],
  ['comb', [0, 0, 5, 0, 5, 3, 4, 3, 4, 1, 3, 1, 3, 3, 2, 3, 2, 1, 1, 1, 1, 3, 0, 3], 11],
])('ear clipping: %s', (_, outline, area) => {
  const n = outline.length / 2;
  for (const place of [
    (x: number, y: number) => [x, y, 0],
    (x: number, y: number) => [7, x, y],
    (x: number, y: number) => [y, -x, x + y],
  ]) {
    const mesh: MeshData = {
      positions: Array.from({ length: n }, (_, i) => place(outline[2 * i], outline[2 * i + 1])).flat(),
      faceSizes: [n],
      corners: Array.from({ length: n }, (_, i) => i),
    };
    const { corners } = triangulate(mesh);
    expect(corners).toHaveLength(3 * (n - 2));
    // Every side of the outline is a side of a triangle, so neighbours stay joined.
    const sides = new Set(corners.map((c, i) => `${c} ${corners[i % 3 === 2 ? i - 2 : i + 1]}`));
    for (let i = 0; i < n; i++) expect(sides).toContain(`${i} ${(i + 1) % n}`);
    // Triangles that overlapped would add up to more. The third placement stretches areas.
    const flat = place(0, 0).length === 3 && place(1, 0)[2] !== 1;
    if (flat) expect(measure(mesh).area).toBeCloseTo(area, 12);
  }
});

test('modifiers run in order, and a disabled one does nothing', () => {
  const { mesh, issues } = evaluate(cube(1), [
    modifier('array', { count: 2, offset: [5, 0, 0] }),
    modifier('solidify', { thickness: 1 }, false),
    modifier('triangulate', {}),
  ]);
  expect(issues).toEqual([]);
  expect(measure(mesh).faces).toBe(24);
});

test.each<[string, Record<string, unknown>, RegExp]>([
  ['solidify', { thickness: 1, offset: 0 }, /does not know the type "solidify"/],
  ['subdivide', { levels: 7, scheme: 'simple' }, /"levels" must be a whole number from 0 to 6/],
  ['subdivide', { levels: 1, scheme: 'loop' }, /"scheme" must be/],
  ['array', { count: 0, offset: [0, 0, 0] }, /"count" must be a whole number from 1/],
  ['array', { count: 1e9, offset: [0, 0, 0] }, /too large/],
  ['mirror', { axes: [true] }, /"axes" must be/],
  ['mirror', { axes: [true, false, false], merge: true }, /"mergeDistance"/],
])('skipped with a message: %s %j', (type, params, message) => {
  const { mesh, issues } = evaluate(cube(1), [modifier(type, params)]);
  expect(mesh).toEqual(cube(1));
  expect(issues).toHaveLength(1);
  expect(issues[0]).toMatch(message);
});
