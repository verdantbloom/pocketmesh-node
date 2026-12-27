import { expect, test } from 'vitest';
import { compose, IDENTITY, invert, multiply, transformPoint } from '../../src/core/math/mat4.ts';
import { Projector } from '../../src/core/math/projector.ts';
import { addScaled, type Vec3 } from '../../src/core/math/vec.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import { hitFace, pickEdge, pickVertex } from '../../src/core/select/pick.ts';
import { displayMesh } from '../../src/core/tri/display.ts';
import { chordOf } from '../../src/input/keymap.ts';

/** Camera at (0, 0, 10) looking down, 90 degrees high, 200 x 100 pixels. X is right and Y up on the screen. */
const [near, far] = [1, 100];
const perspective = multiply(
  [0.5, 0, 0, 0, 0, 1, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0],
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -10, 1],
);
const above = new Projector(perspective, 200, 100);
/** The same, seen from a slant, so that no axis is special. */
const slanted = new Projector(multiply(perspective, compose([0, 0, 0], [50, 0, 30], [1, 1, 1])), 200, 100);

test('rotation is X first, then Y, then Z', () => {
  // (0, 1, 0) turns about X to (0, 0, 1), about Y to (1, 0, 0), about Z to (0, 1, 0).
  expect(transformPoint(compose([0, 0, 0], [90, 90, 90], [1, 1, 1]), [0, 1, 0])).toEqual([0, 1, 0]);
  expect(transformPoint(compose([1, 2, 3], [90, 0, 0], [1, 2, 1]), [0, 1, 0])).toEqual([1, 2, 5]);
});

test('a matrix times its inverse is the identity', () => {
  const m = compose([3, -4, 5], [20, 130, -70], [2, -3, 0.5]);
  multiply(m, invert(m)!).forEach((v, i) => {
    expect(v).toBeCloseTo(IDENTITY[i], 12);
  });
  expect(invert(compose([0, 0, 0], [0, 0, 0], [1, 0, 1]))).toBeUndefined();
});

test('projecting and casting a ray back meet', () => {
  expect(above.project([0, 0, 0])).toMatchObject({ x: 100, y: 50 });
  expect(above.project([10, 0, 0])).toMatchObject({ x: 150, y: 50 });
  expect(above.project([0, 0, 11])).toBeUndefined();
  const p: Vec3 = [1, 2, -3];
  const at = slanted.project(p)!;
  const { origin, direction } = slanted.ray(at.x, at.y);
  const t = direction.reduce((sum, d, k) => sum + d * (p[k] - origin[k]), 0);
  addScaled(origin, t, direction).forEach((c, k) => {
    expect(c).toBeCloseTo(p[k], 9);
  });
});

test('moving along an axis follows the pointer, in perspective too', () => {
  const pivot: Vec3 = [1, 0.5, 1];
  for (const axis of [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ] as Vec3[]) {
    const from = slanted.project(pivot)!;
    for (const distance of [2, -1.5]) {
      const to = slanted.project(addScaled(pivot, distance, axis))!;
      expect(slanted.moveOnAxis(pivot, axis, to.x - from.x, to.y - from.y)).toBeCloseTo(distance, 9);
    }
  }
  // Straight at the viewer there is nothing to follow.
  expect(above.moveOnAxis([0, 0, 0], [0, 0, 1], 5, 5)).toBe(0);
  // Pointing past the vanishing point gives a large distance, not a jump to the other side.
  expect(slanted.moveOnAxis(pivot, [0, 1, 0], 1e5, -1e5)).not.toBeNaN();
});

test('moving in the view plane follows the pointer', () => {
  const pivot: Vec3 = [1, 0.5, 1];
  const from = slanted.project(pivot)!;
  const to = slanted.project(addScaled(pivot, 1, slanted.moveInView(pivot, 20, -10)))!;
  expect([to.x - from.x, to.y - from.y].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([20, -10]);
});

test('picking takes the nearest part that is not hidden', () => {
  const item = { matrix: compose([0, 0, 0], [0, 0, 0], [2, 2, 2]), display: displayMesh(cube(1)) };
  const points = Array.from({ length: 8 }, (_, v) =>
    transformPoint(item.matrix, cube(1).positions.slice(3 * v, 3 * v + 3) as Vec3),
  );
  // Vertex 6 is the top corner at (2, 2, 2). Vertex 2 below it is hidden.
  const top = above.project(points[6])!;
  const below = above.project(points[2])!;
  expect(pickVertex(above, top.x + 3, top.y - 3, points, [item])).toBe(6);
  expect(pickVertex(above, below.x, below.y, points, [item])).toBe(6);
  expect(pickVertex(above, below.x, below.y, points, [])).toBe(2);
  expect(pickVertex(above, top.x + 40, top.y, points, [item])).toBeUndefined();

  const segments: [Vec3, Vec3][] = [
    [points[2], points[3]],
    [points[6], points[7]],
  ];
  expect(pickEdge(above, 100, top.y + 2, segments, [item])).toBe(1);
  expect(hitFace(above.ray(100, 50), [item])).toMatchObject({
    item: 0,
    face: 1,
    distance: expect.closeTo(7, 9),
  });
  expect(hitFace(above.ray(1, 1), [item])).toBeUndefined();
});

test('keys: letters as printed, digits by position', () => {
  const press = (key: string, code: string, modifiers = {}) =>
    chordOf({ key, code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...modifiers });
  expect(press('g', 'KeyG')).toBe('g');
  // On a German keyboard the key printed Z sits where Y is on an English one.
  expect(press('z', 'KeyY')).toBe('z');
  expect(press('Z', 'KeyZ', { ctrlKey: true, shiftKey: true })).toBe('shift+ctrl+z');
  expect(press('z', 'KeyZ', { metaKey: true })).toBe('ctrl+z');
  expect(press('å', 'KeyA', { altKey: true })).toBe('alt+a');
  expect(press('п', 'KeyG')).toBe('g');
  expect(press('&', 'Digit1')).toBe('1');
  expect(press('Tab', 'Tab')).toBe('tab');
});
