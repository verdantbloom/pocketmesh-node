import { chooseFile, exportGlb, save, startNew } from '../app/files.ts';
import { startExtrude, startGrab } from '../app/moves.ts';
import {
  canEdit,
  edit,
  redo,
  redoLabel,
  selectEverything,
  selectedObjects,
  selection,
  setSelectMode,
  toggleMode,
  undo,
  undoLabel,
} from '../app/store.ts';
import { startTool } from './modal.ts';
import type { View } from './view.ts';

export interface Context {
  /** Missing when the browser has no WebGL2. */
  view?: View;
  /** Last known place of the pointer, in CSS pixels inside the view. */
  pointer: { x: number; y: number };
}

export interface Command {
  label: string;
  /** Shown in tooltips and in the help. */
  keys?: string;
  run(context: Context): void;
  enabled?(): boolean;
}

const inEditMode = () => edit.value !== undefined;
const hasSelection = () =>
  edit.value ? (selection.value?.verts.length ?? 0) > 0 : selectedObjects.value.size > 0;

function begin(start: typeof startGrab, { view, pointer }: Context): void {
  if (!view) return;
  const move = start();
  if (move) startTool(move, view.projector(), pointer);
}

export type CommandId =
  | 'new'
  | 'open'
  | 'save'
  | 'exportGlb'
  | 'undo'
  | 'redo'
  | 'toggleMode'
  | 'vertexMode'
  | 'edgeMode'
  | 'faceMode'
  | 'selectAll'
  | 'selectNone'
  | 'grab'
  | 'extrude'
  | 'fit';

/** Buttons and keys all go through this list. */
export const COMMANDS: Record<CommandId, Command> = {
  new: { label: 'New', run: startNew },
  open: { label: 'Open', keys: 'Ctrl O', run: chooseFile },
  save: { label: 'Save', keys: 'Ctrl S', run: save },
  exportGlb: { label: 'Export GLB', run: exportGlb },
  undo: { label: 'Undo', keys: 'Ctrl Z', run: undo, enabled: () => undoLabel.value !== undefined },
  redo: { label: 'Redo', keys: 'Shift Ctrl Z', run: redo, enabled: () => redoLabel.value !== undefined },
  toggleMode: { label: 'Edit Mode', keys: 'Tab', run: toggleMode, enabled: () => inEditMode() || canEdit() },
  vertexMode: { label: 'Vertex', keys: '1', run: () => setSelectMode('vertex'), enabled: inEditMode },
  edgeMode: { label: 'Edge', keys: '2', run: () => setSelectMode('edge'), enabled: inEditMode },
  faceMode: { label: 'Face', keys: '3', run: () => setSelectMode('face'), enabled: inEditMode },
  selectAll: { label: 'Select all', keys: 'A', run: () => selectEverything(true) },
  selectNone: { label: 'Select none', keys: 'Alt A', run: () => selectEverything(false) },
  grab: { label: 'Grab', keys: 'G', run: (c) => begin(startGrab, c), enabled: hasSelection },
  extrude: {
    label: 'Extrude',
    keys: 'E',
    run: (c) => begin(startExtrude, c),
    enabled: () => (selection.value?.faces.length ?? 0) > 0,
  },
  fit: { label: 'Fit', keys: 'Home', run: ({ view }) => view?.fit() },
};

export function isEnabled(id: CommandId): boolean {
  return COMMANDS[id].enabled?.() ?? true;
}

export function run(id: CommandId, context: Context): void {
  if (isEnabled(id)) COMMANDS[id].run(context);
}
