import { computed, signal } from '@preact/signals';
import { findObject, meshOf, newDocument } from '../core/doc/edit.ts';
import { History } from '../core/doc/history.ts';
import type { MeshDocument } from '../core/doc/types.ts';
import { EditMesh } from '../core/mesh/editmesh.ts';
import {
  flush,
  readSelection,
  type Selection,
  type SelectMode,
  selectAll,
  selectOne,
  writeSelection,
} from '../core/select/select.ts';

/** Edit Mode on one object. */
export interface EditSession {
  objectId: string;
  meshId: string;
  mesh: EditMesh;
}

/** One side of an undo step. */
export interface State {
  doc: MeshDocument;
  selection?: { objectId: string; elements: Selection };
}

/** The open document. It is always valid, and never changed in place. */
export const doc = signal<MeshDocument>(newDocument());
const saved = signal<MeshDocument>(doc.value);
/** True when there are changes that have not been saved. Undoing back to the saved state clears it. */
export const changed = computed(() => doc.value !== saved.value);
/** Goes up each time a whole new document is shown, which is when the view should fit it. */
export const opened = signal(0);

export const selectMode = signal<SelectMode>('vertex');
export const selectedObjects = signal<ReadonlySet<string>>(new Set([doc.value.objects[0].id]));
/** The object that Tab opens for editing. */
export const activeObject = signal<string | undefined>(doc.value.objects[0].id);
/** Undefined in Object Mode. The mesh inside changes in place; `revision` goes up each time. */
export const edit = signal<EditSession | undefined>(undefined);
export const revision = signal(0);

/** The running modal tool: what the status bar says about it. */
export const tool = signal<{ label: string; hint: string; value: string } | undefined>(undefined);
export const notice = signal<
  { file?: string; title: string; lines: string[]; kind: 'error' | 'note' } | undefined
>(undefined);

let history = new History<State>();
const historyRevision = signal(0);
export const undoLabel = computed(() => {
  historyRevision.value;
  return history.undoLabel;
});
export const redoLabel = computed(() => {
  historyRevision.value;
  return history.redoLabel;
});

export const selection = computed<Selection | undefined>(() => {
  revision.value;
  return edit.value && readSelection(edit.value.mesh);
});

/** Tells the view and the panels that the mesh being edited has changed. */
export function touch(): void {
  revision.value++;
}

export function openDocument(next: MeshDocument): void {
  edit.value = undefined;
  doc.value = next;
  saved.value = next;
  history = new History();
  historyRevision.value++;
  const first = next.objects.find((o) => o.mesh && o.visible !== false);
  activeObject.value = first?.id;
  selectedObjects.value = new Set(first ? [first.id] : []);
  notice.value = undefined;
  opened.value++;
}

export function markSaved(): void {
  saved.value = doc.value;
}

export function currentState(): State {
  const e = edit.value;
  return {
    doc: doc.value,
    ...(e && { selection: { objectId: e.objectId, elements: readSelection(e.mesh) } }),
  };
}

/** Records a finished change as one undo step. */
export function record(label: string, before: State): void {
  history.push({ label, before, after: currentState() });
  historyRevision.value++;
}

/** Shows a recorded state again. Edit Mode is kept, with the mesh rebuilt from the document. */
export function restore(state: State): void {
  const e = edit.value;
  doc.value = state.doc;
  if (!e) return;
  const mesh = meshOf(state.doc, findObject(state.doc, e.objectId));
  if (!mesh) {
    edit.value = undefined;
    return;
  }
  const rebuilt = EditMesh.fromMesh(mesh);
  if (state.selection?.objectId === e.objectId)
    writeSelection(rebuilt, state.selection.elements, selectMode.value);
  edit.value = { ...e, meshId: mesh.id, mesh: rebuilt };
  touch();
}

export function undo(): void {
  const state = history.undo();
  if (state) restore(state);
  historyRevision.value++;
}

export function redo(): void {
  const state = history.redo();
  if (state) restore(state);
  historyRevision.value++;
}

export function canEdit(): boolean {
  return meshOf(doc.value, findObject(doc.value, activeObject.value)) !== undefined;
}

export function toggleMode(): void {
  if (edit.value) {
    edit.value = undefined;
    return;
  }
  const object = findObject(doc.value, activeObject.value);
  const mesh = meshOf(doc.value, object);
  if (!object || !mesh) return;
  selectedObjects.value = new Set([object.id]);
  edit.value = { objectId: object.id, meshId: mesh.id, mesh: EditMesh.fromMesh(mesh) };
}

export function setSelectMode(mode: SelectMode): void {
  selectMode.value = mode;
  if (!edit.value) return;
  flush(edit.value.mesh, mode);
  touch();
}

export function selectEverything(on: boolean): void {
  if (edit.value) {
    selectAll(edit.value.mesh, selectMode.value, on);
    touch();
    return;
  }
  const visible = doc.value.objects.filter((o) => o.visible !== false).map((o) => o.id);
  selectedObjects.value = new Set(on ? visible : []);
}

/** A click in Edit Mode on an element, or on empty space when `index` is undefined. */
export function clickElement(index: number | undefined, extend: boolean): void {
  const e = edit.value;
  if (!e) return;
  if (index !== undefined) selectOne(e.mesh, selectMode.value, index, extend);
  else if (!extend) selectAll(e.mesh, selectMode.value, false);
  touch();
}

/** A click in Object Mode on an object, or on empty space when `id` is undefined. */
export function clickObject(id: string | undefined, extend: boolean): void {
  const next = new Set(extend ? selectedObjects.value : []);
  if (id !== undefined) {
    if (next.has(id) && activeObject.value === id) next.delete(id);
    else {
      next.add(id);
      activeObject.value = id;
    }
  }
  selectedObjects.value = next;
}
