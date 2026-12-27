import type { CommandId } from './commands.ts';

export type KeyPress = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey'>;

/**
 * Name of a key press, such as "shift+ctrl+z". Letters follow what is printed on the key, so that X, Y and Z
 * mean the axes on every layout. Digits follow the position, because some layouts need Shift for them. Cmd
 * counts as Ctrl.
 */
export function chordOf(e: KeyPress): string {
  let key = e.key.toLowerCase();
  if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  // With Alt, some systems report the special character on the key; other scripts have letters of their own.
  else if (/^Key[A-Z]$/.test(e.code) && !/^[a-z]$/.test(key)) key = e.code.slice(3).toLowerCase();
  return `${e.shiftKey ? 'shift+' : ''}${e.ctrlKey || e.metaKey ? 'ctrl+' : ''}${e.altKey ? 'alt+' : ''}${key}`;
}

export const KEYMAP = new Map<string, CommandId>([
  ['tab', 'toggleMode'],
  ['1', 'vertexMode'],
  ['2', 'edgeMode'],
  ['3', 'faceMode'],
  ['a', 'selectAll'],
  ['alt+a', 'selectNone'],
  ['g', 'grab'],
  ['e', 'extrude'],
  ['home', 'fit'],
  ['ctrl+z', 'undo'],
  ['shift+ctrl+z', 'redo'],
  ['ctrl+y', 'redo'],
  ['ctrl+s', 'save'],
  ['ctrl+o', 'open'],
]);
