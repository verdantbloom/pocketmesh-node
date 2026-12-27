/**
 * Runs every shared mesh fixture and prints one line each. Exits 1 when any fails or none are found.
 * Usage: node cli/conformance.ts [folder]   (default: $POCKETCAD_MESH_FIXTURES, then ../fixtures/mesh)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { evaluateScene } from '../src/core/doc/evaluate.ts';
import { parseDocument, serialiseDocument } from '../src/core/doc/parse.ts';
import { MeshError } from '../src/core/errors.ts';
import type { Box3 } from '../src/core/math/vec.ts';
import { measure } from '../src/core/mesh/measure.ts';

interface Expected {
  level: number;
  vertices?: number;
  edges?: number;
  faces?: number;
  closed?: boolean;
  volume?: number;
  area?: number;
  bbox?: Box3;
  error?: string;
}
const KNOWN = ['level', 'vertices', 'edges', 'faces', 'closed', 'volume', 'area', 'bbox', 'error'];

export function fixturesFolder(): string {
  const fromEnv = process.env.POCKETCAD_MESH_FIXTURES;
  return fromEnv ? resolve(fromEnv) : fileURLToPath(new URL('../../fixtures/mesh', import.meta.url));
}

/** Names relative to the folder, without extension. Throws when there is nothing to run. */
export function listFixtures(folder: string): string[] {
  if (!existsSync(folder))
    throw new Error(
      `Fixtures folder not found: ${folder}. Set POCKETCAD_MESH_FIXTURES to the shared fixtures/mesh.`,
    );
  const files = readdirSync(folder, { recursive: true, encoding: 'utf8' }).map((f) =>
    f.replaceAll('\\', '/'),
  );
  const names = files.filter((f) => f.endsWith('.pmesh')).map((f) => f.slice(0, -'.pmesh'.length));
  if (names.length === 0) throw new Error(`No fixtures in ${folder}.`);
  const expected = files.filter((f) => f.endsWith('.expected.json'));
  if (expected.length !== names.length || !names.every((n) => expected.includes(`${n}.expected.json`)))
    throw new Error(`Documents and expected results do not pair up in ${folder}.`);
  return names.sort();
}

export interface Outcome {
  /** Undefined when the fixture passed. */
  problem?: string;
  detail: string;
}

export function runFixture(folder: string, name: string): Outcome {
  const expected: Expected = JSON.parse(readFileSync(join(folder, `${name}.expected.json`), 'utf8'));
  const text = readFileSync(join(folder, `${name}.pmesh`), 'utf8');
  const unknown = Object.keys(expected).filter((k) => !KNOWN.includes(k));
  if (unknown.length > 0) return { problem: `cannot check ${unknown.join(', ')}`, detail: '' };

  let doc: ReturnType<typeof parseDocument>;
  try {
    doc = parseDocument(text);
  } catch (e) {
    if (!(e instanceof MeshError)) throw e;
    return {
      problem: e.code === expected.error ? undefined : 'was refused',
      detail: `${e.code}: ${e.message}`,
    };
  }
  if (expected.error) return { problem: `expected ${expected.error}`, detail: 'was accepted' };
  if (!isDeepStrictEqual(JSON.parse(serialiseDocument(doc)), JSON.parse(text)))
    return { problem: 'load and save changed the document', detail: '' };

  const { mesh, issues } = evaluateScene(doc);
  const got = measure(mesh);
  const problems: string[] = [];
  for (const key of ['vertices', 'edges', 'faces', 'closed'] as const)
    if (expected[key] !== undefined && got[key] !== expected[key])
      problems.push(`${key} ${got[key]}, expected ${expected[key]}`);
  for (const key of ['volume', 'area'] as const) {
    const want = expected[key];
    if (want !== undefined && !(Math.abs(got[key] - want) <= 1e-3 * Math.abs(want)))
      problems.push(`${key} ${got[key]}, expected ${want}`);
  }
  if (expected.bbox) {
    const [min, max] = expected.bbox;
    const tolerance = 1e-3 * Math.hypot(...max.map((c, k) => c - min[k]));
    const near = expected.bbox.every((corner, s) =>
      corner.every((c, k) => Math.abs((got.bbox?.[s][k] ?? Number.NaN) - c) <= tolerance),
    );
    if (!near) problems.push(`bounding box ${JSON.stringify(got.bbox)}`);
  }
  const detail = [
    `${got.vertices} vertices, ${got.edges} edges, ${got.faces} faces`,
    got.closed ? `closed, volume ${got.volume.toPrecision(6)}` : 'open',
    `area ${got.area.toPrecision(6)}`,
    ...issues,
  ].join(', ');
  return { problem: problems.length > 0 ? problems.join('; ') : undefined, detail };
}

function main(): number {
  const folder = process.argv[2] ? resolve(process.argv[2]) : fixturesFolder();
  const names = listFixtures(folder);
  let failed = 0;
  for (const name of names) {
    const { problem, detail } = runFixture(folder, name);
    if (problem) failed++;
    console.log(`${problem ? 'FAIL' : 'pass'}  ${name}: ${problem ? `${problem}; ` : ''}${detail}`);
  }
  console.log(`${names.length - failed} of ${names.length} fixtures passed`);
  return failed === 0 ? 0 : 1;
}

if (import.meta.main) {
  try {
    process.exitCode = main();
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
