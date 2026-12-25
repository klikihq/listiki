import { test as base, chromium, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:https';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { resolve } = createRequire(import.meta.url);
const page = (name) => join(root, 'tests/pages', `${name}.html`);
const PAGES = {
  'fazier.com': 'simple', 'www.saashub.com': 'simple', 'extra.example': 'simple', 'startupbuffer.com': 'steps',
  'www.uneed.best': 'react', 'www.launchingnext.com': 'traps', 'www.softwaresuggest.com': 'odd', 'alternativeto.net': 'rules', 'peerlist.io': 'uploads', 'www.producthunt.com': 'dropzone',
};
const SCRIPTS = {
  '/react.js': join(dirname(resolve('react')), 'umd/react.production.min.js'),
  '/react-dom.js': join(dirname(resolve('react-dom')), 'umd/react-dom.production.min.js'),
};

// Stands in for every website: the browser is told that all names live here,
// so no real site is ever contacted. Every request is recorded, and anything submitted.
async function startSites(folder) {
  await promisify(execFile)('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
    '-keyout', join(folder, 'key.pem'), '-out', join(folder, 'cert.pem')]);
  const submitted = [];
  const requests = [];
  const server = createServer({ key: await readFile(join(folder, 'key.pem')), cert: await readFile(join(folder, 'cert.pem')) }, async (request, response) => {
    const { hostname, pathname, search } = new URL(request.url, `https://${request.headers.host}`);
    let body = '';
    for await (const part of request) body += part;
    requests.push({ hostname, text: decodeURIComponent(request.url) + JSON.stringify(request.headers) + body });
    if (request.method === 'POST' || pathname === '/submitted') submitted.push(hostname + pathname);
    if (hostname === 'peerpush.com' && pathname === '/submit' && !search) return response.writeHead(302, { location: '/login' }).end();
    const file = SCRIPTS[pathname] ?? (hostname === 'peerpush.com' ? page(pathname === '/login' ? 'login' : 'simple') : PAGES[hostname] && page(PAGES[hostname]));
    response.setHeader('content-type', SCRIPTS[pathname] ? 'text/javascript' : 'text/html; charset=utf-8');
    // A strict policy, as on many real sites. Listiki must work under it.
    if (hostname === 'fazier.com') response.setHeader('content-security-policy', "default-src 'none'; form-action 'self'");
    response.end(file ? await readFile(file) : '<title>Test page</title>');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { server, submitted, requests, port: server.address().port };
}

// Loads a copy of the extension without any private starter profile.
export const test = base.extend({
  starter: [null, { option: true }],
  // Most tests use a short, fixed list so that they do not change when directories are added.
  shortList: [true, { option: true }],
  agree: [true, { option: true }],
  folder: async ({}, use) => {
    const folder = await mkdtemp(join(tmpdir(), 'extension-test-'));
    await use(folder);
    await rm(folder, { recursive: true, force: true });
  },
  sites: async ({ folder }, use) => {
    const sites = await startSites(folder);
    await use(sites);
    sites.server.closeAllConnections();
    sites.server.close();
  },
  context: async ({ starter, shortList, folder, sites }, use) => {
    const extension = join(folder, 'extension');
    for (const item of ['manifest.json', 'background.js', 'core', 'content', 'dashboard', 'data', 'icons']) {
      await cp(join(root, item), join(extension, item), { recursive: true });
    }
    if (shortList) {
      const file = join(extension, 'data/directories.json');
      await writeFile(file, JSON.stringify(JSON.parse(await readFile(file)).slice(0, 10)));
    }
    if (starter) await writeFile(join(extension, 'starter-profile.json'), JSON.stringify(starter));
    const context = await chromium.launchPersistentContext(join(folder, 'profile'), {
      channel: 'chromium',
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`,
        `--host-resolver-rules=MAP * 127.0.0.1:${sites.port}`, '--ignore-certificate-errors'],
      viewport: { width: 1200, height: 900 },
    });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker'));
  },
  page: async ({ context, worker, agree }, use) => {
    const page = await context.newPage();
    page.problems = [];
    page.on('pageerror', (error) => page.problems.push(error.message));
    page.on('console', (message) => message.type() === 'error' &&
      !message.text().includes('ERR_FILE_NOT_FOUND') && // no starter profile: expected
      page.problems.push(message.text()));
    await page.goto(worker.url().replace('background.js', 'dashboard/index.html'));
    await page.locator('#rows tr').first().waitFor();
    if (agree) {
      await page.getByRole('button', { name: 'Agree and continue' }).click();
      await expect(page.locator('#consent')).toBeHidden();
    }
    await use(page);
  },
});
export { expect };
