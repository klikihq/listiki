import { test as base, chromium } from '@playwright/test';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));

// Loads a copy of the extension without any private starter profile.
// Every web request gets a blank local answer, so no real site is ever contacted.
export const test = base.extend({
  starter: [null, { option: true }],
  context: async ({ starter }, use) => {
    const folder = await mkdtemp(join(tmpdir(), 'extension-test-'));
    const extension = join(folder, 'extension');
    for (const item of ['manifest.json', 'background.js', 'core', 'dashboard', 'data', 'icons']) {
      await cp(join(root, item), join(extension, item), { recursive: true });
    }
    if (starter) await writeFile(join(extension, 'starter-profile.json'), JSON.stringify(starter));
    const context = await chromium.launchPersistentContext(join(folder, 'profile'), {
      channel: 'chromium',
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--host-resolver-rules=MAP * ~NOTFOUND'],
      viewport: { width: 1200, height: 900 },
    });
    await context.route(/^https?:/, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Test page</title>' }));
    await use(context);
    await context.close();
    await rm(folder, { recursive: true, force: true });
  },
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker'));
  },
  page: async ({ context, worker }, use) => {
    const page = await context.newPage();
    page.problems = [];
    page.on('pageerror', (error) => page.problems.push(error.message));
    page.on('console', (message) => message.type() === 'error' && page.problems.push(message.text()));
    await page.goto(worker.url().replace('background.js', 'dashboard/index.html'));
    await page.locator('#rows tr').first().waitFor();
    await use(page);
  },
});
export { expect } from '@playwright/test';
