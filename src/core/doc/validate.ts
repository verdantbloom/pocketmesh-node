import { CORNER_CHANNELS, EDGE_CHANNELS } from '../mesh/types.ts';
import { UNITS } from './types.ts';

type Obj = Record<string, unknown>;
type Report = (message: string) => void;

/** Reading stops after this many problems; more would not help anyone. */
const MAX_PROBLEMS = 50;

function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Short text for a bad value, safe to put in a message. */
function show(v: unknown): string {
  if (v === undefined) return 'missing';
  if (typeof v === 'number') return String(v);
  const text = JSON.stringify(v);
  return text.length > 40 ? `${text.slice(0, 37)}...` : text;
}

/** Checks a list of numbers. Returns it when it is good. */
function numbers(o: Obj, key: string, report: Report, length?: number, why = ''): number[] | undefined {
  const v = o[key];
  if (!Array.isArray(v)) {
    report(`"${key}" must be a list of numbers, not ${show(v)}`);
    return undefined;
  }
  if (length !== undefined && v.length !== length) {
    report(`"${key}" has ${v.length} numbers, but ${length} are needed${why}`);
    return undefined;
  }
  const bad = v.findIndex((n) => typeof n !== 'number' || !Number.isFinite(n));
  if (bad >= 0) {
    report(`"${key}" entry ${bad} must be a finite number, not ${show(v[bad])}`);
    return undefined;
  }
  return v;
}

function wholeBelow(values: number[] | undefined, key: string, limit: number, report: Report): boolean {
  const bad = values?.findIndex((n) => !Number.isInteger(n) || n < 0 || n >= limit) ?? -1;
  if (values && bad >= 0) {
    const range =
      limit === Infinity ? 'a whole number from 0' : limit === 2 ? '0 or 1' : `a vertex index below ${limit}`;
    report(`"${key}" entry ${bad} is ${values[bad]}, which is not ${range}`);
  }
  return !!values && bad < 0;
}

function pairs(o: Obj, key: string, vertices: number, report: Report): number | undefined {
  const v = numbers(o, key, report);
  if (!v || !wholeBelow(v, key, vertices, report)) return undefined;
  if (v.length % 2 !== 0) {
    report(`"${key}" must hold pairs, but has ${v.length} numbers`);
    return undefined;
  }
  for (let i = 0; i < v.length; i += 2)
    if (v[i] === v[i + 1]) {
      report(`"${key}" pair ${i / 2} joins vertex ${v[i]} to itself`);
      return undefined;
    }
  return v.length / 2;
}

function checkMesh(m: Obj, report: Report): void {
  const positions = numbers(m, 'positions', report);
  if (positions && positions.length % 3 !== 0)
    report(`"positions" must hold x, y, z for each vertex, but has ${positions.length} numbers`);
  const vertices = Math.floor((positions?.length ?? 0) / 3);
  const sizes = numbers(m, 'faceSizes', report);
  const corners = numbers(m, 'corners', report);
  if (!positions || !sizes || !corners) return;

  const small = sizes.findIndex((n) => !Number.isInteger(n) || n < 3);
  if (small >= 0) {
    report(`face ${small} has ${sizes[small]} corners; a face needs at least 3`);
    return;
  }
  const total = sizes.reduce((a, b) => a + b, 0);
  if (total !== corners.length)
    report(`"corners" has ${corners.length} entries, but "faceSizes" adds up to ${total}`);
  else if (wholeBelow(corners, 'corners', vertices, report)) {
    const seen = new Int32Array(vertices).fill(-1);
    let c = 0;
    for (let f = 0; f < sizes.length; f++)
      for (const end = c + sizes[f]; c < end; c++) {
        if (seen[corners[c]] === f) {
          report(`face ${f} uses vertex ${corners[c]} more than once`);
          return;
        }
        seen[corners[c]] = f;
      }
  }

  const faces = `, one for each of the ${sizes.length} faces`;
  if (m.faceMaterial !== undefined)
    wholeBelow(numbers(m, 'faceMaterial', report, sizes.length, faces), 'faceMaterial', Infinity, report);
  if (m.faceSmooth !== undefined)
    wholeBelow(numbers(m, 'faceSmooth', report, sizes.length, faces), 'faceSmooth', 2, report);
  if (m.looseEdges !== undefined) pairs(m, 'looseEdges', vertices, report);
  if (m.edgeAttrs !== undefined) {
    if (!isObject(m.edgeAttrs)) report('"edgeAttrs" must be an object');
    else {
      const count = pairs(m.edgeAttrs, 'edges', vertices, report);
      for (const channel of EDGE_CHANNELS) {
        if (count === undefined || m.edgeAttrs[channel] === undefined) continue;
        const v = numbers(m.edgeAttrs, channel, report, count, `, one for each of the ${count} edges listed`);
        if (channel !== 'crease') wholeBelow(v, channel, 2, report);
      }
    }
  }
  if (m.cornerAttrs !== undefined) {
    if (!isObject(m.cornerAttrs)) report('"cornerAttrs" must be an object');
    else
      for (const [name, size] of CORNER_CHANNELS)
        if (m.cornerAttrs[name] !== undefined)
          numbers(m.cornerAttrs, name, report, size * corners.length, `, ${size} for each corner`);
  }
}

function checkMaterial(m: Obj, report: Report): void {
  if (m.baseColor !== undefined) numbers(m, 'baseColor', report, 4);
  if (m.emissive !== undefined) numbers(m, 'emissive', report, 3);
  for (const key of ['metallic', 'roughness', 'alphaCutoff'])
    if (m[key] !== undefined && !Number.isFinite(m[key]))
      report(`"${key}" must be a number, not ${show(m[key])}`);
  if (m.alphaMode !== undefined && !['OPAQUE', 'MASK', 'BLEND'].includes(m.alphaMode as string))
    report(`"alphaMode" must be OPAQUE, MASK or BLEND, not ${show(m.alphaMode)}`);
}

/** Checks a parsed JSON value against the version 1 rules. Returns every problem found; empty means valid. */
export function validateDocument(value: unknown): string[] {
  if (!isObject(value)) return ['This is not a pocketmesh document: the file must hold a JSON object.'];
  if (value.format !== 'pocketmesh')
    return [`This is not a pocketmesh document: "format" is ${show(value.format)}, expected "pocketmesh".`];
  if (value.version !== 1) {
    const newer = typeof value.version === 'number' && value.version > 1;
    return [
      newer
        ? `This document has version ${value.version}, which is newer than this app: it reads version 1.`
        : `Unsupported "version" ${show(value.version)}: this app reads version 1.`,
    ];
  }
  const out: string[] = [];
  if (value.name !== undefined && typeof value.name !== 'string') out.push('"name" must be text.');
  if (value.displayUnit !== undefined && !Object.hasOwn(UNITS, String(value.displayUnit)))
    out.push(`"displayUnit" must be mm, cm, m or in, not ${show(value.displayUnit)}.`);

  /** Visits a list of things with unique ids. `earlier` holds the ids before the current one. */
  const each = (
    owner: Obj,
    key: string,
    kind: string,
    within: string,
    visit: (item: Obj, report: Report, earlier: Set<unknown>) => void,
  ): Set<unknown> => {
    const ids = new Set<unknown>();
    const list = owner[key];
    if (!Array.isArray(list)) {
      out.push(`${within}"${key}" must be a list, not ${show(list)}.`);
      return ids;
    }
    list.forEach((item: unknown, i) => {
      if (out.length >= MAX_PROBLEMS) return;
      if (!isObject(item)) {
        out.push(`${within}${kind} number ${i + 1} must be an object.`);
        return;
      }
      const label = typeof item.id === 'string' ? `${kind} "${item.id}"` : `${kind} number ${i + 1}`;
      const report: Report = (message) => void out.push(`${within}${label}: ${message}.`);
      if (typeof item.id !== 'string' || item.id === '') report(`"id" must be text, not ${show(item.id)}`);
      else if (ids.has(item.id)) report('this id is used more than once');
      if (item.name !== undefined && typeof item.name !== 'string') report('"name" must be text');
      visit(item, report, ids);
      ids.add(item.id);
    });
    return ids;
  };

  const materials = each(value, 'materials', 'Material', '', checkMaterial);
  const meshes = each(value, 'meshes', 'Mesh', '', checkMesh);
  const allObjects = new Set(
    Array.isArray(value.objects) ? value.objects.map((o) => (isObject(o) ? o.id : undefined)) : [],
  );
  each(value, 'objects', 'Object', '', (o, report, earlier) => {
    const refersToEarlier = (id: unknown, what: string) => {
      if (earlier.has(id)) return;
      if (id === o.id) report(`${what} ${show(id)} is the object itself`);
      else if (allObjects.has(id))
        report(`${what} ${show(id)} comes later in the list; it must come earlier`);
      else report(`${what} ${show(id)} does not exist`);
    };
    if (o.parent !== undefined && o.parent !== null) refersToEarlier(o.parent, 'parent');
    if (o.mesh !== undefined && o.mesh !== null && !meshes.has(o.mesh))
      report(`mesh ${show(o.mesh)} does not exist`);
    numbers(o, 'translate', report, 3);
    numbers(o, 'rotate', report, 3);
    if (numbers(o, 'scale', report, 3)?.includes(0)) report('"scale" must not contain 0');
    if (o.visible !== undefined && typeof o.visible !== 'boolean') report('"visible" must be true or false');
    if (o.materialSlots !== undefined) {
      if (!Array.isArray(o.materialSlots)) report('"materialSlots" must be a list of material ids');
      else
        for (const id of o.materialSlots)
          if (!materials.has(id)) report(`material ${show(id)} does not exist`);
    }
    if (o.modifiers === undefined) return;
    each(o, 'modifiers', 'modifier', `Object ${show(o.id)}: `, (m, reportModifier) => {
      if (typeof m.type !== 'string') reportModifier(`"type" must be text, not ${show(m.type)}`);
      if (typeof m.enabled !== 'boolean')
        reportModifier(`"enabled" must be true or false, not ${show(m.enabled)}`);
      if (!isObject(m.params)) reportModifier(`"params" must be an object, not ${show(m.params)}`);
      else if (m.type === 'boolean' && !earlier.has(m.params.operand))
        reportModifier(`operand ${show(m.params.operand)} is not an earlier object`);
    });
  });
  return out;
}
