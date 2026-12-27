import { act, fireEvent, render, screen, within } from '@testing-library/react';

import { testClient } from '../test-support/client';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { FilesPage } from './FilesPage';

const list = 'GET /storage/v1/list/avatars';

function bucket(id: string) {
  return { id, public: false, created_at: '2026-12-05T10:00:00Z' };
}

function page(names: readonly string[], next: string | null = null) {
  return {
    objects: names.map((name) => ({
      bucket: 'avatars',
      name,
      size: 5,
      content_type: 'text/plain',
      created_at: '2026-12-05T10:00:00Z',
      updated_at: '2026-12-05T10:00:00Z',
    })),
    next_after: next,
  };
}

/** An answer that waits for the test. */
function held(body: unknown, status = 200) {
  let release: () => void = () => undefined;
  const after = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    answer: { after, status, body } satisfies FakeResponse,
    async arrive() {
      await act(async () => {
        release();
        // Lets the answer go through the client before looking at the screen.
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    },
  };
}

async function open(routes: Record<string, FakeResponse | FakeResponse[]>) {
  const fake = fakeFetch({ 'GET /storage/v1/bucket': { body: [bucket('avatars')] }, ...routes });
  render(<FilesPage client={testClient(fake.fetch)} />);
  await screen.findByRole('table');
  return {
    fake,
    /** The parameters of each list asked for, oldest first. */
    asked: () =>
      fake.calls
        .filter((call) => call.url.pathname.startsWith('/storage/v1/list/'))
        .map((call) => Object.fromEntries(call.url.searchParams)),
  };
}

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function shownNames() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[1]?.textContent);
}

/** What a folder asks for: every name below it. A search asks for a page. */
const whole = { sort: 'name', order: 'asc', limit: '1000' };
const first = { ...whole, limit: '100' };

function openFolder(name: string) {
  fireEvent.click(screen.getByRole('button', { name: `Folder ${name}` }));
}

function showSubfolders() {
  fireEvent.click(screen.getByLabelText('Files of subfolders too'));
}

describe('searching and sorting files', () => {
  it('searches in the current folder and keeps it when the search is cleared', async () => {
    const { asked } = await open({
      [list]: [
        { body: page(['team/a.txt']) },
        { body: page(['team/a.txt']) },
        { body: page(['team/Été 100%.txt']) },
        { body: page(['team/a.txt']) },
      ],
    });

    openFolder('team');
    await screen.findByText('a.txt');
    type('Search in names', 'été 100%');
    expect(await screen.findByText('Été 100%.txt')).toBeDefined();
    type('Search in names', '');

    expect(asked()).toEqual([
      whole,
      { ...whole, prefix: 'team/' },
      { ...first, prefix: 'team/', search: 'été 100%' },
      { ...whole, prefix: 'team/' },
    ]);
    await screen.findByText('Page 1');
  });

  it('sorts by a column, then the other way', async () => {
    const { asked } = await open({ [list]: { body: page(['a.txt']) } });
    showSubfolders();
    await screen.findByText('Page 1');
    expect(screen.getByRole('columnheader', { name: /Name/ }).ariaSort).toBe('ascending');

    click(/^Size/);
    click(/^Size/);
    expect(screen.getByRole('columnheader', { name: /Size/ }).ariaSort).toBe('descending');
    expect(screen.getByRole('columnheader', { name: /Name/ }).ariaSort).toBeNull();
    click(/^Modified/);

    expect(asked().slice(2)).toEqual([
      { ...first, sort: 'size' },
      { ...first, sort: 'size', order: 'desc' },
      { ...first, sort: 'updated_at' },
    ]);
    await screen.findByText('Page 1');
  });

  it('goes through the pages, and back to the first one for another search or order', async () => {
    const { asked } = await open({
      [list]: [
        { body: page(['a.txt']) },
        { body: page(['a/note.txt'], 'end-1') },
        { body: page(['b/note.txt'], 'end-2') },
        { body: page(['c/note.txt']) },
        { body: page(['b/note.txt'], 'end-2') },
        { body: page(['z.txt'], 'end-z') },
        { body: page(['y.txt']) },
        { body: page(['x.txt']) },
      ],
    });

    showSubfolders();
    await screen.findByText('a/note.txt');
    click('Next');
    await screen.findByText('b/note.txt');
    click('Next');
    await screen.findByText('c/note.txt');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    click('Previous');
    await screen.findByText('b/note.txt');
    expect(screen.getByText('Page 2')).toBeDefined();
    click(/^Size/);
    await screen.findByText('z.txt');
    expect(screen.getByText('Page 1')).toBeDefined();
    click('Next');
    await screen.findByText('y.txt');
    type('Search in names', 'x');
    await screen.findByText('x.txt');

    expect(
      asked()
        .slice(1)
        .map(({ sort, search, after }) => [sort, search, after]),
    ).toEqual([
      ['name', undefined, undefined],
      ['name', undefined, 'end-1'],
      ['name', undefined, 'end-2'],
      ['name', undefined, 'end-1'],
      ['size', undefined, undefined],
      ['size', undefined, 'end-z'],
      ['size', 'x', undefined],
    ]);
  });

  it('forgets the search in another bucket', async () => {
    const { asked } = await open({
      'GET /storage/v1/bucket': { body: [bucket('avatars'), bucket('logos')] },
      [list]: { body: page(['a.txt']) },
      'GET /storage/v1/list/logos': { body: page(['logo.svg']) },
    });
    type('Search in names', 'a');
    await screen.findByText('a.txt');
    click(/^Size/);

    click('logos');
    await screen.findByText('logo.svg');

    expect(screen.getByLabelText('Search in names')).toHaveProperty('value', '');
    expect(asked().at(-1)).toEqual(whole);
  });

  it('says when nothing matches', async () => {
    await open({ [list]: [{ body: page(['a.txt']) }, { body: page([]) }] });

    type('Search in names', 'zzz');

    expect(await screen.findByText('No matching files.')).toBeDefined();
    expect(shownNames()).toEqual([]);
  });

  it('shows why a search was refused, until one succeeds', async () => {
    await open({
      [list]: [
        { body: page(['a.txt']) },
        { body: page(['a.txt'], 'end-1') },
        { status: 503, body: { error: 'unavailable', message: 'try again later' } },
        { body: page(['b.txt']) },
      ],
    });

    showSubfolders();
    await screen.findByText('Page 1');
    type('Search in names', 'b');
    expect((await screen.findByRole('alert')).textContent).toBe('try again later');
    // The page after a.txt belongs to the former list.
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    type('Search in names', 'b.');

    await screen.findByText('b.txt');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('answers that cross', () => {
  it.each([
    ['success', held(page(['team/old.txt'], 'old-end'))],
    ['error', held({ error: 'unavailable', message: 'too late' }, 503)],
  ])('ignores the late %s of a former search', async (_kind, former) => {
    const search = held(page(['new.txt'], 'new-end'));
    const { asked } = await open({
      [list]: [{ body: page(['a.txt']) }, former.answer, search.answer],
    });

    type('Search in names', 'ne');
    type('Search in names', 'new');
    await search.arrive();
    await former.arrive();

    expect(shownNames()).toEqual(['new.txt']);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(asked().at(-1)).toEqual({ ...first, search: 'new' });
  });

  it('keeps loading when a former answer comes first', async () => {
    const folder = held(page(['team/old.txt']));
    const search = held(page(['team/new.txt']));
    await open({ [list]: [{ body: page(['team/a.txt']) }, folder.answer, search.answer] });

    openFolder('team');
    type('Search in names', 'new');
    await folder.arrive();

    expect(screen.queryByText('old.txt')).toBeNull();
    expect(screen.getByText('Loading files…')).toBeDefined();
    await search.arrive();
    expect(shownNames()).toEqual(['new.txt']);
  });

  it('reads the current list again after an upload started in a former one', async () => {
    const upload = held(page(['x']).objects[0], 201);
    const { asked } = await open({
      [list]: { body: page(['a.txt']) },
      'POST /storage/v1/object/avatars/me.txt': upload.answer,
    });
    fireEvent.change(screen.getByLabelText(/Upload files/), {
      target: { files: [new File(['x'], 'me.txt')] },
    });

    type('Search in names', 'me');
    await upload.arrive();

    expect(asked()).toEqual([whole, { ...first, search: 'me' }, { ...first, search: 'me' }]);
    await screen.findByText('Page 1');
  });
});
