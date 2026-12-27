import type { Vec3 } from '../math/vec.ts';
import { append } from './topology.ts';
import type { MeshData } from './types.ts';

const NONE = -1;

export const SELECT = 1;
export const SMOOTH = 2;
export const SHARP = 4;
export const SEAM = 8;
/** The edge has an entry in the file's `edgeAttrs`. */
const LISTED = 16;
const DEAD = 128;

/** Returns the array itself, or a larger copy when `needed` entries do not fit. */
function grown<T extends Float64Array | Int32Array | Uint8Array>(a: T, needed: number): T {
  if (needed <= a.length) return a;
  const bigger = new (a.constructor as new (n: number) => T)(Math.max(needed, 2 * a.length, 64));
  bigger.set(a);
  return bigger;
}

/**
 * The structure Edit Mode works on: vertices, edges, loops (a face corner each) and faces in typed arrays, tied
 * together by three kinds of cycle. "Disk" is the edges around a vertex, "loop" the corners around a face,
 * "radial" the loops around an edge. It holds n-gons, wire edges and edges with any number of faces.
 *
 * All tools go through the make and kill methods, so the cycles are maintained in this file only. A killed
 * element leaves a dead slot; `compact` returns a copy without them.
 */
export class EditMesh {
  vertCount = 0;
  edgeCount = 0;
  loopCount = 0;
  faceCount = 0;

  co = new Float64Array(0);
  vEdge = new Int32Array(0);
  vFlags = new Uint8Array(0);

  /** Two vertices per edge. */
  eV = new Int32Array(0);
  /** Next and previous edge around each end: entry 2 * e + side. */
  eDiskNext = new Int32Array(0);
  eDiskPrev = new Int32Array(0);
  eLoop = new Int32Array(0);
  eFlags = new Uint8Array(0);
  eCrease = new Float64Array(0);

  lV = new Int32Array(0);
  lE = new Int32Array(0);
  lF = new Int32Array(0);
  lNext = new Int32Array(0);
  lPrev = new Int32Array(0);
  lRadialNext = new Int32Array(0);
  lRadialPrev = new Int32Array(0);
  /** Two per loop, only when the mesh has them. */
  lUV?: Float64Array;
  /** Four per loop, only when the mesh has them. */
  lColor?: Float64Array;

  fLoop = new Int32Array(0);
  fLen = new Int32Array(0);
  fMat = new Int32Array(0);
  fFlags = new Uint8Array(0);

  hasVert(v: number): boolean {
    return v >= 0 && v < this.vertCount && !(this.vFlags[v] & DEAD);
  }

  hasEdge(e: number): boolean {
    return e >= 0 && e < this.edgeCount && !(this.eFlags[e] & DEAD);
  }

  hasFace(f: number): boolean {
    return f >= 0 && f < this.faceCount && !(this.fFlags[f] & DEAD);
  }

  verts(): number[] {
    return range(this.vertCount).filter((v) => this.hasVert(v));
  }

  edges(): number[] {
    return range(this.edgeCount).filter((e) => this.hasEdge(e));
  }

  faces(): number[] {
    return range(this.faceCount).filter((f) => this.hasFace(f));
  }

  position(v: number): Vec3 {
    return [this.co[3 * v], this.co[3 * v + 1], this.co[3 * v + 2]];
  }

  /** Loops of a face, in order. */
  loopsOf(f: number): number[] {
    const out: number[] = [];
    let l = this.fLoop[f];
    do {
      out.push(l);
      l = this.lNext[l];
    } while (l !== this.fLoop[f]);
    return out;
  }

  vertsOf(f: number): number[] {
    return this.loopsOf(f).map((l) => this.lV[l]);
  }

  /** Loops that run along an edge, one for each of its faces. */
  loopsAround(e: number): number[] {
    const out: number[] = [];
    const first = this.eLoop[e];
    if (first === NONE) return out;
    let l = first;
    do {
      out.push(l);
      l = this.lRadialNext[l];
    } while (l !== first);
    return out;
  }

  edgesAt(v: number): number[] {
    const out: number[] = [];
    const first = this.vEdge[v];
    if (first === NONE) return out;
    let e = first;
    do {
      out.push(e);
      e = this.eDiskNext[this.end(e, v)];
    } while (e !== first);
    return out;
  }

  findEdge(a: number, b: number): number {
    return this.edgesAt(a).find((e) => this.eV[2 * e] === b || this.eV[2 * e + 1] === b) ?? NONE;
  }

  makeVert(x: number, y: number, z: number): number {
    const v = this.vertCount++;
    this.co = grown(this.co, 3 * v + 3);
    this.vEdge = grown(this.vEdge, v + 1);
    this.vFlags = grown(this.vFlags, v + 1);
    this.co.set([x, y, z], 3 * v);
    this.vEdge[v] = NONE;
    return v;
  }

  /** Returns the edge between two vertices, making it when there is none: two edges never share a pair. */
  makeEdge(a: number, b: number): number {
    if (a === b || !this.hasVert(a) || !this.hasVert(b)) throw new Error(`No edge can join ${a} and ${b}.`);
    const existing = this.findEdge(a, b);
    if (existing !== NONE) return existing;
    const e = this.edgeCount++;
    this.eV = grown(this.eV, 2 * e + 2);
    this.eDiskNext = grown(this.eDiskNext, 2 * e + 2);
    this.eDiskPrev = grown(this.eDiskPrev, 2 * e + 2);
    this.eLoop = grown(this.eLoop, e + 1);
    this.eFlags = grown(this.eFlags, e + 1);
    this.eCrease = grown(this.eCrease, e + 1);
    this.eV[2 * e] = a;
    this.eV[2 * e + 1] = b;
    this.eLoop[e] = NONE;
    for (const v of [a, b]) {
      const at = this.end(e, v);
      const first = this.vEdge[v];
      if (first === NONE) {
        this.vEdge[v] = e;
        this.eDiskNext[at] = e;
        this.eDiskPrev[at] = e;
      } else {
        const last = this.eDiskPrev[this.end(first, v)];
        this.eDiskNext[this.end(last, v)] = e;
        this.eDiskPrev[at] = last;
        this.eDiskNext[at] = first;
        this.eDiskPrev[this.end(first, v)] = e;
      }
    }
    return e;
  }

  /** Makes a face, and the edges it still needs. */
  makeFace(verts: number[]): number {
    if (verts.length < 3) throw new Error('A face needs at least 3 corners.');
    if (new Set(verts).size !== verts.length) throw new Error('A face may use each vertex only once.');
    const n = verts.length;
    const edges = verts.map((v, i) => this.makeEdge(v, verts[(i + 1) % n]));
    const f = this.faceCount++;
    this.fLoop = grown(this.fLoop, f + 1);
    this.fLen = grown(this.fLen, f + 1);
    this.fMat = grown(this.fMat, f + 1);
    this.fFlags = grown(this.fFlags, f + 1);
    const start = this.loopCount;
    this.loopCount += n;
    for (const key of ['lV', 'lE', 'lF', 'lNext', 'lPrev', 'lRadialNext', 'lRadialPrev'] as const)
      this[key] = grown(this[key], this.loopCount);
    if (this.lUV) this.lUV = grown(this.lUV, 2 * this.loopCount);
    if (this.lColor) this.lColor = grown(this.lColor, 4 * this.loopCount);
    this.fLoop[f] = start;
    this.fLen[f] = n;
    verts.forEach((v, i) => {
      const l = start + i;
      const e = edges[i];
      this.lV[l] = v;
      this.lE[l] = e;
      this.lF[l] = f;
      this.lNext[l] = start + ((i + 1) % n);
      this.lPrev[l] = start + ((i + n - 1) % n);
      const first = this.eLoop[e];
      if (first === NONE) {
        this.eLoop[e] = l;
        this.lRadialNext[l] = l;
        this.lRadialPrev[l] = l;
      } else {
        const last = this.lRadialPrev[first];
        this.lRadialNext[last] = l;
        this.lRadialPrev[l] = last;
        this.lRadialNext[l] = first;
        this.lRadialPrev[first] = l;
      }
    });
    return f;
  }

  /** Removes a face. Its edges and vertices stay. */
  killFace(f: number): void {
    if (!this.hasFace(f)) throw new Error(`There is no face ${f}.`);
    for (const l of this.loopsOf(f)) {
      const e = this.lE[l];
      const [next, previous] = [this.lRadialNext[l], this.lRadialPrev[l]];
      this.lRadialNext[previous] = next;
      this.lRadialPrev[next] = previous;
      if (this.eLoop[e] === l) this.eLoop[e] = next === l ? NONE : next;
      this.lF[l] = NONE;
    }
    this.fFlags[f] = DEAD;
  }

  /** Removes an edge that no face uses. */
  killEdge(e: number): void {
    if (!this.hasEdge(e) || this.eLoop[e] !== NONE) throw new Error(`Edge ${e} is missing or in use.`);
    for (const v of [this.eV[2 * e], this.eV[2 * e + 1]]) {
      const at = this.end(e, v);
      const [next, previous] = [this.eDiskNext[at], this.eDiskPrev[at]];
      this.eDiskNext[this.end(previous, v)] = next;
      this.eDiskPrev[this.end(next, v)] = previous;
      if (this.vEdge[v] === e) this.vEdge[v] = next === e ? NONE : next;
    }
    this.eFlags[e] = DEAD;
  }

  /** Removes a vertex that no edge uses. */
  killVert(v: number): void {
    if (!this.hasVert(v) || this.vEdge[v] !== NONE) throw new Error(`Vertex ${v} is missing or in use.`);
    this.vFlags[v] = DEAD;
  }

  /** Copies material, smoothing and corner values to a face. `loops` names the source of each corner. */
  copyFaceAttributes(from: number, to: number, loops: number[]): void {
    this.fMat[to] = this.fMat[from];
    this.fFlags[to] = this.fFlags[from];
    this.loopsOf(to).forEach((l, i) => {
      this.lUV?.copyWithin(2 * l, 2 * loops[i], 2 * loops[i] + 2);
      this.lColor?.copyWithin(4 * l, 4 * loops[i], 4 * loops[i] + 4);
    });
  }

  copyEdgeAttributes(from: number, to: number): void {
    this.eFlags[to] = this.eFlags[from];
    this.eCrease[to] = this.eCrease[from];
  }

  static fromMesh(mesh: MeshData): EditMesh {
    const out = new EditMesh();
    const { positions, corners } = mesh;
    for (let i = 0; i < positions.length; i += 3)
      out.makeVert(positions[i], positions[i + 1], positions[i + 2]);
    if (mesh.cornerAttrs?.uv0) out.lUV = new Float64Array(0);
    if (mesh.cornerAttrs?.color0) out.lColor = new Float64Array(0);
    let c = 0;
    mesh.faceSizes.forEach((n, i) => {
      const f = out.makeFace(corners.slice(c, c + n));
      out.fMat[f] = mesh.faceMaterial?.[i] ?? 0;
      if (mesh.faceSmooth?.[i]) out.fFlags[f] |= SMOOTH;
      c += n;
    });
    // Loops were made in corner order.
    if (mesh.cornerAttrs?.uv0) out.lUV?.set(mesh.cornerAttrs.uv0);
    if (mesh.cornerAttrs?.color0) out.lColor?.set(mesh.cornerAttrs.color0);
    const loose = mesh.looseEdges ?? [];
    for (let i = 0; i < loose.length; i += 2) out.makeEdge(loose[i], loose[i + 1]);
    const attrs = mesh.edgeAttrs;
    for (let i = 0; attrs && 2 * i < attrs.edges.length; i++) {
      const e = out.findEdge(attrs.edges[2 * i], attrs.edges[2 * i + 1]);
      if (e === NONE) continue;
      out.eFlags[e] |= LISTED;
      if (attrs.sharp?.[i]) out.eFlags[e] |= SHARP;
      if (attrs.seam?.[i]) out.eFlags[e] |= SEAM;
      out.eCrease[e] = attrs.crease?.[i] ?? 0;
    }
    return out;
  }

  /** The file form. `like` tells which optional lists to write; others appear only when they hold something. */
  toMesh(like?: MeshData): MeshData {
    const index = new Int32Array(this.vertCount);
    const positions: number[] = [];
    this.verts().forEach((v, i) => {
      index[v] = i;
      positions.push(...this.position(v));
    });
    const faces = this.faces();
    const loops = faces.flatMap((f) => this.loopsOf(f));
    const out: MeshData = {
      positions,
      faceSizes: faces.map((f) => this.fLen[f]),
      corners: loops.map((l) => index[this.lV[l]]),
    };
    const material = faces.map((f) => this.fMat[f]);
    if (like?.faceMaterial || material.some((m) => m !== 0)) out.faceMaterial = material;
    const smooth = faces.map((f) => (this.fFlags[f] & SMOOTH ? 1 : 0));
    if (like?.faceSmooth || smooth.includes(1)) out.faceSmooth = smooth;
    const edges = this.edges();
    const loose = edges
      .filter((e) => this.eLoop[e] === NONE)
      .flatMap((e) => [index[this.eV[2 * e]], index[this.eV[2 * e + 1]]]);
    if (like?.looseEdges || loose.length > 0) out.looseEdges = loose;
    if (like?.edgeAttrs) {
      const listed = edges
        .filter((e) => this.eFlags[e] & LISTED)
        .map((e) => {
          const [a, b] = [index[this.eV[2 * e]], index[this.eV[2 * e + 1]]];
          return { e, a: Math.min(a, b), b: Math.max(a, b) };
        })
        .sort((x, y) => x.a - y.a || x.b - y.b);
      out.edgeAttrs = { ...like.edgeAttrs, edges: listed.flatMap(({ a, b }) => [a, b]) };
      if (like.edgeAttrs.crease) out.edgeAttrs.crease = listed.map(({ e }) => this.eCrease[e]);
      if (like.edgeAttrs.sharp) out.edgeAttrs.sharp = listed.map(({ e }) => (this.eFlags[e] & SHARP ? 1 : 0));
      if (like.edgeAttrs.seam) out.edgeAttrs.seam = listed.map(({ e }) => (this.eFlags[e] & SEAM ? 1 : 0));
    }
    if (like?.cornerAttrs) {
      out.cornerAttrs = { ...like.cornerAttrs };
      const values = (from: Float64Array, size: number) => {
        const list: number[] = [];
        for (const l of loops) append(list, from.subarray(size * l, size * (l + 1)));
        return list;
      };
      if (this.lUV) out.cornerAttrs.uv0 = values(this.lUV, 2);
      if (this.lColor) out.cornerAttrs.color0 = values(this.lColor, 4);
    }
    return out;
  }

  /** Copy without dead slots, with the selection. Its vertices and faces are numbered as in the file. */
  compact(like?: MeshData): EditMesh {
    const out = EditMesh.fromMesh(this.toMesh(like));
    const index = new Int32Array(this.vertCount);
    this.verts().forEach((v, i) => {
      index[v] = i;
      out.vFlags[i] |= this.vFlags[v] & SELECT;
    });
    this.faces().forEach((f, i) => {
      out.fFlags[i] |= this.fFlags[f] & SELECT;
    });
    for (const e of this.edges()) {
      if (!(this.eFlags[e] & SELECT)) continue;
      out.eFlags[out.findEdge(index[this.eV[2 * e]], index[this.eV[2 * e + 1]])] |= SELECT;
    }
    return out;
  }

  /** Position of the links of `e` that belong to its end `v`. */
  private end(e: number, v: number): number {
    return this.eV[2 * e] === v ? 2 * e : 2 * e + 1;
  }
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i);
}

/** Checks every link of the structure and returns what is broken. Used after each operator in the tests. */
export function validateEditMesh(m: EditMesh): string[] {
  const out: string[] = [];
  const check = (ok: boolean, message: string) => {
    if (!ok && out.length < 20) out.push(message);
  };
  /** Walks a cycle and returns its members, or undefined when it does not close within `limit` steps. */
  const walk = (first: number, step: (i: number) => number, limit: number): number[] | undefined => {
    const seen: number[] = [];
    let i = first;
    do {
      if (i < 0 || seen.length > limit) return undefined;
      seen.push(i);
      i = step(i);
    } while (i !== first);
    return new Set(seen).size === seen.length ? seen : undefined;
  };
  const end = (e: number, v: number) => (m.eV[2 * e] === v ? 2 * e : 2 * e + 1);

  const diskMembers = new Map<number, number>();
  for (const v of m.verts()) {
    check(m.position(v).every(Number.isFinite), `vertex ${v} has a non-finite coordinate`);
    if (m.vEdge[v] === NONE) continue;
    const disk = walk(m.vEdge[v], (e) => m.eDiskNext[end(e, v)], m.edgeCount);
    if (!disk) {
      check(false, `the disk cycle of vertex ${v} does not close`);
      continue;
    }
    for (const e of disk) {
      check(m.hasEdge(e), `vertex ${v} refers to the dead edge ${e}`);
      check(
        m.eV[2 * e] === v || m.eV[2 * e + 1] === v,
        `edge ${e} is in the disk of ${v} but does not touch it`,
      );
      check(m.eDiskPrev[end(m.eDiskNext[end(e, v)], v)] === e, `disk links of ${e} at ${v} are not inverse`);
      diskMembers.set(e, (diskMembers.get(e) ?? 0) + 1);
    }
  }
  const pairs = new Set<string>();
  const radialMembers = new Map<number, number>();
  for (const e of m.edges()) {
    const [a, b] = [m.eV[2 * e], m.eV[2 * e + 1]];
    check(a !== b && m.hasVert(a) && m.hasVert(b), `edge ${e} has bad ends`);
    check(diskMembers.get(e) === 2, `edge ${e} is not in the disk of both its ends`);
    const pair = `${Math.min(a, b)} ${Math.max(a, b)}`;
    check(!pairs.has(pair), `two edges join ${pair}`);
    pairs.add(pair);
    if (m.eLoop[e] === NONE) continue;
    const radial = walk(m.eLoop[e], (l) => m.lRadialNext[l], m.loopCount);
    if (!radial) {
      check(false, `the radial cycle of edge ${e} does not close`);
      continue;
    }
    for (const l of radial) {
      check(m.lE[l] === e, `loop ${l} is in the radial cycle of the wrong edge`);
      check(m.lRadialPrev[m.lRadialNext[l]] === l, `radial links of loop ${l} are not inverse`);
      radialMembers.set(l, (radialMembers.get(l) ?? 0) + 1);
    }
  }
  let loops = 0;
  for (const f of m.faces()) {
    const cycle = walk(m.fLoop[f], (l) => m.lNext[l], m.loopCount);
    check(cycle?.length === m.fLen[f] && m.fLen[f] >= 3, `face ${f} does not have ${m.fLen[f]} corners`);
    if (!cycle) continue;
    loops += cycle.length;
    check(new Set(cycle.map((l) => m.lV[l])).size === cycle.length, `face ${f} repeats a vertex`);
    for (const l of cycle) {
      const ends = [m.eV[2 * m.lE[l]], m.eV[2 * m.lE[l] + 1]];
      check(m.lF[l] === f, `loop ${l} names the wrong face`);
      check(m.hasEdge(m.lE[l]), `loop ${l} refers to a dead edge`);
      check(m.lPrev[m.lNext[l]] === l, `links of loop ${l} are not inverse`);
      check(
        ends.includes(m.lV[l]) && ends.includes(m.lV[m.lNext[l]]),
        `the edge of loop ${l} does not join its ends`,
      );
      check(radialMembers.get(l) === 1, `loop ${l} is not exactly once in a radial cycle`);
    }
  }
  check(radialMembers.size === loops, 'a radial cycle holds a loop of a dead face');
  return out;
}
