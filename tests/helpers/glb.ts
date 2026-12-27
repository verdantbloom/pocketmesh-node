export interface Attributes {
  POSITION: number[];
  NORMAL: number[];
  TEXCOORD_0?: number[];
  COLOR_0?: number[];
  indices: number[];
}

/** Minimal GLB reader for checking the app's own writer. */
export function readGlb(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a GLB file.');
  const jsonLength = view.getUint32(12, true);
  // biome-ignore lint/suspicious/noExplicitAny: the shape is what the tests check
  const json: any = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)));
  const start = 28 + jsonLength;

  const read = (index: number): number[] => {
    const accessor = json.accessors[index];
    const { byteOffset } = json.bufferViews[accessor.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[accessor.type as 'SCALAR'];
    return Array.from({ length: accessor.count * size }, (_, i) => {
      const at = start + byteOffset;
      if (accessor.componentType === 5126) return view.getFloat32(at + 4 * i, true);
      if (accessor.componentType === 5123) return view.getUint16(at + 2 * i, true);
      return view.getUint32(at + 4 * i, true);
    });
  };
  const attributes = (mesh: number, primitive: number): Attributes => {
    const p = json.meshes[mesh].primitives[primitive];
    const entries = Object.entries(p.attributes).map(([name, i]) => [name, read(i as number)]);
    return { ...Object.fromEntries(entries), indices: read(p.indices) };
  };
  return { json, attributes };
}
