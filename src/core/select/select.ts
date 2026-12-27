import { type EditMesh, SELECT } from '../mesh/editmesh.ts';

export type SelectMode = 'vertex' | 'edge' | 'face';

/** Selected elements of all three kinds, as lists of indices. */
export interface Selection {
  verts: number[];
  edges: number[];
  faces: number[];
}

function put(flags: Uint8Array, i: number, on: boolean): void {
  if (on) flags[i] |= SELECT;
  else flags[i] &= ~SELECT;
}

export function isSelected(mesh: EditMesh, mode: SelectMode, i: number): boolean {
  return (flagsOf(mesh, mode)[i] & SELECT) !== 0;
}

function flagsOf(mesh: EditMesh, mode: SelectMode): Uint8Array {
  return { vertex: mesh.vFlags, edge: mesh.eFlags, face: mesh.fFlags }[mode];
}

function elementsOf(mesh: EditMesh, mode: SelectMode): number[] {
  return { vertex: () => mesh.verts(), edge: () => mesh.edges(), face: () => mesh.faces() }[mode]();
}

/**
 * Derives the other two kinds from the kind that `mode` works on. Going up (vertex to edge to face) only
 * elements whose parts are all selected count; going down, all parts of a selected element do.
 */
export function flush(mesh: EditMesh, mode: SelectMode): void {
  const { vFlags, eFlags, fFlags, eV, lE, lV } = mesh;
  if (mode !== 'vertex') {
    const edges = mesh.edges();
    if (mode === 'face') {
      for (const e of edges) put(eFlags, e, false);
      for (const f of mesh.faces())
        if (fFlags[f] & SELECT) for (const l of mesh.loopsOf(f)) put(eFlags, lE[l], true);
    }
    for (const v of mesh.verts()) put(vFlags, v, false);
    for (const e of edges)
      if (eFlags[e] & SELECT) for (const v of [eV[2 * e], eV[2 * e + 1]]) put(vFlags, v, true);
  } else
    for (const e of mesh.edges()) put(eFlags, e, (vFlags[eV[2 * e]] & vFlags[eV[2 * e + 1]] & SELECT) !== 0);
  if (mode === 'face') return;
  for (const f of mesh.faces())
    put(
      fFlags,
      f,
      mesh.loopsOf(f).every((l) => (mode === 'edge' ? eFlags[lE[l]] : vFlags[lV[l]]) & SELECT),
    );
}

export function selectAll(mesh: EditMesh, mode: SelectMode, on: boolean): void {
  const flags = flagsOf(mesh, mode);
  for (const i of elementsOf(mesh, mode)) put(flags, i, on);
  flush(mesh, mode);
}

/** A click: selects only the element, or adds and removes it when `extend` is set. */
export function selectOne(mesh: EditMesh, mode: SelectMode, i: number, extend: boolean): void {
  const on = !extend || !isSelected(mesh, mode, i);
  if (!extend) selectAll(mesh, mode, false);
  put(flagsOf(mesh, mode), i, on);
  flush(mesh, mode);
}

export function readSelection(mesh: EditMesh): Selection {
  const pick = (mode: SelectMode) => elementsOf(mesh, mode).filter((i) => isSelected(mesh, mode, i));
  return { verts: pick('vertex'), edges: pick('edge'), faces: pick('face') };
}

export function writeSelection(mesh: EditMesh, selection: Selection, mode: SelectMode): void {
  for (const [kind, list] of [
    ['vertex', selection.verts],
    ['edge', selection.edges],
    ['face', selection.faces],
  ] as const) {
    const flags = flagsOf(mesh, kind);
    for (const i of elementsOf(mesh, kind)) put(flags, i, false);
    for (const i of list) put(flags, i, true);
  }
  flush(mesh, mode);
}
