import { computed } from '@preact/signals';
import { findObject, meshOf, worldMatrices } from '../core/doc/edit.ts';
import { evaluateObject } from '../core/doc/evaluate.ts';
import type { MeshDocument, Modifier, SceneObject } from '../core/doc/types.ts';
import { transformPoint } from '../core/math/mat4.ts';
import { type Box3, boundsOf, pointAt, type Vec3 } from '../core/math/vec.ts';
import { SELECT } from '../core/mesh/editmesh.ts';
import type { MeshData } from '../core/mesh/types.ts';
import type { Pickable } from '../core/select/pick.ts';
import type { SelectMode } from '../core/select/select.ts';
import { type DisplayMesh, displayMesh } from '../core/tri/display.ts';
import { doc, edit, revision, selectedObjects, selectMode } from './store.ts';

export interface SceneItem extends Pickable {
  id: string;
  selected: boolean;
}

/** The mesh being edited, without its modifiers. Flags are 1 for selected parts and 0 for others. */
export interface Cage extends Pickable {
  mode: SelectMode;
  /** One flag per triangle. */
  triangleFlags: Float32Array;
  /** Two flags per edge, one for each end. */
  edgeFlags: Float32Array;
  points: Float32Array;
  /** One flag per vertex. */
  pointFlags: Float32Array;
}

/** Moving or selecting an object changes neither its mesh nor its modifiers, so the result can be used again. */
const cache = new WeakMap<MeshData, { modifiers: Modifier[] | undefined; display: DisplayMesh }[]>();

function shownMesh(document: MeshDocument, object: SceneObject): DisplayMesh | undefined {
  const mesh = meshOf(document, object);
  if (!mesh) return undefined;
  const list = cache.get(mesh) ?? [];
  cache.set(mesh, list);
  let shown = list.find((s) => s.modifiers === object.modifiers);
  if (!shown) {
    const display = displayMesh(evaluateObject(document, object)!.mesh);
    shown = { modifiers: object.modifiers, display };
    list.push(shown);
  }
  return shown.display;
}

/** Everything to draw except the object in Edit Mode. */
export const items = computed<SceneItem[]>(() => {
  const document = doc.value;
  const matrices = worldMatrices(document);
  const out: SceneItem[] = [];
  for (const object of document.objects) {
    if (object.visible === false || object.id === edit.value?.objectId) continue;
    const display = shownMesh(document, object);
    if (!display) continue;
    const selected = selectedObjects.value.has(object.id);
    out.push({ id: object.id, matrix: matrices.get(object.id)!, display, selected });
  }
  return out;
});

export const cage = computed<Cage | undefined>(() => {
  revision.value;
  const e = edit.value;
  if (!e || !findObject(doc.value, e.objectId)) return undefined;
  const { mesh } = e;
  const mode = selectMode.value;
  const data = mesh.toMesh();
  const display = displayMesh(data);
  const flag = (flags: Uint8Array, i: number) => (flags[i] & SELECT ? 1 : 0);
  // The edges of a display mesh come in an order of its own. Picking needs the order of the editing structure.
  const edges = new Float32Array(6 * mesh.edgeCount);
  const edgeFlags = new Float32Array(2 * mesh.edgeCount);
  for (let i = 0; i < 2 * mesh.edgeCount; i++) {
    const v = mesh.eV[i];
    for (let k = 0; k < 3; k++) edges[3 * i + k] = mesh.co[3 * v + k];
    edgeFlags[i] = mode === 'vertex' ? flag(mesh.vFlags, v) : flag(mesh.eFlags, i >> 1);
  }
  return {
    matrix: worldMatrices(doc.value).get(e.objectId)!,
    display: { ...display, edges },
    mode,
    triangleFlags: Float32Array.from(display.face, (f) => flag(mesh.fFlags, f)),
    edgeFlags,
    points: Float32Array.from(data.positions),
    pointFlags: Float32Array.from({ length: mesh.vertCount }, (_, v) => flag(mesh.vFlags, v)),
  };
});

/** Box around everything visible, in world space. */
export const bounds = computed<Box3 | undefined>(() => {
  const corners: number[] = [];
  const add = (matrix: Pickable['matrix'], positions: Float32Array) => {
    const box = boundsOf(positions);
    if (!box) return;
    for (let i = 0; i < 8; i++) {
      const corner = [0, 1, 2].map((k) => box[(i >> k) & 1][k]) as Vec3;
      corners.push(...transformPoint(matrix, corner));
    }
  };
  for (const { matrix, display } of items.value) {
    add(matrix, display.positions);
    add(matrix, display.edges);
  }
  if (cage.value) add(cage.value.matrix, cage.value.points);
  return boundsOf(corners);
});

/** World positions of the vertices being edited. */
export function cagePoints({ matrix, points }: Cage): Vec3[] {
  return Array.from({ length: points.length / 3 }, (_, v) => transformPoint(matrix, pointAt(points, v)));
}

/** World positions of the ends of the edges being edited. */
export function cageSegments({ matrix, display, edgeFlags }: Cage): [Vec3, Vec3][] {
  const at = (i: number) => transformPoint(matrix, pointAt(display.edges, i));
  return Array.from({ length: edgeFlags.length / 2 }, (_, e) => [at(2 * e), at(2 * e + 1)]);
}
