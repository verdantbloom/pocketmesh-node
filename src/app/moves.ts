import { findObject, meshOf, withMesh, withObject, worldMatrices } from '../core/doc/edit.ts';
import { IDENTITY, invert, type Mat4, transformDirection, transformPoint } from '../core/math/mat4.ts';
import { cross, dot, normalize, type Vec3 } from '../core/math/vec.ts';
import { extrudeFaces } from '../core/ops/extrude.ts';
import { moveVerts } from '../core/ops/move.ts';
import { flush } from '../core/select/select.ts';
import {
  currentState,
  doc,
  edit,
  record,
  restore,
  type State,
  selectedObjects,
  selectMode,
  touch,
} from './store.ts';

/**
 * A move in progress. `apply` may be called any number of times, always with the whole distance from the start.
 * Afterwards call `confirm` for one undo step, or `cancel` for the exact state from before.
 */
export interface Move {
  label: string;
  /** Centre of what moves, in world space. */
  pivot: Vec3;
  /** Direction the tool starts locked to. */
  axis?: Vec3;
  apply(delta: Vec3): void;
  confirm(): void;
  cancel(): void;
}

function centre(points: Vec3[]): Vec3 {
  return [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length) as Vec3;
}

/** Moves the selected elements, or in Object Mode the selected objects. Undefined when nothing is selected. */
export function startGrab(): Move | undefined {
  return edit.value ? moveElements() : moveObjects();
}

/** Extrudes the selected faces and starts moving them along their normal. */
export function startExtrude(): Move | undefined {
  const session = edit.value;
  if (!session) return undefined;
  const before = currentState();
  const extruded = extrudeFaces(session.mesh);
  if (!extruded) return undefined;
  const mesh = session.mesh.compact(meshOf(doc.value, findObject(doc.value, session.objectId)));
  flush(mesh, 'face');
  flush(mesh, selectMode.value);
  edit.value = { ...session, mesh };
  touch();
  const move = moveElements(before);
  const matrix = worldMatrices(doc.value).get(session.objectId) ?? IDENTITY;
  return move && { ...move, axis: worldNormal(matrix, extruded.normal) };
}

/** Transforms two tangents instead of the normal, which keeps the right angle under any scale. */
function worldNormal(matrix: Mat4, normal: Vec3): Vec3 {
  const u = cross(normal, Math.abs(normal[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  const v = cross(normal, u);
  const n = normalize(cross(transformDirection(matrix, u), transformDirection(matrix, v))) ?? normal;
  const sign = dot(n, transformDirection(matrix, normal)) < 0 ? -1 : 1;
  // Adding 0 turns -0 into 0.
  return n.map((c) => c * sign + 0) as Vec3;
}

/** `extrudedFrom` is the state before an extrusion that this move completes. */
function moveElements(extrudedFrom?: State): Move | undefined {
  const session = edit.value;
  if (!session) return undefined;
  const { mesh, objectId, meshId } = session;
  const before = extrudedFrom ?? currentState();
  const verts = currentState().selection?.elements.verts ?? [];
  if (verts.length === 0) return undefined;
  const matrix = worldMatrices(doc.value).get(objectId) ?? IDENTITY;
  const toObject = invert(matrix) ?? IDENTITY;
  const start = mesh.co.slice();
  const label = extrudedFrom ? 'Extrude' : 'Grab';
  let moved = false;
  return {
    label,
    pivot: centre(verts.map((v) => transformPoint(matrix, mesh.position(v)))),
    apply(delta) {
      const local = transformDirection(toObject, delta);
      moved = local.some((c) => c !== 0);
      moveVerts(mesh, verts, start, local);
      touch();
    },
    confirm() {
      const old = meshOf(doc.value, findObject(doc.value, objectId));
      if (!old || !(moved || extrudedFrom)) return;
      // After a plain move, every list but the positions stays exactly as it was in the file.
      const data = extrudedFrom
        ? mesh.toMesh(old)
        : { ...old, positions: Array.from(mesh.co.subarray(0, 3 * mesh.vertCount)) };
      doc.value = withMesh(doc.value, meshId, data);
      record(label, before);
    },
    cancel() {
      if (extrudedFrom) restore(extrudedFrom);
      else {
        mesh.co.set(start);
        touch();
      }
    },
  };
}

function moveObjects(): Move | undefined {
  const before = currentState();
  const document = before.doc;
  const matrices = worldMatrices(document);
  const selected = selectedObjects.value;
  const parentOf = (id: string | null | undefined) => findObject(document, id ?? undefined);
  // A child of a selected object already moves with it.
  const moving = document.objects.filter((o) => {
    for (let p = parentOf(o.parent); p; p = parentOf(p.parent)) if (selected.has(p.id)) return false;
    return selected.has(o.id);
  });
  if (moving.length === 0) return undefined;
  return {
    label: 'Move',
    pivot: centre(moving.map((o) => transformPoint(matrices.get(o.id)!, [0, 0, 0]))),
    apply(delta) {
      let next = document;
      for (const { id, parent, translate } of moving) {
        const toParent = invert((parent && matrices.get(parent)) || IDENTITY) ?? IDENTITY;
        const d = transformDirection(toParent, delta);
        if (d.some((c) => c !== 0))
          next = withObject(next, id, { translate: translate.map((c, k) => c + d[k]) as Vec3 });
      }
      doc.value = next;
    },
    confirm() {
      if (doc.value !== document) record('Move', before);
    },
    cancel() {
      doc.value = document;
    },
  };
}
