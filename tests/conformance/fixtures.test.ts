import { expect, test } from 'vitest';
import { fixturesFolder, listFixtures, runFixture } from '../../cli/conformance.ts';

const folder = fixturesFolder();
const names = listFixtures(folder);

test('the folder has valid and invalid fixtures', () => {
  expect(names.some((n) => n.startsWith('invalid/'))).toBe(true);
  expect(names.some((n) => !n.startsWith('invalid/'))).toBe(true);
});

test.each(names)('%s', (name) => {
  const { problem, detail } = runFixture(folder, name);
  expect(problem, detail).toBeUndefined();
});
