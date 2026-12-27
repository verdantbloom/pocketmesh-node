import { newDocument } from '../core/doc/edit.ts';
import { evaluateObject } from '../core/doc/evaluate.ts';
import { parseDocument, serialiseDocument } from '../core/doc/parse.ts';
import { MeshError } from '../core/errors.ts';
import { writeGlb } from '../core/io/glb.ts';
import { changed, doc, markSaved, notice, openDocument, tool } from './store.ts';

function mayDiscard(): boolean {
  return !changed.value || window.confirm('Discard the changes that are not saved?');
}

export function startNew(): void {
  if (mayDiscard()) openDocument(newDocument());
}

/** Reads a file. When it is refused, the open document stays and every reason is shown. */
export async function openFile(file: File): Promise<void> {
  try {
    const next = parseDocument(await file.text());
    // A running tool still holds on to the old document.
    if (tool.value || !mayDiscard()) return;
    openDocument(next);
    const lines = next.objects.flatMap((o) => evaluateObject(next, o)?.issues ?? []);
    if (lines.length > 0)
      notice.value = { title: 'Some modifiers are kept in the file, but not shown', lines, kind: 'note' };
  } catch (e) {
    const lines = e instanceof MeshError ? e.problems : [(e as Error).message];
    notice.value = { file: file.name, title: 'was not opened', lines, kind: 'error' };
  }
}

export function chooseFile(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.pmesh,.json,application/json';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void openFile(file);
  });
  input.click();
}

function download(content: BlobPart, type: string, extension: string): void {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type }));
  link.href = url;
  // Characters that some file systems refuse become underscores.
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what must be removed
  const name = (doc.value.name ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  link.download = `${name || 'Untitled'}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function save(): void {
  download(serialiseDocument(doc.value), 'application/json', 'pmesh');
  markSaved();
}

export function exportGlb(): void {
  try {
    const { bytes, issues } = writeGlb(doc.value);
    download(bytes, 'model/gltf-binary', 'glb');
    if (issues.length > 0)
      notice.value = { title: 'The GLB was written without some modifiers', lines: issues, kind: 'note' };
  } catch (e) {
    notice.value = { title: 'No GLB was written', lines: [(e as Error).message], kind: 'error' };
  }
}

export function acceptDrops(target: HTMLElement): void {
  target.addEventListener('dragover', (e) => e.preventDefault());
  target.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    e.preventDefault();
    void openFile(file);
  });
  window.addEventListener('beforeunload', (e) => {
    if (changed.value) e.preventDefault();
  });
}
