import { MeshError } from '../errors.ts';
import type { MeshDocument } from './types.ts';
import { validateDocument } from './validate.ts';

/** Reads a `.pmesh` file. Throws MeshError with every problem found. */
export function parseDocument(text: string): MeshDocument {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch (e) {
    throw new MeshError([`The file is not valid JSON: ${(e as Error).message}`]);
  }
  const problems = validateDocument(value);
  if (problems.length > 0) throw new MeshError(problems);
  return value as MeshDocument;
}

/** Unknown keys are ordinary properties of the document, so they are written back unchanged. */
export function serialiseDocument(doc: MeshDocument): string {
  return `${JSON.stringify(doc)}\n`;
}
