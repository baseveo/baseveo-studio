/**
 * Uses Studio in a browser as its administrator would, on the disposable stack that run.sh
 * starts, and checks each result in the API. Studio is a black box: nothing here imports it.
 * Usage: node e2e/studio.ts <file of the report>
 * @module
 */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { stripVTControlCharacters } from 'node:util';
import { chromium, type Page } from 'playwright-core';

function setting(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`${name} is missing: start the suite with pnpm test:browser`);
  }
  return value;
}

const studioUrl = setting('STUDIO_URL');
const apiUrl = setting('BASEVEO_URL');
const anonKey = setting('ANON_KEY');
const serviceRoleKey = setting('SERVICE_ROLE_KEY');
const reportFile = process.argv[2];
if (reportFile === undefined) {
  throw new Error('Usage: node e2e/studio.ts <file of the report>');
}

/** What the report may hold: no key, no token. */
function clean(text: string): string {
  return stripVTControlCharacters(text)
    .replaceAll(serviceRoleKey, '<service_role key>')
    .replaceAll(anonKey, '<anon key>')
    .replace(/token=[^\s"&]+/g, 'token=<token>')
    .replace(/Bearer [^\s"]+/g, 'Bearer <token>')
    .replace(/eyJ[\w-]+(\.[\w-]+)*/g, '<token>');
}

/** Calls the project's API without Studio. */
function api(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('apikey', token === undefined ? serviceRoleKey : anonKey);
  if (token !== undefined) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(apiUrl + path, { ...init, headers });
}

async function titles(token?: string): Promise<unknown> {
  const response = await api('/rest/v1/todos?select=title&order=id', {}, token);
  assert.equal(response.status, 200);
  const rows = (await response.json()) as { title: string }[];
  return rows.map((row) => row.title);
}

/** Creates an account and returns its access token. */
async function signUp(name: string): Promise<string> {
  const response = await api('/auth/v1/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@example.com`, password: 'correct horse battery' }),
  });
  assert.equal(response.status, 201);
  const session = (await response.json()) as { access_token: string };
  return session.access_token;
}

/** Every error that the browser meets, but the refusals that a step announces. */
function watch(page: Page) {
  const problems: string[] = [];
  let expected: { status: number; seen: number } | null = null;
  page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
  page.on('console', (message) => {
    // The browser writes a line for each refused answer, which the listener of answers counts.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      problems.push(`console: ${message.text()}`);
    }
  });
  page.on('requestfailed', (request) => {
    problems.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText ?? ''}`);
  });
  page.on('request', (request) => {
    if (JSON.stringify([request.url(), request.headers()]).includes(serviceRoleKey)) {
      problems.push(`the browser holds the service_role key: ${request.url()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() < 400) {
      return;
    }
    if (expected?.status === response.status()) {
      expected.seen += 1;
    } else {
      problems.push(
        `${String(response.status())} ${response.request().method()} ${response.url()}`,
      );
    }
  });
  return {
    problems,
    /** Runs a part whose only refusal is one answer of this status. */
    refusing: async (status: number, part: () => Promise<void>): Promise<void> => {
      const refusal = { status, seen: 0 };
      expected = refusal;
      await part();
      expected = null;
      assert.equal(refusal.seen, 1, `one answer ${String(status)} was expected`);
    },
  };
}

const steps: string[] = [];
const browser = await chromium.launch({
  channel: process.env.CHROME_PATH === undefined ? 'chrome' : undefined,
  executablePath: process.env.CHROME_PATH,
});
const page = await (await browser.newContext({ acceptDownloads: true })).newPage();
page.setDefaultTimeout(15_000);
const { problems, refusing } = watch(page);
const button = (name: string) => page.getByRole('button', { name, exact: true });
const cell = (text: string) => page.getByRole('cell', { name: text, exact: true });

/** Opens a screen from the sidebar. */
async function open(screen: string): Promise<void> {
  const sidebar = page.getByRole('navigation', { name: 'Project' });
  await sidebar.getByRole('link', { name: screen, exact: true }).click();
}

/** Runs a step, which fails too if the browser met an error meanwhile. */
async function step(name: string, part: () => Promise<void>): Promise<void> {
  steps.push(name);
  await part();
  assert.deepEqual(problems, [], 'the browser met errors');
  console.log(`  ${name}`);
}

async function editTitle(from: string, to: string): Promise<void> {
  await cell(from).dblclick();
  await page.getByLabel('Value of title').fill(to);
  await page.getByLabel('Value of title').press('Enter');
}

/** Saves the edits that wait, to the end: the button only changes its name during the save. */
async function saveChanges(): Promise<void> {
  await button('Save changes').click();
  await page.getByRole('group', { name: 'Unsaved changes' }).waitFor({ state: 'detached' });
}

let failure: string | null = null;
try {
  const alice = await signUp('alice');
  const bob = await signUp('bob');

  await step('open a table from the home screen', async () => {
    await page.goto(studioUrl);
    await open('Table editor');
    await page.getByRole('navigation', { name: 'Tables' }).getByText('todos').click();
    for (const title of ['milk', 'bread', 'eggs']) {
      await cell(title).waitFor();
    }
    for (const column of ['id bigint', 'owner uuid', 'title text']) {
      await page.getByRole('columnheader', { name: column }).waitFor();
    }
  });

  await step('insert a row', async () => {
    await button('Add row').click();
    const form = page.getByRole('form', { name: 'New row' });
    await form.getByRole('textbox', { name: 'title' }).fill('butter');
    await form.getByRole('button', { name: 'Add row' }).click();
    assert.deepEqual(await titles(), ['milk', 'bread', 'eggs'], 'nothing is written before saving');
    await saveChanges();
    assert.deepEqual(await titles(), ['milk', 'bread', 'eggs', 'butter']);
  });

  await step('change a row', async () => {
    await editTitle('milk', 'oat milk');
    await saveChanges();
    assert.deepEqual(await titles(), ['oat milk', 'bread', 'eggs', 'butter']);
  });

  await step('keep the previous value when the database refuses a change', async () => {
    const tooLong = 'bread with far too many seeds';
    await editTitle('bread', tooLong);
    await refusing(400, async () => {
      await button('Save changes').click();
      await page.getByRole('alert').filter({ hasText: 'todos_title_short' }).waitFor();
    });
    assert.deepEqual(await titles(), ['oat milk', 'bread', 'eggs', 'butter']);
    await cell(tooLong).waitFor(); // still there to correct
    await button('Discard').click();
    await cell('bread').waitFor();
  });

  await step('show the saved rows after a reload', async () => {
    await page.reload();
    for (const title of ['oat milk', 'bread', 'eggs', 'butter']) {
      await cell(title).waitFor();
    }
    assert.equal(await cell('milk').count(), 0);
  });

  await step('run a query', async () => {
    await open('SQL editor');
    await page.getByRole('textbox', { name: 'SQL script' }).click();
    await page.keyboard.insertText("SELECT count(*) AS total, 'from SQL' AS origin FROM todos");
    await button('Run').click();
    await cell('from SQL').waitFor();
    await cell('4').waitFor();
  });

  await step('read a policy that the API applies', async () => {
    await open('Policies');
    const table = page.getByRole('article', { name: 'Table todos' });
    await table.getByText('RLS on').waitFor();
    await table.getByText('own_todos').waitFor();
    await table.getByText('baseveo.user_id()').first().waitFor();
    const inserted = await api(
      '/rest/v1/todos',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'of Alice' }),
      },
      alice,
    );
    assert.equal(inserted.status, 201);
    assert.deepEqual(await titles(alice), ['of Alice']);
    assert.deepEqual(await titles(bob), []);
  });

  await step('browse a schema that the API does not expose, without exposing it', async () => {
    /** What clients of the API get of research, whatever their key. */
    const refusals = async () => {
      const profile = { headers: { 'Accept-Profile': 'research' } };
      const answers = await Promise.all([
        api('/rest/v1/items', profile),
        api('/rest/v1/items', profile, alice),
        api('/rest/v1/items', profile, anonKey),
      ]);
      return answers.map((answer) => answer.status);
    };
    const tables = page.getByRole('navigation', { name: 'Tables' });
    const schemas = page.getByRole('combobox', { name: 'Schema' });
    assert.deepEqual(await refusals(), [406, 406, 406]);
    await open('Table editor');
    await tables.getByText('items').click();
    await cell('public item').waitFor();

    await schemas.selectOption('research');
    const restCalls: string[] = [];
    const record = (request: { url: () => string }) => {
      if (request.url().includes('/rest/v1')) {
        restCalls.push(request.url());
      }
    };
    page.on('request', record);
    await tables.getByText('items').click();
    await cell('research item 1').waitFor();
    assert.equal(await cell('public item').count(), 0);
    assert.equal(new URL(page.url()).pathname, '/tables/research/items');
    for (const name of ['Add row', 'Import', 'Structure', 'Delete', 'New table']) {
      assert.equal(await page.getByRole('button', { name }).count(), 0, name);
    }
    await button('Next').click();
    await cell('research item 51').waitFor();
    await page.reload();
    await cell('research item 51').waitFor();
    await page.goto(`${studioUrl}/tables/research/items?filter=checked:is:true&order=label.desc`);
    await cell('research item 8').waitFor();
    assert.equal(await cell('research item 7').count(), 0);
    await page.goto(`${studioUrl}/tables/research/items?filter=id:in:7,9`);
    await cell('research item 9').waitFor();
    assert.equal(await cell('research item 8').count(), 0);
    await page.goto(`${studioUrl}/tables/research/items?filter=label:ilike:*ITEM%201*&rows=25`);
    await cell('research item 10').waitFor();
    assert.equal(await cell('research item 2').count(), 0);
    await tables.getByText('labels').click();
    await cell('research item 1').waitFor();

    await open('Schema');
    await schemas.selectOption('research');
    await page.getByRole('article', { name: 'Table odd "name"' }).getByRole('link').click();
    await cell('quoted value').waitFor();
    await page.goBack();
    await page.getByRole('article', { name: 'Table items' }).getByRole('link').click();
    await cell('research item 1').waitFor();
    page.off('request', record);
    assert.deepEqual(restCalls, [], 'private rows never go through the rest service');
    assert.deepEqual(await refusals(), [406, 406, 406]);

    // The accounts belong to the auth service, whose tables Studio's database user may not read.
    await refusing(400, async () => {
      await page.goto(`${studioUrl}/tables/auth/users`);
      await page.getByRole('alert').filter({ hasText: 'Access denied' }).waitFor();
    });
    assert.equal(await cell('research item 1').count(), 0);
    await page.goto(`${studioUrl}/tables/research/gone`);
    await page.getByText('There is no table gone in research.').waitFor();

    await schemas.selectOption('public');
    await tables.getByText('items').click();
    await cell('public item').waitFor();
    await button('Add row').waitFor();
  });

  await step('upload, download and delete a file', async () => {
    const content = Buffer.from('A made-up file: été, 1 2 3.\n');
    await open('Buckets');
    await page.getByLabel('New bucket name').fill('documents');
    await button('Create bucket').click();
    await page
      .getByLabel(/^Upload (a file|files?)/)
      .setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: content });
    const stored = () => api('/storage/v1/object/documents/note.txt');
    const row = page.getByRole('row').filter({ hasText: 'note.txt' });
    await row.waitFor();
    assert.deepEqual(Buffer.from(await (await stored()).arrayBuffer()), content);

    // Up to v0.15.0, the actions of a file are in its row and not in a panel.
    let panel = row;
    if ((await button('note.txt').count()) > 0) {
      await button('note.txt').click();
      panel = page.getByRole('dialog');
    }
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      panel.getByRole('button', { name: 'Download', exact: true }).click(),
    ]);
    assert.equal(download.suggestedFilename(), 'note.txt');
    assert.deepEqual(await readFile(await download.path()), content);

    await panel.getByRole('button', { name: 'Delete', exact: true }).click();
    await panel.getByRole('button', { name: 'Confirm deletion' }).click();
    await row.waitFor({ state: 'detached' });
    assert.equal((await stored()).status, 404);
  });
} catch (error) {
  failure = clean(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
  console.error(`  failed: ${steps.at(-1) ?? 'before the first step'}\n${failure}`);
} finally {
  const report = {
    browser: `Chromium ${browser.version()}`,
    passed: failure === null,
    steps,
    failure,
    problems: problems.map(clean),
  };
  await writeFile(reportFile, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
