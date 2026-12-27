import type { MeshData } from './types.ts';

/** Cube of six quads around the origin. */
export function cube(half: number): MeshData {
  const h = half;
  return {
    positions: [...[-h, -h, -h, h, -h, -h, h, h, -h, -h, h, -h], ...[-h, -h, h, h, -h, h, h, h, h, -h, h, h]],
    faceSizes: [4, 4, 4, 4, 4, 4],
    corners: [0, 3, 2, 1, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7],
  };
}
