import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { newDocument } from '../../src/core/doc/edit.ts';

/** A stand-in for the feedback service: these tests never reach a real one. */
interface Report {
  app: string;
  text: string;
  chip: string;
  image: string | null;
  title: string;
  version: string;
  state: Record<string, unknown>;
}

const NAME = 'Secret plans';
const DOCUMENT = { ...newDocument(), name: NAME };

async function start(page: Page, status = 200): Promise<Report[]> {
  const reports: Report[] = [];
  await page.route('**/api/feedback', async (route) => {
    expect(new URL(route.request().url()).pathname).toBe('/api/feedback');
    reports.push(route.request().postDataJSON());
    await route.fulfill({ status, json: { ok: status === 200 } });
  });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      document.documentElement.dataset.violation = `${e.violatedDirective} ${e.blockedURI}`;
    });
  });
  await page.goto('./?test');
  await page.waitForFunction(() => window.__pocketmesh?.frames() > 0);
  await open(page, 'private-file.pmesh', JSON.stringify(DOCUMENT));
  await page.waitForFunction(
    (name) => (window.__pocketmesh.document() as { name?: string }).name === name,
    NAME,
  );
  await page.waitForTimeout(200); // the frame after it
  return reports;
}

async function open(page: Page, name: string, text: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
}

const form = (page: Page) => page.getByRole('dialog', { name: 'Feedback' });
async function openForm(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  await expect(form(page).getByRole('textbox')).toBeVisible();
}
const send = (page: Page) => form(page).getByRole('button', { name: 'Send', exact: true }).click();

async function shot(page: Page, name: string): Promise<void> {
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) });
}

/** Compares the 3D view in two pictures of the window, point by point. */
function compare(page: Page, picture: string, screen: string) {
  return page.evaluate(
    async ([a, b]) => {
      const view = document.querySelector('.viewport canvas')!.getBoundingClientRect();
      const read = async (url: string) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = innerWidth;
        canvas.height = innerHeight;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0, innerWidth, innerHeight);
        return (x: number, y: number) => [...context.getImageData(x, y, 1, 1).data.slice(0, 3)];
      };
      const [one, two] = [await read(a), await read(b)];
      const far = (p: number[], q: number[]) => Math.max(...p.map((c, k) => Math.abs(c - q[k])));
      let same = 0;
      let all = 0;
      for (let i = 1; i < 50; i++)
        for (let j = 1; j < 50; j++) {
          const at = [view.x + (view.width * i) / 50, view.y + (view.height * j) / 50] as const;
          all++;
          if (far(one(...at), two(...at)) <= 24) same++;
        }
      const middle = [view.x + view.width / 2 + 9, view.y + view.height / 2 + 9] as const;
      const beside = [view.x + 20, view.y + view.height / 2 + 9] as const;
      return { same: same / all, solid: far(one(...middle), one(...beside)) };
    },
    [picture, screen],
  );
}

test('sends words, chip and a picture with the solid in it, and no names', async ({ page }, info) => {
  const reports = await start(page);
  const screen = `data:image/png;base64,${(await page.screenshot()).toString('base64')}`;
  await openForm(page);
  await expect(form(page)).toContainText('Your message and picture will be public on GitHub');
  await expect(form(page)).toContainText('Leave out anything private.');
  for (const chip of ['Bug', 'Idea', 'I love it', 'Confusing', 'Too slow'])
    await expect(form(page).getByRole('button', { name: chip, exact: true })).toBeVisible();
  await expect(form(page).locator('.fbi-check img')).toBeVisible();
  await form(page).getByRole('textbox').fill('The hole is on the wrong side');
  await form(page).getByRole('button', { name: 'Confusing' }).click();
  await shot(page, `pocketmesh-node-form-${info.project.name}`);
  expect(reports).toEqual([]);
  await send(page);
  await expect(page.getByRole('dialog', { name: 'Thank you! Sent.' })).toBeVisible();

  expect(reports).toHaveLength(1);
  const [{ image, ...report }] = reports;
  expect(report).toMatchObject({
    app: 'pocketmesh-node',
    text: 'The hole is on the wrong side',
    chip: 'confusing',
    title: 'pocketmesh',
    version: '0.1.0',
  });
  expect(report.state).toEqual({
    renderer: expect.stringMatching(/^Three\.js \d+, WebGL2$/),
    objects: 1,
    triangles: 12,
    errors: [],
  });
  expect(JSON.stringify(report)).not.toMatch(/Secret|private-file/);

  if (process.env.SHOTS)
    writeFileSync(
      join(process.env.SHOTS, `pocketmesh-node-picture-${info.project.name}.jpg`),
      Buffer.from(image!.split(',')[1], 'base64'),
    );
  const { same, solid } = await compare(page, image!, screen);
  expect(solid).toBeGreaterThan(30);
  expect(same).toBeGreaterThan(0.97);
  // Nothing went against the content policy.
  expect(await page.evaluate(() => document.documentElement.dataset.violation)).toBeUndefined();
});

test('unticked, the picture stays here', async ({ page }) => {
  const reports = await start(page);
  await openForm(page);
  await expect(form(page).locator('.fbi-check img')).toBeVisible();
  await form(page).getByRole('checkbox').uncheck();
  await form(page).getByRole('button', { name: 'Bug' }).click();
  await send(page);
  await expect(page.getByRole('dialog', { name: 'Thank you! Sent.' })).toBeVisible();
  expect(reports).toHaveLength(1);
  expect(reports[0].image).toBeNull();
  expect(JSON.stringify(reports[0])).not.toContain('data:image');
});

test('a refused file is reported without its name or content', async ({ page }) => {
  const reports = await start(page);
  await open(page, 'private-file.pmesh', 'Secret words');
  await expect(page.getByTestId('notice')).toContainText('"private-file.pmesh" was not opened');
  await openForm(page);
  await form(page).getByRole('textbox').fill('Why?');
  await send(page);
  await expect(page.getByRole('dialog', { name: 'Thank you! Sent.' })).toBeVisible();
  expect(reports[0].state.errors).toEqual(['was not opened', 'The file is not valid JSON.']);
  expect(JSON.stringify({ ...reports[0], image: '' })).not.toMatch(/Secret|private-file/);
});

test('keys typed in the form do nothing in the app', async ({ page }) => {
  await start(page);
  const state = () =>
    page.evaluate(() => {
      const app = window.__pocketmesh;
      return JSON.stringify([app.camera(), app.document(), app.mode(), app.selectMode(), app.tool()]);
    });
  await openForm(page);
  const before = await state();
  let downloads = 0;
  page.on('download', () => downloads++);
  const everything = async () => {
    for (const key of ['1', 'g', 'e', 'a', 'Tab', 'Control+s']) await page.keyboard.press(key);
  };
  await everything(); // on the form itself, as it opens
  await form(page).getByRole('textbox').click();
  await everything();
  await form(page).getByRole('textbox').click();
  await page.keyboard.type('0123456 fg?');
  await form(page).getByRole('button', { name: 'Idea' }).focus();
  await everything();
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await everything(); // even when nothing has the focus
  expect(await state()).toBe(before);
  expect(downloads).toBe(0);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  expect(await form(page).getByRole('textbox').inputValue()).toContain('0123456 fg?');

  // And work again once it is closed.
  await form(page).getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('Tab');
  await expect.poll(state).not.toBe(before);
});

test('says so when it cannot be sent', async ({ page }) => {
  const reports = await start(page, 404);
  await openForm(page);
  await form(page).getByRole('textbox').fill('Hello');
  await send(page);
  await expect(form(page)).toContainText('This could not be sent.');
  await expect(form(page).getByRole('textbox')).toHaveValue('Hello');
  expect(reports).toHaveLength(1);

  // A service that is only down for now.
  await page.route('**/api/feedback', (route) => route.fulfill({ status: 503 }));
  await send(page);
  await expect(page.getByRole('dialog', { name: 'Thank you!' })).toContainText(
    'It could not be sent right now.',
  );
});

test('without the feedback files the app works and says what is missing', async ({ page }) => {
  await page.route('**/feedback/*', (route) => route.fulfill({ status: 404 }));
  await start(page);
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  await expect(page.getByTestId('notice')).toContainText('The feedback form did not load');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('the button and the form fit', async ({ page }, info) => {
    const reports = await start(page);
    await openForm(page);
    await expect(form(page).locator('.fbi-check img')).toBeVisible();
    await expect(form(page).getByRole('button', { name: 'Send', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(form(page).getByText('will be public on GitHub')).toBeInViewport({ ratio: 1 });
    await shot(page, `pocketmesh-node-form-phone-${info.project.name}`);
    await form(page).getByRole('button', { name: 'Too slow' }).click();
    await send(page);
    await expect(page.getByRole('dialog', { name: 'Thank you! Sent.' })).toBeVisible();
    expect(reports[0].chip).toBe('slow');
    expect(reports[0].image).toMatch(/^data:image\/jpeg;base64,/);
  });
});
