import type { Modifier } from '../doc/types.ts';
import type { Vec3 } from '../math/vec.ts';
import type { MeshData } from '../mesh/types.ts';
import { array } from './array.ts';
import { mirror } from './mirror.ts';
import { type Scheme, subdivide } from './subdivide.ts';
import { triangulateMesh } from './triangulate.ts';

/** Largest result a modifier may produce, counted in corners and vertices. Protects the page from hostile files. */
export const MAX_SIZE = 4_000_000;

export interface Evaluation {
  mesh: MeshData;
  /** One line for each enabled modifier that was skipped, with the reason. */
  issues: string[];
}

type Params = Record<string, unknown>;
type Step = (mesh: MeshData, params: Params) => MeshData;

class Skip extends Error {}

function need(ok: boolean, message: string): asserts ok {
  if (!ok) throw new Skip(message);
}

function checkSize(mesh: MeshData, factor: number): void {
  need(
    Math.max(mesh.corners.length, mesh.positions.length / 3) * factor <= MAX_SIZE,
    'the result would be too large',
  );
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const STEPS = new Map<string, Step>([
  [
    'mirror',
    (mesh, { axes, merge = false, mergeDistance }) => {
      need(
        Array.isArray(axes) && axes.length === 3 && axes.every((a) => typeof a === 'boolean'),
        '"axes" must be three true or false values',
      );
      need(typeof merge === 'boolean', '"merge" must be true or false');
      need(!merge || (isNumber(mergeDistance) && mergeDistance >= 0), '"mergeDistance" must be 0 or more');
      checkSize(mesh, 2 ** axes.filter(Boolean).length);
      return axes.reduce(
        (m: MeshData, on, axis) => (on ? mirror(m, axis, merge ? (mergeDistance as number) : undefined) : m),
        mesh,
      );
    },
  ],
  [
    'array',
    (mesh, { count, offset }) => {
      need(isNumber(count) && Number.isInteger(count) && count >= 1, '"count" must be a whole number from 1');
      need(
        Array.isArray(offset) && offset.length === 3 && offset.every(isNumber),
        '"offset" must be three numbers',
      );
      checkSize(mesh, count);
      return array(mesh, count, offset as Vec3);
    },
  ],
  ['triangulate', triangulateMesh],
  [
    'subdivide',
    (mesh, { levels, scheme }) => {
      need(
        isNumber(levels) && Number.isInteger(levels) && levels >= 0 && levels <= 6,
        '"levels" must be a whole number from 0 to 6',
      );
      need(scheme === 'catmull-clark' || scheme === 'simple', '"scheme" must be "catmull-clark" or "simple"');
      checkSize(mesh, 4 ** levels);
      let out = mesh;
      for (let i = 0; i < levels; i++) out = subdivide(out, scheme as Scheme);
      return out;
    },
  ],
]);

/** Applies the enabled modifiers in order. One that is unknown or cannot run is skipped and reported. */
export function evaluate(mesh: MeshData, modifiers: Modifier[]): Evaluation {
  const issues: string[] = [];
  let out = mesh;
  for (const m of modifiers) {
    if (!m.enabled) continue;
    const step = STEPS.get(m.type);
    if (!step) {
      issues.push(`Modifier "${m.id}" was skipped: this app does not know the type "${m.type}" yet.`);
      continue;
    }
    try {
      out = step(out, m.params);
    } catch (e) {
      if (!(e instanceof Skip)) throw e;
      issues.push(`Modifier "${m.id}" (${m.type}) was skipped: ${e.message}.`);
    }
  }
  return { mesh: out, issues };
}
