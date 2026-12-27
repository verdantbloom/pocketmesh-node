import { type Mat4, transformPoint } from '../math/mat4.ts';
import { pointAt } from '../math/vec.ts';
import { append } from '../mesh/topology.ts';
import type { MeshData } from '../mesh/types.ts';
import { type Evaluation, evaluate } from '../modifiers/stack.ts';
import { meshOf, worldMatrices } from './edit.ts';
import type { MeshDocument, SceneObject } from './types.ts';

/** The object's mesh after its modifiers, in object space. Undefined for an object without a mesh. */
export function evaluateObject(doc: MeshDocument, object: SceneObject): Evaluation | undefined {
  const mesh = meshOf(doc, object);
  if (!mesh) return undefined;
  const result = evaluate(mesh, object.modifiers ?? []);
  const name = object.name || object.id;
  return { mesh: result.mesh, issues: result.issues.map((i) => `"${name}": ${i}`) };
}

/** Geometry of all objects in world space as one mesh, for measuring. Attributes are left out. */
export function evaluateScene(doc: MeshDocument): { mesh: MeshData; issues: string[] } {
  const mesh = { positions: [], faceSizes: [], corners: [], looseEdges: [] as number[] } as MeshData;
  const issues: string[] = [];
  const matrices = worldMatrices(doc);
  for (const object of doc.objects) {
    const result = evaluateObject(doc, object);
    if (!result) continue;
    issues.push(...result.issues);
    const base = mesh.positions.length / 3;
    const m = matrices.get(object.id) as Mat4;
    for (let v = 0; 3 * v < result.mesh.positions.length; v++)
      mesh.positions.push(...transformPoint(m, pointAt(result.mesh.positions, v)));
    append(mesh.faceSizes, result.mesh.faceSizes);
    for (const c of result.mesh.corners) mesh.corners.push(base + c);
    for (const v of result.mesh.looseEdges ?? []) mesh.looseEdges!.push(base + v);
  }
  return { mesh, issues };
}
