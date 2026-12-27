export interface EdgeAttrs {
  /** Vertex pairs, smaller index first. */
  edges: number[];
  crease?: number[];
  sharp?: number[];
  seam?: number[];
}

export interface CornerAttrs {
  /** Two per corner, origin bottom-left. */
  uv0?: number[];
  /** Four per corner. */
  color0?: number[];
}

/**
 * Polygon mesh as the file stores it (`PolyMesh` in the specification). Values are never changed in place:
 * every operation returns a new object, which is what makes undo and caching by reference work.
 */
export interface MeshData {
  positions: number[];
  faceSizes: number[];
  corners: number[];
  faceMaterial?: number[];
  faceSmooth?: number[];
  looseEdges?: number[];
  edgeAttrs?: EdgeAttrs;
  cornerAttrs?: CornerAttrs;
}

export const EDGE_CHANNELS = ['crease', 'sharp', 'seam'] as const;
/** Name and numbers per corner. */
export const CORNER_CHANNELS = [
  ['uv0', 2],
  ['color0', 4],
] as const;
