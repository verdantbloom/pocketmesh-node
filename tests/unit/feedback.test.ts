import { expect, test } from 'vitest';
import { withoutQuotes } from '../../src/app/quotes.ts';

test('error messages in a report have no names and no pieces of the file', () => {
  for (const [message, reported] of [
    ['The result is empty.', 'The result is empty.'],
    ['Feature "secret": the result is empty.', 'Feature "…": the result is empty.'],
    ['"a "secret" name": not shown', '"…": not shown'],
    ['"meshes" must be a list, not "secret words that are cut...', '"…"'],
    ['"x" must be a number, not {"secret":"wo...', '"…"'],
    ['The file is not valid JSON: Unexpected token S, "secret\nwords"', 'The file is not valid JSON.'],
  ])
    expect(withoutQuotes(message)).toBe(reported);
});
