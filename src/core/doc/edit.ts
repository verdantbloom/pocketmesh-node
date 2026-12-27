import { compose, IDENTITY, type Mat4, multiply } from '../math/mat4.ts';
import { cube } from '../mesh/primitives.ts';
import type { MeshData } from '../mesh/types.ts';
import type { DocMesh, MeshDocument, SceneObject } from './types.ts';

/** One cube of 2 m, like Blender's. */
export function newDocument(): MeshDocument {
  return {
    format: 'pocketmesh',
    version: 1,
    name: 'Untitled',
    displayUnit: 'm',
    materials: [],
    meshes: [{ id: 'mesh1', ...cube(1000) }],
    objects: [
      {
        id: 'object1',
        name: 'Cube',
        parent: null,
        mesh: 'mesh1',
        translate: [0, 0, 0],
        rotate: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        materialSlots: [],
        modifiers: [],
      },
    ],
    extras: {},
  };
}

export function findObject(doc: MeshDocument, id: string | undefined): SceneObject | undefined {
  return doc.objects.find((o) => o.id === id);
}

export function meshOf(doc: MeshDocument, object: SceneObject | undefined): DocMesh | undefined {
  return object?.mesh ? doc.meshes.find((m) => m.id === object.mesh) : undefined;
}

/** Replaces the known fields of a mesh. The id and every unknown key stay. */
export function withMesh(doc: MeshDocument, id: string, data: MeshData): MeshDocument {
  const {
    positions: _p,
    faceSizes: _s,
    corners: _c,
    faceMaterial: _m,
    faceSmooth: _f,
    looseEdges: _l,
    edgeAttrs: _e,
    cornerAttrs: _a,
    ...rest
  } = doc.meshes.find((m) => m.id === id) as DocMesh;
  return { ...doc, meshes: doc.meshes.map((m) => (m.id === id ? { ...rest, ...data } : m)) };
}

export function withObject(doc: MeshDocument, id: string, fields: Partial<SceneObject>): MeshDocument {
  return { ...doc, objects: doc.objects.map((o) => (o.id === id ? { ...o, ...fields } : o)) };
}

/** World matrix of every object. One pass is enough, because parents come first. */
export function worldMatrices(doc: MeshDocument): Map<string, Mat4> {
  const out = new Map<string, Mat4>();
  for (const o of doc.objects) {
    const parent = (o.parent && out.get(o.parent)) || IDENTITY;
    out.set(o.id, multiply(parent, compose(o.translate, o.rotate, o.scale)));
  }
  return out;
}
