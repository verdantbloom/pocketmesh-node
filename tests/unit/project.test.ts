import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const read = (file: string) => readFileSync(join(root, file), 'utf8');

/** Which folders and packages each folder may import. */
const ALLOWED: Record<string, { folders: string[]; packages: string[] }> = {
  core: { folders: ['core'], packages: [] },
  render: { folders: ['core', 'render'], packages: ['three'] },
  app: { folders: ['core', 'app'], packages: ['@preact/signals'] },
  input: { folders: ['core', 'app', 'input'], packages: [] },
  ui: { folders: ['core', 'app', 'input', 'ui'], packages: ['preact', '@preact/signals'] },
};

test('folders import only what they may', () => {
  const src = join(root, 'src');
  const bad: string[] = [];
  let checked = 0;
  for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' })) {
    const area = file.split(/[\\/]/)[0];
    if (!ALLOWED[area] || !/\.tsx?$/.test(file)) continue;
    const text = readFileSync(join(src, file), 'utf8');
    for (const m of text.matchAll(
      /^(?:import|export)\s+(?:[^;]*?from\s+)?'([^']+)'|\bimport\('([^']+)'\)/gm,
    )) {
      const target = m[1] ?? m[2];
      checked++;
      const allowed = target.startsWith('.')
        ? ALLOWED[area].folders.includes(relative(src, join(src, dirname(file), target)).split(/[\\/]/)[0])
        : ALLOWED[area].packages.some((p) => target === p || target.startsWith(`${p}/`));
      if (!allowed) bad.push(`${file} -> ${target}`);
    }
  }
  expect(bad).toEqual([]);
  expect(checked).toBeGreaterThan(50);
});

test('every shipped package has its licence in the app and an entry in the notice', () => {
  const lock = JSON.parse(read('package-lock.json')) as {
    packages: Record<string, { dev?: boolean; version: string; license?: string }>;
  };
  const shipped = Object.entries(lock.packages).filter(([path, p]) => path !== '' && !p.dev);
  const notice = read('THIRD-PARTY.md');
  const page = read('public/licenses/index.html');
  const files: string[] = [];
  for (const [path, p] of shipped) {
    const name = path.replace('node_modules/', '');
    const file = `${name.replace('@', '').replace('/', '-')}.txt`;
    files.push(file);
    expect(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', '0BSD', 'CC0-1.0']).toContain(
      p.license,
    );
    expect(notice).toContain(`| ${name} | ${p.version} | ${p.license} |`);
    expect(page).toContain(`href="${file}"`);
    expect(read(`public/licenses/${file}`)).toBe(read(`${path}/LICENSE`));
  }
  expect(files.length).toBeGreaterThan(0);
  // Not from npm: the feedback form, copied into public/feedback.
  for (const name of ['feedback-intake', 'html2canvas']) {
    files.push(`${name}.txt`);
    expect(notice).toMatch(new RegExp(`^\\| ${name} \\| .+ \\| MIT \\|`, 'm'));
    expect(page).toContain(`href="${name}.txt"`);
  }
  expect(read('public/licenses/html2canvas.txt')).toBe(
    read('public/feedback/vendor/html2canvas.LICENSE.txt'),
  );
  expect(readdirSync(join(root, 'public/licenses')).sort()).toEqual([...files, 'index.html'].sort());
});
