import type { Vec3 } from '../math/vec.ts';
import type { EditMesh } from '../mesh/editmesh.ts';

/** Puts each vertex at its place in `start` plus `delta`. Repeating it with new deltas adds up no rounding. */
export function moveVerts(mesh: EditMesh, verts: number[], start: Float64Array, delta: Vec3): void {
  for (const v of verts) for (let k = 0; k < 3; k++) mesh.co[3 * v + k] = start[3 * v + k] + delta[k];
}
