// biome-ignore-all lint/suspicious/noAssignInExpressions: each case is one short change to a document
import { expect, test } from 'vitest';
import { newDocument } from '../../src/core/doc/edit.ts';
import { evaluateScene } from '../../src/core/doc/evaluate.ts';
import { parseDocument, serialiseDocument } from '../../src/core/doc/parse.ts';
import { validateDocument } from '../../src/core/doc/validate.ts';
import { measure } from '../../src/core/mesh/measure.ts';
import { cube } from '../../src/core/mesh/primitives.ts';
import { decoratedCube, docWith } from '../helpers/doc.ts';

test('the default cube has the size the specification gives', () => {
  const m = measure(evaluateScene(newDocument()).mesh);
  expect([m.vertices, m.edges, m.faces, m.closed]).toEqual([8, 12, 6, true]);
  expect(m.vertices - m.edges + m.faces).toBe(2);
  expect(Math.abs(m.volume / 8e9 - 1)).toBeLessThan(1e-9);
  expect(Math.abs(m.area / 2.4e7 - 1)).toBeLessThan(1e-9);
  expect(m.bbox).toEqual([
    [-1000, -1000, -1000],
    [1000, 1000, 1000],
  ]);
});

test('save and load give the same document, unknown keys included', () => {
  const doc = {
    ...docWith(
      { ...decoratedCube(), future: [1, { a: null }] } as never,
      {
        modifiers: [
          { id: 'x', type: 'from-the-future', enabled: true, params: { deep: { er: [1] } }, note: 1 },
        ],
        extras: { mine: true },
      } as never,
    ),
    other: { keep: 'ü' },
    ...JSON.parse('{"__proto__": {"odd": 1}}'),
  };
  const text = serialiseDocument(doc);
  const loaded = parseDocument(text);
  expect(loaded).toEqual(doc);
  expect(serialiseDocument(loaded)).toBe(text);
});

test('a byte order mark is accepted', () => {
  expect(parseDocument(`\uFEFF${serialiseDocument(newDocument())}`)).toEqual(newDocument());
});

const bad = (change: (doc: ReturnType<typeof docWith>) => unknown): string[] => {
  const doc = structuredClone(docWith(cube(1)));
  return validateDocument(change(doc) ?? doc);
};
// biome-ignore lint/suspicious/noExplicitAny: these documents are wrong on purpose
type Loose = any;

test.each<[string, (doc: Loose) => unknown, RegExp]>([
  ['not an object', () => [], /must hold a JSON object/],
  ['format', (d) => void (d.format = 'pocketcad'), /"format" is "pocketcad"/],
  ['newer version', (d) => void (d.version = 2), /version 2, which is newer/],
  ['odd version', (d) => void (d.version = '1'), /Unsupported "version" "1"/],
  ['index', (d) => void (d.meshes[0].corners[3] = 8), /"corners" entry 3 is 8/],
  ['negative index', (d) => void (d.meshes[0].corners[3] = -1), /"corners" entry 3 is -1/],
  ['fraction', (d) => void (d.meshes[0].corners[3] = 1.5), /"corners" entry 3 is 1.5/],
  ['two corners', (d) => void (d.meshes[0].faceSizes[1] = 2), /face 1 has 2 corners/],
  ['repeated vertex', (d) => void (d.meshes[0].corners[1] = 0), /face 0 uses vertex 0 more than once/],
  ['corner total', (d) => void d.meshes[0].corners.pop(), /adds up to 24/],
  ['positions', (d) => void d.meshes[0].positions.push(1), /x, y, z for each vertex/],
  ['infinite', (d) => void (d.meshes[0].positions[4] = Infinity), /entry 4 must be a finite number/],
  ['text', (d) => void (d.meshes[0].positions[4] = '1'), /entry 4 must be a finite number, not "1"/],
  ['smooth length', (d) => void (d.meshes[0].faceSmooth = [1]), /"faceSmooth" has 1 numbers, but 6/],
  ['smooth value', (d) => void (d.meshes[0].faceSmooth = [0, 0, 2, 0, 0, 0]), /is 2, which is not 0 or 1/],
  ['loose pair', (d) => void (d.meshes[0].looseEdges = [0, 1, 2]), /must hold pairs/],
  ['loose loop', (d) => void (d.meshes[0].looseEdges = [1, 1]), /joins vertex 1 to itself/],
  ['edge values', (d) => void (d.meshes[0].edgeAttrs = { edges: [0, 1], crease: [] }), /"crease" has 0/],
  ['uv length', (d) => void (d.meshes[0].cornerAttrs = { uv0: [0, 0] }), /"uv0" has 2 numbers, but 48/],
  ['duplicate mesh', (d) => void d.meshes.push(d.meshes[0]), /Mesh "m1": this id is used more than once/],
  ['duplicate object', (d) => void d.objects.push(d.objects[0]), /Object "o1": this id is used/],
  ['missing mesh', (d) => void (d.objects[0].mesh = 'no'), /mesh "no" does not exist/],
  ['missing parent', (d) => void (d.objects[0].parent = 'no'), /parent "no" does not exist/],
  [
    'later parent',
    (d) => void ((d.objects[0].parent = 'o2') && d.objects.push({ ...d.objects[0], id: 'o2', parent: null })),
    /parent "o2" comes later/,
  ],
  ['zero scale', (d) => void (d.objects[0].scale = [1, 0, 1]), /"scale" must not contain 0/],
  ['short translate', (d) => void (d.objects[0].translate = [1, 0]), /"translate" has 2 numbers/],
  ['missing material', (d) => void (d.objects[0].materialSlots = ['red']), /material "red" does not exist/],
  [
    'boolean operand',
    (d) =>
      void (d.objects[0].modifiers = [
        { id: 'b', type: 'boolean', enabled: true, params: { operand: 'o1' } },
      ]),
    /operand "o1" is not an earlier object/,
  ],
])('refused: %s', (_, change, message) => {
  const problems = bad(change);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(message);
});

test('unfinished work is accepted: open, non-manifold, wrongly wound, bent, loose', () => {
  const doc = docWith({
    positions: [0, 0, 0, 1, 0, 0, 1, 1, 3, 0, 1, 0, 0, 0, 1, 9, 9, 9],
    faceSizes: [4, 3, 3],
    corners: [0, 1, 2, 3, 0, 1, 4, 1, 0, 5],
    looseEdges: [4, 5],
  });
  expect(validateDocument(doc)).toEqual([]);
  expect(measure(evaluateScene(doc).mesh).closed).toBe(false);
});
