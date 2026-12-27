import { evaluateObject } from '../doc/evaluate.ts';
import type { Material, MeshDocument, SceneObject } from '../doc/types.ts';
import { cosSin } from '../math/mat4.ts';
import type { Vec3 } from '../math/vec.ts';
import { cornerNormals, normalGroups } from '../mesh/normals.ts';
import { buildTopology } from '../mesh/topology.ts';
import type { MeshData } from '../mesh/types.ts';
import { triangulate } from '../tri/triangulate.ts';

/** In every JavaScript runtime, but not in TypeScript's language library, which is all that core compiles with. */
declare const TextEncoder: new () => { encode(text: string): Uint8Array };

const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;
const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;

type Json = Record<string, unknown>;

/** Millimetres with Z up to metres with Y up. */
const toMetres = ([x, y, z]: Vec3): Vec3 => [x * 0.001, z * 0.001, 0 - y * 0.001];
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Used for faces whose slot is empty. glTF's own default is fully metallic, which looks black in many viewers. */
const PLAIN: Json = {
  name: 'Default',
  pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0, roughnessFactor: 0.5 },
};

/**
 * Writes the scene as binary glTF 2.0: modifiers applied, triangulated, one node per object, one primitive per
 * material slot in use. The same document always gives the same bytes.
 */
export function writeGlb(doc: MeshDocument): { bytes: Uint8Array<ArrayBuffer>; issues: string[] } {
  const chunks: Uint8Array[] = [];
  let length = 0;
  const bufferViews: Json[] = [];
  const accessors: Json[] = [];
  const meshes: Json[] = [];
  const materials: Json[] = [];
  const issues: string[] = [];

  const accessor = (
    data: Float32Array | Uint16Array | Uint32Array,
    type: string,
    extra: Json = {},
  ): number => {
    const isIndex = !(data instanceof Float32Array);
    bufferViews.push({
      buffer: 0,
      byteOffset: length,
      byteLength: data.byteLength,
      target: isIndex ? ELEMENT_ARRAY_BUFFER : ARRAY_BUFFER,
    });
    chunks.push(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    const padding = (4 - (data.byteLength % 4)) % 4;
    chunks.push(new Uint8Array(padding));
    length += data.byteLength + padding;
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type] as number;
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: isIndex ? (data instanceof Uint16Array ? UNSIGNED_SHORT : UNSIGNED_INT) : FLOAT,
      count: data.length / size,
      type,
      ...extra,
    });
    return accessors.length - 1;
  };

  const materialIndex = new Map<string | undefined, number>();
  const materialFor = (object: SceneObject, slot: number): number => {
    const id = object.materialSlots?.[slot];
    let index = materialIndex.get(id);
    if (index === undefined) {
      const material = doc.materials.find((m) => m.id === id);
      index = materials.push(material ? toGltfMaterial(material) : PLAIN) - 1;
      materialIndex.set(id, index);
    }
    return index;
  };

  const nodes: Json[] = doc.objects.map((object) => {
    const node: Json = { ...(object.name ? { name: object.name } : {}), ...toGltfTransform(object) };
    const children = doc.objects.flatMap((o, i) => (o.parent === object.id ? [i] : []));
    if (children.length > 0) node.children = children;
    if (object.visible === false) return node;
    const result = evaluateObject(doc, object);
    if (!result) return node;
    issues.push(...result.issues);
    const primitives = [...primitivesOf(result.mesh)].map(([slot, p]) => ({
      attributes: {
        POSITION: accessor(p.positions, 'VEC3', extent(p.positions, object)),
        NORMAL: accessor(p.normals, 'VEC3'),
        ...(p.uv && { TEXCOORD_0: accessor(p.uv, 'VEC2') }),
        ...(p.color && { COLOR_0: accessor(p.color, 'VEC4') }),
      },
      indices: accessor(p.indices, 'SCALAR'),
      material: materialFor(object, slot),
    }));
    if (primitives.length > 0)
      node.mesh = meshes.push({ ...(object.name ? { name: object.name } : {}), primitives }) - 1;
    return node;
  });

  const roots = doc.objects.flatMap((o, i) => (o.parent ? [] : [i]));
  const gltf: Json = {
    asset: { version: '2.0', generator: 'pocketmesh-node' },
    scene: 0,
    scenes: [{ ...(doc.name ? { name: doc.name } : {}), ...(roots.length > 0 ? { nodes: roots } : {}) }],
  };
  // glTF does not allow empty lists.
  for (const [key, list] of Object.entries({ nodes, meshes, materials, accessors, bufferViews }))
    if (list.length > 0) gltf[key] = list;
  if (length > 0) gltf.buffers = [{ byteLength: length }];
  return { bytes: pack(gltf, chunks, length), issues };
}

function pack(gltf: Json, chunks: Uint8Array[], length: number): Uint8Array<ArrayBuffer> {
  const json = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const total = 12 + 8 + jsonLength + (length > 0 ? 8 + length : 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  [0x46546c67, 2, total, jsonLength, 0x4e4f534a].forEach((v, i) => {
    view.setUint32(4 * i, v, true);
  });
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(json, 20);
  if (length === 0) return out;
  let at = 20 + jsonLength;
  view.setUint32(at, length, true);
  view.setUint32(at + 4, 0x004e4942, true);
  at += 8;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

interface Primitive {
  positions: Float32Array;
  normals: Float32Array;
  uv?: Float32Array;
  color?: Float32Array;
  indices: Uint16Array | Uint32Array;
}

/** Vertex data by material slot. Corners share a glTF vertex when position and normal agree and nothing else differs. */
function primitivesOf(mesh: MeshData): Map<number, Primitive> {
  const t = buildTopology(mesh);
  const groups = normalGroups(mesh, t);
  const normals = cornerNormals(mesh, t, groups);
  const { corners, face } = triangulate(mesh);
  const { uv0, color0 } = mesh.cornerAttrs ?? {};
  const bySlot = new Map<number, { used: number[]; index: Map<number, number>; indices: number[] }>();
  corners.forEach((c, i) => {
    const slot = mesh.faceMaterial?.[face[Math.floor(i / 3)]] ?? 0;
    let part = bySlot.get(slot);
    if (!part) {
      part = { used: [], index: new Map(), indices: [] };
      bySlot.set(slot, part);
    }
    const key = uv0 || color0 ? c : groups[c];
    let index = part.index.get(key);
    if (index === undefined) {
      index = part.used.push(c) - 1;
      part.index.set(key, index);
    }
    part.indices.push(index);
  });
  const out = new Map<number, Primitive>();
  for (const [slot, { used, indices }] of [...bySlot].sort(([a], [b]) => a - b)) {
    const primitive: Primitive = {
      positions: new Float32Array(3 * used.length),
      normals: new Float32Array(3 * used.length),
      // 65535 itself is reserved.
      indices: used.length <= 65535 ? Uint16Array.from(indices) : Uint32Array.from(indices),
    };
    used.forEach((c, i) => {
      const v = mesh.corners[c];
      const p = mesh.positions;
      primitive.positions.set(toMetres([p[3 * v], p[3 * v + 1], p[3 * v + 2]]), 3 * i);
      primitive.normals.set([normals[3 * c], normals[3 * c + 2], 0 - normals[3 * c + 1]], 3 * i);
    });
    if (uv0) primitive.uv = Float32Array.from(used.flatMap((c) => [uv0[2 * c], 1 - uv0[2 * c + 1]]));
    if (color0)
      primitive.color = Float32Array.from(used.flatMap((c) => color0.slice(4 * c, 4 * c + 4).map(clamp)));
    out.set(slot, primitive);
  }
  return out;
}

function extent(positions: Float32Array, object: SceneObject): Json {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  positions.forEach((p, i) => {
    if (!Number.isFinite(p))
      throw new Error(
        `"${object.name || object.id}" is too large for a GLB file, which stores 32-bit numbers.`,
      );
    min[i % 3] = Math.min(min[i % 3], p);
    max[i % 3] = Math.max(max[i % 3], p);
  });
  return { min, max };
}

/** The object transform in glTF's axes. Defaults are left out. */
function toGltfTransform({ translate, rotate, scale }: SceneObject): Json {
  const out: Json = {};
  if (translate.some((v) => v !== 0)) out.translation = toMetres(translate);
  if (rotate.some((v) => v !== 0)) {
    const [[cx, sx], [cy, sy], [cz, sz]] = rotate.map((a) => cosSin(a / 2));
    const x = sx * cy * cz - cx * sy * sz;
    const y = cx * sy * cz + sx * cy * sz;
    const z = cx * cy * sz - sx * sy * cz;
    const w = cx * cy * cz + sx * sy * sz;
    out.rotation = [x, z, 0 - y, w];
  }
  if (scale.some((v) => v !== 1)) out.scale = [scale[0], scale[2], scale[1]];
  return out;
}

function toGltfMaterial(m: Material): Json {
  const out: Json = {
    ...(m.name ? { name: m.name } : {}),
    pbrMetallicRoughness: {
      baseColorFactor: (m.baseColor ?? [1, 1, 1, 1]).map(clamp),
      metallicFactor: clamp(m.metallic ?? 1),
      roughnessFactor: clamp(m.roughness ?? 1),
    },
  };
  if (m.emissive?.some((v) => v > 0)) out.emissiveFactor = m.emissive.map(clamp);
  if (m.alphaMode && m.alphaMode !== 'OPAQUE') out.alphaMode = m.alphaMode;
  // glTF allows the cutoff only together with MASK.
  if (m.alphaMode === 'MASK') out.alphaCutoff = Math.max(0, m.alphaCutoff ?? 0.5);
  if (m.doubleSided) out.doubleSided = true;
  return out;
}
