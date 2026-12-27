import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { testClient } from '../test-support/client';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { BucketFiles } from './BucketFiles';

const list = 'GET /storage/v1/list/photos';

function stored(name: string, size = 5) {
  return {
    bucket: 'photos',
    name,
    size,
    content_type: 'application/zip',
    created_at: '2026-12-05T10:00:00Z',
    updated_at: '2026-12-05T10:00:00Z',
  };
}

function names(...all: string[]) {
  return { body: { objects: all.map((name) => stored(name)), next_after: null } };
}

async function open(routes: Record<string, FakeResponse | FakeResponse[]>) {
  const fake = fakeFetch(routes);
  const saveFile = vi.fn<(contents: Blob, name: string) => void>();
  render(
    <BucketFiles
      client={testClient(fake.fetch)}
      bucket={{
        id: 'photos',
        public: false,
        file_size_limit: null,
        allowed_mime_types: null,
        created_at: '2026-12-05T10:00:00Z',
      }}
      apiURL={null}
      saveFile={saveFile}
    />,
  );
  await screen.findByRole('table');
  return { ...fake, saveFile };
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

function rows() {
  return screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[1]?.textContent.trim());
}

describe('folders of a bucket', () => {
  it('shows folders before files, opens one and comes back by the path', async () => {
    const { calls } = await open({
      [list]: [
        names('a/b/c.png', 'a/d.txt', 'Z.txt'),
        names('a/b/c.png', 'a/d.txt'),
        names('a/b/c.png'),
        names('a/b/c.png', 'a/d.txt'),
      ],
    });
    expect(rows()).toEqual(['a', 'Z.txt']);

    click('Folder a');
    await screen.findByText('d.txt');
    expect(rows()).toEqual(['b', 'd.txt']);
    click('Folder b');
    await screen.findByText('c.png');
    click('a');
    await screen.findByText('d.txt');

    expect(calls.map(({ url }) => url.searchParams.get('prefix'))).toEqual([
      null,
      'a/',
      'a/b/',
      'a/',
    ]);
  });

  it('reads every page of names, so that no folder is missing, and shows 100 rows at a time', async () => {
    const many = Array.from({ length: 150 }, (_, index) => `f${String(index).padStart(3, '0')}`);
    const { calls } = await open({
      [list]: [
        { body: { objects: many.map((name) => stored(name)), next_after: 'more' } },
        names('last/x.txt'),
      ],
    });

    expect(rows()).toHaveLength(100);
    expect(rows()[0]).toBe('last');
    click('Next');
    expect(rows()).toHaveLength(51);
    expect(rows().at(-1)).toBe('f149');
    expect(screen.getByRole('button', { name: 'Next' })).toHaveProperty('disabled', true);
    expect(calls[1]?.url.searchParams.get('after')).toBe('more');
  });

  it('says when a folder is too large to be read whole, and reads on', async () => {
    const endless = { body: { objects: [stored('a')], next_after: 'more' } };
    const { calls } = await open({ [list]: endless });

    expect(calls).toHaveLength(10);
    expect(screen.getByText(/Only the first 10 files/)).toBeDefined();
    click('Read more');
    await screen.findByText(/Only the first 20 files/);
    await screen.findByText('Page 1');
  });

  it('keeps a new folder until a file is in it', async () => {
    const { calls } = await open({
      [list]: [names('a.txt'), names(), names('new/me.txt')],
      'POST /storage/v1/object/photos/new/me.txt': { status: 201, body: stored('new/me.txt') },
    });

    click('New folder');
    fireEvent.change(screen.getByLabelText(/Folder name/), { target: { value: 'x/y' } });
    click('Create folder');
    expect(screen.getByRole('alert').textContent).toMatch(/has no slash/);
    fireEvent.change(screen.getByLabelText(/Folder name/), { target: { value: 'new' } });
    click('Create folder');
    await screen.findByText(/exists once a file is in it/);
    fireEvent.change(screen.getByLabelText(/Upload files/), {
      target: { files: [new File(['x'], 'me.txt')] },
    });

    await screen.findByRole('button', { name: 'me.txt' });
    expect(calls.find(({ method }) => method === 'POST')?.url.pathname).toBe(
      '/storage/v1/object/photos/new/me.txt',
    );
  });
});

describe('uploading files', () => {
  it('asks for each file that exists, and replaces only the confirmed ones', async () => {
    const exists = {
      status: 409,
      body: { error: 'already_exists', reason: 'object_exists', message: 'exists' },
    };
    const { calls } = await open({
      [list]: names('a.txt'),
      'POST /storage/v1/object/photos/a.txt': [exists, { status: 200, body: stored('a.txt') }],
      'POST /storage/v1/object/photos/b.txt': exists,
      'POST /storage/v1/object/photos/c.txt': { status: 201, body: stored('c.txt') },
    });
    const files = ['a.txt', 'b.txt', 'c.txt'].map((name) => new File([name], name));

    fireEvent.drop(screen.getByRole('region', { name: 'Bucket photos' }), {
      dataTransfer: { files, types: ['Files'] },
    });
    expect(await screen.findByText('Uploaded')).toBeDefined();
    click('Skip b.txt');
    click('Replace a.txt');

    await waitFor(() => {
      expect(screen.getAllByText('Uploaded')).toHaveLength(2);
    });
    const posts = calls.filter(({ method }) => method === 'POST');
    expect(posts.map(({ url, headers }) => [url.pathname.slice(-5), headers['X-Upsert']])).toEqual([
      ['a.txt', undefined],
      ['b.txt', undefined],
      ['c.txt', undefined],
      ['a.txt', 'true'],
    ]);
    expect(posts[3]?.rawBody).toBe(files[0]);
  });

  it('says why a file was refused and goes on with the next one', async () => {
    await open({
      [list]: names('a.txt'),
      'POST /storage/v1/object/photos/big.txt': {
        status: 413,
        body: { error: 'file_too_large', message: 'at most 1 MB' },
      },
      'POST /storage/v1/object/photos/c.txt': { status: 201, body: stored('c.txt') },
    });

    fireEvent.change(screen.getByLabelText(/Upload files/), {
      target: { files: [new File(['x'], 'big.txt'), new File(['x'], 'c.txt')] },
    });

    await screen.findByText('Uploaded');
    expect(screen.getByRole('alert').textContent).toBe('at most 1 MB');
  });
});

describe('selected files', () => {
  it('deletes them together, after a confirmation', async () => {
    const { calls } = await open({
      [list]: [names('a.txt', 'b.txt', 'd/x'), names('d/x')],
      'DELETE /storage/v1/object/photos': { body: [stored('a.txt'), stored('b.txt')] },
    });

    fireEvent.click(screen.getByLabelText('Select every file of the page'));
    click('Delete selected');
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(false);
    click('Confirm deletion of 2');

    await waitFor(() => {
      expect(rows()).toEqual(['d']);
    });
    expect(calls.find(({ method }) => method === 'DELETE')?.body).toEqual({
      names: ['a.txt', 'b.txt'],
    });
  });

  it('are forgotten with their deletion in another list', async () => {
    const { calls } = await open({ [list]: names('a.txt') });
    fireEvent.click(screen.getByLabelText('Select a.txt'));
    click('Delete selected');

    fireEvent.change(screen.getByLabelText('Search in names'), { target: { value: 'a' } });
    await screen.findByText('Page 1');

    expect(screen.queryByRole('group', { name: 'Selected files' })).toBeNull();
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(false);
  });

  it('downloads them one after the other, under their own names', async () => {
    const { saveFile } = await open({
      [list]: [names('d/a.txt', 'd/b.txt')],
      'GET /storage/v1/object/photos/d/a.txt': { file: 'A' },
      'GET /storage/v1/object/photos/d/b.txt': { file: 'B' },
    });
    click('Folder d');
    fireEvent.click(await screen.findByLabelText('Select a.txt'));
    fireEvent.click(screen.getByLabelText('Select b.txt'));

    click('Download selected');

    await waitFor(() => {
      expect(saveFile.mock.calls.map(([, name]) => name)).toEqual(['a.txt', 'b.txt']);
    });
  });
});
