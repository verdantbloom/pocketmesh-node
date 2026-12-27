import { type Mat4, transformPoint } from '../math/mat4.ts';
import type { Projector, Ray } from '../math/projector.ts';
import { addScaled, cross, dot, pointAt, sub, type Vec3 } from '../math/vec.ts';
import type { DisplayMesh } from '../tri/display.ts';

/** A mesh placed in the world. */
export interface Pickable {
  matrix: Mat4;
  display: DisplayMesh;
}

export interface Hit {
  distance: number;
  /** Position in the list of pickables. */
  item: number;
  face: number;
}

/** How near a click must be to a vertex or an edge, in CSS pixels. */
export const PICK_RADIUS = 12;

/** Nearest face along a ray, from either side. */
export function hitFace(ray: Ray, items: Pickable[]): Hit | undefined {
  let best: Hit | undefined;
  items.forEach(({ matrix, display }, item) => {
    const p = display.positions;
    for (let t = 0; t < display.face.length; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => transformPoint(matrix, pointAt(p, 3 * t + k)));
      const distance = hitTriangle(ray, a, b, c);
      if (distance !== undefined && !(best && best.distance <= distance))
        best = { distance, item, face: display.face[t] };
    }
  });
  return best;
}

function hitTriangle({ origin, direction }: Ray, a: Vec3, b: Vec3, c: Vec3): number | undefined {
  const [ab, ac] = [sub(b, a), sub(c, a)];
  const h = cross(direction, ac);
  const det = dot(ab, h);
  if (det === 0) return undefined;
  const s = sub(origin, a);
  const u = dot(s, h) / det;
  const q = cross(s, ab);
  const v = dot(direction, q) / det;
  const distance = dot(ac, q) / det;
  // A little slack, so that a ray through the seam of two triangles hits at least one.
  return u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9 && distance >= 0 ? distance : undefined;
}

interface Candidate {
  index: number;
  /** Pixels from the pointer. */
  gap: number;
  point: Vec3;
}

/** The nearest candidate that no face hides. */
function firstVisible(projector: Projector, items: Pickable[], candidates: Candidate[]): number | undefined {
  candidates.sort((a, b) => a.gap - b.gap);
  return candidates.find(({ point }) => {
    const at = projector.project(point);
    if (!at) return false;
    const ray = projector.ray(at.x, at.y);
    const hit = hitFace(ray, items);
    // The faces that meet at the point are hit at about the same distance; allow for half a pixel.
    return !hit || hit.distance >= dot(sub(point, ray.origin), ray.direction) - projector.sizeAt(point) / 2;
  })?.index;
}

/** Vertex under the pointer. `points` are world positions; `items` hide what is behind them. */
export function pickVertex(
  projector: Projector,
  x: number,
  y: number,
  points: Vec3[],
  items: Pickable[],
): number | undefined {
  const near: Candidate[] = [];
  points.forEach((point, index) => {
    const at = projector.project(point);
    const gap = at ? Math.hypot(at.x - x, at.y - y) : Infinity;
    if (gap <= PICK_RADIUS) near.push({ index, gap, point });
  });
  return firstVisible(projector, items, near);
}

/** Edge under the pointer, from pairs of world positions. */
export function pickEdge(
  projector: Projector,
  x: number,
  y: number,
  segments: [Vec3, Vec3][],
  items: Pickable[],
): number | undefined {
  const near: Candidate[] = [];
  segments.forEach(([a, b], index) => {
    const [p, q] = [projector.project(a), projector.project(b)];
    if (!p || !q) return;
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const length = dx * dx + dy * dy;
    const s = length > 0 ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / length)) : 0;
    const gap = Math.hypot(p.x + s * dx - x, p.y + s * dy - y);
    if (gap > PICK_RADIUS) return;
    // Halfway on the screen is not halfway in space when one end is further away.
    const along = (s * p.w) / (s * p.w + (1 - s) * q.w);
    near.push({ index, gap, point: addScaled(a, along, sub(b, a)) });
  });
  return firstVisible(projector, items, near);
}
