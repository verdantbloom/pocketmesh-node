import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';
import { validateBytes } from 'gltf-validator';
import { fixturesFolder } from '../../cli/conformance.ts';
import type { MeshDocument } from '../../src/core/doc/types.ts';
import { measure } from '../../src/core/mesh/measure.ts';
import type { Selection } from '../../src/core/select/select.ts';

type Point = [number, number, number];

declare global {
  interface Window {
    __pocketmesh: {
      frames(): number;
      camera(): object;
      document(): MeshDocument;
      mode(): string;
      selectMode(): string;
      selection(): Selection | undefined;
      tool(): string | undefined;
      positions(): number[];
      screen(p: Point): { x: number; y: number };
    };
  }
}

/** Any console error, uncaught exception or failed request fails the test. */
const test = base.extend({
  page: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('requestfailed', (r) => errors.push(`${r.url()} ${r.failure()?.errorText}`));
    await page.goto('./?test');
    await page.waitForFunction(() => window.__pocketmesh?.frames() > 0);
    await use(page);
    expect(errors).toEqual([]);
  },
});

const documentOf = (page: Page) => page.evaluate(() => window.__pocketmesh.document());
const selectionOf = (page: Page) => page.evaluate(() => window.__pocketmesh.selection());
const positionsOf = (page: Page) => page.evaluate(() => window.__pocketmesh.positions());
const cameraOf = (page: Page) => page.evaluate(() => window.__pocketmesh.camera());
const screen = (page: Page, p: Point) => page.evaluate((q) => window.__pocketmesh.screen(q), p);

async function clickAt(page: Page, p: Point): Promise<void> {
  const { x, y } = await screen(page, p);
  await page.mouse.click(x, y);
}

/** Moves the pointer as far as `from` to `to` looks on the screen, in steps. */
async function dragBy(page: Page, from: Point, to: Point): Promise<void> {
  const [a, b] = [await screen(page, from), await screen(page, to)];
  const start = { x: 700, y: 420 };
  await page.mouse.move(start.x + b.x - a.x, start.y + b.y - a.y, { steps: 6 });
}
/** Puts the pointer where `dragBy` starts from. */
const ready = (page: Page) => page.mouse.move(700, 420);

async function download(page: Page, button: string): Promise<{ name: string; bytes: Buffer }> {
  const waiting = page.waitForEvent('download');
  await page.getByRole('button', { name: button, exact: true }).click();
  const file = await waiting;
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

async function open(page: Page, name: string, text: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
}

/** Firefox rounds the pointer of a test to whole pixels, and a pixel is a few millimetres here. */
const expectNear = (value: number, expected: number, browser: string) =>
  expect(Math.abs(value - expected)).toBeLessThan(browser === 'firefox' ? 10 : 0.05);

const fixture = (name: string) => readFileSync(join(fixturesFolder(), name), 'utf8');

test('the canvas shows a picture, and nothing is drawn while nothing changes', async ({ page }) => {
  // Without the page's own background, every colour but white comes from WebGL.
  await page.addStyleTag({ content: '.viewport { background: #fff !important } .triad { display: none }' });
  const picture = await page.locator('canvas').screenshot();
  const colours = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return new Set(new Uint32Array(data.buffer)).size;
  }, picture.toString('base64'));
  expect(colours).toBeGreaterThan(5);
  await page.waitForTimeout(300);
  const frames = await page.evaluate(() => window.__pocketmesh.frames());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__pocketmesh.frames())).toBe(frames);
});

test('grab a vertex along Z, undo, redo, cancel', async ({ page, browserName }) => {
  const start = await documentOf(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('1');
  await clickAt(page, [1000, 1000, 1000]);
  expect(await selectionOf(page)).toEqual({ verts: [6], edges: [], faces: [] });
  await expect(page.getByTestId('counts')).toHaveText('Vertices 1/8, Edges 0/12, Faces 0/6');

  await ready(page);
  await page.keyboard.press('g');
  await page.keyboard.press('z');
  await expect(page.getByTestId('tool')).toHaveText('Grab along Z');
  await dragBy(page, [1000, 1000, 1000], [1000, 1000, 1500]);
  await page.mouse.down();
  await page.mouse.up();

  const moved = await documentOf(page);
  const [before, after] = [start.meshes[0].positions, moved.meshes[0].positions];
  expectNear(after[20], 1500, browserName);
  expect(after.filter((c, i) => c !== before[i])).toEqual([after[20]]);
  expect(await page.evaluate(() => window.__pocketmesh.mode())).toBe('edit');

  await page.keyboard.press('Control+z');
  expect(await documentOf(page)).toEqual(start);
  expect((await selectionOf(page))?.verts).toEqual([6]);
  await page.keyboard.press('Control+Shift+z');
  expect(await documentOf(page)).toEqual(moved);

  for (const cancel of [
    () => page.keyboard.press('Escape'),
    () => page.mouse.click(600, 300, { button: 'right' }),
  ]) {
    await ready(page);
    await page.keyboard.press('g');
    await page.mouse.move(500, 300, { steps: 4 });
    expect(await positionsOf(page)).not.toEqual(after);
    await cancel();
    expect(await positionsOf(page)).toEqual(after);
    expect(await documentOf(page)).toEqual(moved);
  }
});

test('select an edge and a face, extend, all and none', async ({ page, browserName }) => {
  await page.keyboard.press('Tab');
  await page.keyboard.press('2');
  await clickAt(page, [0, 1000, 1000]);
  expect(await selectionOf(page)).toMatchObject({ verts: [6, 7], faces: [] });
  await page.keyboard.press('3');
  await clickAt(page, [0, 0, 1000]);
  expect(await selectionOf(page)).toMatchObject({ verts: [4, 5, 6, 7], faces: [1] });

  await ready(page);
  await page.keyboard.press('g');
  await page.keyboard.press('x');
  await dragBy(page, [0, 0, 1000], [250, 0, 1000]);
  await page.keyboard.press('Enter');
  const { positions } = (await documentOf(page)).meshes[0];
  for (let v = 0; v < 8; v++) {
    const x = [-1000, 1000, 1000, -1000][v % 4] + (v < 4 ? 0 : 250);
    expectNear(positions[3 * v], x, browserName);
    expect(positions[3 * v + 2]).toBe(v < 4 ? -1000 : 1000);
  }

  await page.keyboard.press('1');
  await clickAt(page, [1250, 1000, 1000]);
  await page.keyboard.down('Shift');
  await clickAt(page, [-750, 1000, 1000]);
  await page.keyboard.up('Shift');
  expect((await selectionOf(page))?.verts).toEqual([6, 7]);
  await page.keyboard.press('a');
  expect((await selectionOf(page))?.verts).toHaveLength(8);
  await page.keyboard.press('Alt+a');
  expect((await selectionOf(page))?.verts).toEqual([]);
});

test('extrude the top face along its normal, as one undo step', async ({ page, browserName }) => {
  const start = await documentOf(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('3');
  await clickAt(page, [0, 0, 1000]);
  await ready(page);
  await page.keyboard.press('e');
  await expect(page.getByTestId('tool')).toHaveText('Extrude along the normal');
  await dragBy(page, [0, 0, 1000], [0, 0, 1500]);
  await page.mouse.down();
  await page.mouse.up();
  const mesh = (await documentOf(page)).meshes[0];
  expect([mesh.positions.length / 3, mesh.faceSizes.length]).toEqual([12, 10]);
  const { bbox, closed, edges } = measure(mesh);
  expect([edges, closed]).toEqual([20, true]);
  expectNear(bbox![1][2], 1500, browserName);
  await expect(page.getByTestId('counts')).toHaveText('Vertices 4/12, Edges 4/20, Faces 1/10');
  await page.keyboard.press('Control+z');
  expect(await documentOf(page)).toEqual(start);

  await page.keyboard.press('e');
  await page.keyboard.press('Escape');
  expect(await documentOf(page)).toEqual(start);
  await expect(page.getByTestId('counts')).toContainText('/8, Edges 4/12, Faces 1/6');
});

test('grab an object in Object Mode', async ({ page, browserName }) => {
  await ready(page);
  await page.keyboard.press('g');
  await page.keyboard.press('y');
  await dragBy(page, [0, 0, 0], [0, 400, 0]);
  await page.keyboard.press('Enter');
  const { objects, meshes } = await documentOf(page);
  expectNear(objects[0].translate![1], 400, browserName);
  expect([objects[0].translate![0], objects[0].translate![2]]).toEqual([0, 0]);
  expect(meshes[0].positions[0]).toBe(-1000);
});

test('save, then open in a fresh page: the same document', async ({ page }) => {
  await page.keyboard.press('Tab');
  await clickAt(page, [1000, 1000, 1000]);
  await ready(page);
  await page.keyboard.press('g');
  await page.mouse.move(760, 380, { steps: 4 });
  await page.keyboard.press('Enter');
  const edited = await documentOf(page);
  const { name, bytes } = await download(page, 'Save');
  expect(name).toMatch(/\.pmesh$/);
  const saved = JSON.parse(bytes.toString());
  expect(saved).toMatchObject({ format: 'pocketmesh', version: 1 });
  expect(saved).toEqual(edited);

  await page.reload();
  await page.waitForFunction(() => window.__pocketmesh?.frames() > 0);
  expect(await documentOf(page)).not.toEqual(edited);
  await open(page, name, bytes.toString());
  await expect.poll(() => documentOf(page)).toEqual(edited);
});

test('export a GLB that the Khronos validator accepts', async ({ page }) => {
  const { name, bytes } = await download(page, 'Export GLB');
  expect(name).toMatch(/\.glb$/);
  const report = await validateBytes(new Uint8Array(bytes));
  expect(report.issues).toMatchObject({ numErrors: 0, numWarnings: 0 });
  expect(report.info.totalTriangleCount).toBe(12);
});

test('shared fixtures open; a bad one is refused and the open document stays', async ({ page }) => {
  const start = await documentOf(page);
  await open(page, 'bad.pmesh', fixture('invalid/index-out-of-range.pmesh'));
  await expect(page.getByTestId('notice')).toContainText('"bad.pmesh" was not opened');
  expect(await documentOf(page)).toEqual(start);
  await open(page, 'later.pmesh', fixture('unknown-modifier.pmesh'));
  await expect(page.getByTestId('notice')).toContainText('does not know the type "from-the-future"');
  expect(await documentOf(page)).toEqual(JSON.parse(fixture('unknown-modifier.pmesh')));
});

test('middle button turns, with Shift moves, the wheel zooms, Alt with the left button turns', async ({
  page,
}) => {
  let last = await cameraOf(page);
  const changes = async () => {
    const now = await cameraOf(page);
    expect(now).not.toEqual(last);
    last = now;
  };
  const drag = async (button: 'left' | 'middle') => {
    await page.mouse.move(600, 400);
    await page.mouse.down({ button });
    await page.mouse.move(680, 430, { steps: 4 });
    await page.mouse.up({ button });
  };
  await drag('middle');
  await changes();
  await page.keyboard.down('Shift');
  await drag('middle');
  await page.keyboard.up('Shift');
  await changes();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => cameraOf(page)).not.toEqual(last);
  last = await cameraOf(page);
  await page.keyboard.down('Alt');
  await drag('left');
  await page.keyboard.up('Alt');
  await changes();
  await page.keyboard.press('Home');
  await changes();
});

test('help, about and the licence texts', async ({ page }) => {
  await page.getByRole('button', { name: 'Help' }).click();
  await expect(page.getByRole('dialog')).toContainText('Middle button and drag');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'About' }).click();
  const href = await page.getByRole('link', { name: /Licences/ }).getAttribute('href');
  const list = new URL(href!, page.url());
  const html = await (await page.request.get(list.href)).text();
  const files = [...html.matchAll(/href="([^"]+\.txt)"/g)].map((m) => m[1]);
  expect(files.length).toBeGreaterThan(3);
  for (const file of files) expect((await page.request.get(new URL(file, list).href)).ok()).toBe(true);
});
