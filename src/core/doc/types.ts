import type { Vec3 } from '../math/vec.ts';
import type { MeshData } from '../mesh/types.ts';

/** Keys this app does not know stay ordinary properties of these objects, so they survive editing and saving. */
export interface Material {
  id: string;
  name?: string;
  baseColor?: [number, number, number, number];
  metallic?: number;
  roughness?: number;
  emissive?: Vec3;
  alphaMode?: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff?: number;
  doubleSided?: boolean;
}

export interface DocMesh extends MeshData {
  id: string;
}

export interface Modifier {
  id: string;
  type: string;
  enabled: boolean;
  params: Record<string, unknown>;
}

export interface SceneObject {
  id: string;
  name?: string;
  /** An object earlier in the list. */
  parent?: string | null;
  mesh?: string | null;
  translate: Vec3;
  /** Degrees; X is applied first, then Y, then Z. */
  rotate: Vec3;
  scale: Vec3;
  visible?: boolean;
  materialSlots?: string[];
  modifiers?: Modifier[];
}

export type DisplayUnit = 'mm' | 'cm' | 'm' | 'in';

/** A valid version 1 document, exactly as the file holds it. Never changed in place. */
export interface MeshDocument {
  format: 'pocketmesh';
  version: 1;
  name?: string;
  displayUnit?: DisplayUnit;
  materials: Material[];
  meshes: DocMesh[];
  objects: SceneObject[];
  extras?: unknown;
}

export const UNITS: Record<DisplayUnit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 };
