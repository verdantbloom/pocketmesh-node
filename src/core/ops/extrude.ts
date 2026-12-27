import { normalize, type Vec3 } from '../math/vec.ts';
import { type EditMesh, SELECT } from '../mesh/editmesh.ts';
import { newell } from '../mesh/normals.ts';

/**
 * Extrudes the selected faces as regions, in place. Each region of faces joined by edges gets new vertices at
 * the old positions, and a quad along every edge of its outline. The new faces are selected afterwards; moving
 * them is up to the caller.
 *
 * A region that touches no other face, such as a single quad, keeps its old faces turned over, so that moving
 * the new ones gives a closed solid.
 *
 * Returns the average normal of the regions, or undefined when no face is selected.
 */
export function extrudeFaces(m: EditMesh): { normal: Vec3 } | undefined {
  const faces = m.faces().filter((f) => m.fFlags[f] & SELECT);
  if (faces.length === 0) return undefined;
  const selected = new Set(faces);
  const sum: Vec3 = [0, 0, 0];
  for (const f of faces) {
    const n = newell(m.co, m.vertsOf(f), 0, m.fLen[f]);
    for (let k = 0; k < 3; k++) sum[k] += n[k];
  }
  // Opposite faces cancel out. Then any fixed direction will do.
  const normal = normalize(sum) ?? [0, 0, 1];

  const oldEdges = new Set<number>();
  const oldVerts = new Set<number>();
  for (const region of regions(m, faces, selected)) {
    let outline = 0;
    let attached = false;
    for (const f of region)
      for (const l of m.loopsOf(f)) {
        const around = m.loopsAround(m.lE[l]).filter((other) => other !== l);
        if (around.some((other) => selected.has(m.lF[other]))) continue;
        outline++;
        if (around.length > 0) attached = true;
      }
    const keepOld = outline > 0 && !attached;

    const copy = new Map<number, number>();
    const copyOf = (v: number): number => {
      let c = copy.get(v);
      if (c === undefined) {
        c = m.makeVert(...m.position(v));
        copy.set(v, c);
      }
      return c;
    };
    const old = region.map((f) => {
      const loops = m.loopsOf(f);
      return { f, loops, verts: loops.map((l) => m.lV[l]), edges: loops.map((l) => m.lE[l]) };
    });
    const isOutline = (l: number) =>
      m.loopsAround(m.lE[l]).every((other) => other === l || !selected.has(m.lF[other]));
    // Everything is decided before anything changes, because new faces would alter the answers.
    const walls = old.flatMap(({ f, loops }) =>
      loops.filter(isOutline).map((l) => ({ f, l, next: m.lNext[l], a: m.lV[l], b: m.lV[m.lNext[l]] })),
    );
    for (const { f, loops, verts, edges } of old) {
      const top = m.makeFace(verts.map(copyOf));
      m.copyFaceAttributes(f, top, loops);
      m.loopsOf(top).forEach((l, i) => {
        m.copyEdgeAttributes(edges[i], m.lE[l]);
      });
      for (const v of verts) oldVerts.add(v);
      for (const e of edges) oldEdges.add(e);
    }
    for (const { f, l, next, a, b } of walls) {
      const wall = m.makeFace([a, b, copyOf(b), copyOf(a)]);
      m.copyFaceAttributes(f, wall, [l, next, next, l]);
      m.fFlags[wall] &= ~SELECT;
    }
    for (const { f, loops, verts } of old) {
      if (keepOld) {
        const under = m.makeFace(verts.toReversed());
        m.copyFaceAttributes(f, under, loops.toReversed());
        m.fFlags[under] &= ~SELECT;
      }
      m.killFace(f);
    }
  }
  for (const e of oldEdges) if (m.loopsAround(e).length === 0) m.killEdge(e);
  for (const v of oldVerts) if (m.edgesAt(v).length === 0) m.killVert(v);
  return { normal };
}

/** Groups faces that are joined by an edge. */
function regions(m: EditMesh, faces: number[], selected: Set<number>): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const first of faces) {
    if (seen.has(first)) continue;
    seen.add(first);
    const region = [first];
    for (const f of region)
      for (const l of m.loopsOf(f))
        for (const other of m.loopsAround(m.lE[l])) {
          const g = m.lF[other];
          if (!selected.has(g) || seen.has(g)) continue;
          seen.add(g);
          region.push(g);
        }
    out.push(region);
  }
  return out;
}
