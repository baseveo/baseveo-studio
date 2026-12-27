import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import type { Bucket, StoredObject } from '../api/schemas';
import { testClient } from '../test-support/client';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { FilePanel } from './FilePanel';

function stored(contentType: string, size = 5): StoredObject {
  return {
    bucket: 'photos',
    name: 'team/été.bin',
    size,
    content_type: contentType,
    created_at: '2026-12-05T10:00:00Z',
    updated_at: '2026-12-05T10:00:00Z',
  };
}
const zip = stored('application/zip');
const path = `photos/team/${encodeURIComponent('été.bin')}`;

function open(
  routes: Record<string, FakeResponse>,
  { file = zip, bucket = {} }: { file?: StoredObject; bucket?: Partial<Bucket> } = {},
) {
  const fake = fakeFetch({
    [`GET /storage/v1/info/${path}`]: {
      body: { ...file, cache_control: 'max-age=60', user_metadata: { album: 7 } },
    },
    ...routes,
  });
  const onChange = vi.fn<(file: StoredObject | null) => void>();
  const copyText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const view = render(
    <FilePanel
      client={testClient(fake.fetch)}
      bucket={{
        id: 'photos',
        public: false,
        file_size_limit: null,
        allowed_mime_types: null,
        created_at: '2026-12-05T10:00:00Z',
        ...bucket,
      }}
      file={file}
      apiURL="https://api.example.com"
      onDownload={() => Promise.resolve()}
      onChange={onChange}
      onClose={() => undefined}
      copyText={copyText}
    />,
  );
  return { ...fake, ...view, onChange, copyText };
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole('button', { name }));
}

const revoke = vi.fn<(url: string) => void>();

beforeEach(() => {
  // jsdom has no object URLs.
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = revoke;
});

describe('FilePanel', () => {
  it('shows the details that the list does not have', async () => {
    open({});

    expect(await screen.findByText('max-age=60')).toBeDefined();
    expect(screen.getByText('{"album":7}')).toBeDefined();
  });

  it.each(['Move', 'Copy'])('%ss the file to another path', async (action) => {
    const moved = { ...zip, name: 'other/x.bin' };
    const { calls, onChange } = open({
      [`POST /storage/v1/${action.toLowerCase()}`]: { body: moved },
    });
    expect(screen.getByRole('button', { name: action })).toHaveProperty('disabled', true);

    fireEvent.change(screen.getByLabelText('Path in the bucket'), {
      target: { value: 'other/x.bin' },
    });
    click(action);

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(moved);
    });
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
      bucket: 'photos',
      from: 'team/été.bin',
      to: 'other/x.bin',
    });
  });

  it('says why a move was refused and keeps the file', async () => {
    const { onChange } = open({
      'POST /storage/v1/move': {
        status: 409,
        body: { error: 'already_exists', message: 'a file is there' },
      },
    });
    fireEvent.change(screen.getByLabelText('Path in the bucket'), { target: { value: 'b' } });
    click('Move');

    expect((await screen.findByRole('alert')).textContent).toBe('a file is there');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('deletes after a confirmation', async () => {
    const { calls, onChange } = open({ [`DELETE /storage/v1/object/${path}`]: { status: 204 } });

    click('Delete');
    expect(calls.some(({ method }) => method === 'DELETE')).toBe(false);
    click('Confirm deletion');

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(null);
    });
  });
});

describe('links to a file', () => {
  it('creates and copies a signed URL', async () => {
    const { calls, copyText } = open({
      [`POST /storage/v1/sign/${path}`]: { body: { signed_url: `/sign/${path}?token=t` } },
    });
    expect(screen.queryByRole('button', { name: /public URL/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Signed URL for'), { target: { value: '86400' } });
    click('Create signed URL');
    const url = `https://api.example.com/storage/v1/sign/${path}?token=t`;
    expect(await screen.findByText(url)).toBeDefined();
    click('Copy signed URL');

    await waitFor(() => {
      expect(copyText).toHaveBeenCalledWith(url);
    });
    expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({ expires_in: 86400 });
  });

  it.each(['604801', '0', '1.5', ''])('refuses %j seconds before asking', (seconds) => {
    const { calls } = open({});

    fireEvent.change(screen.getByLabelText('Signed URL for'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Seconds'), { target: { value: seconds } });
    click('Create signed URL');

    expect(screen.getByRole('alert').textContent).toMatch(/up to 604800/);
    expect(calls.some(({ method }) => method === 'POST')).toBe(false);
  });

  it('copies the public URL in a public bucket', async () => {
    const { copyText } = open({}, { bucket: { public: true } });

    click('Copy public URL');

    await waitFor(() => {
      expect(copyText).toHaveBeenCalledWith(`https://api.example.com/storage/v1/public/${path}`);
    });
  });
});

describe('preview', () => {
  it('shows an image, and frees it when the panel closes', async () => {
    const { calls, unmount } = open(
      { [`GET /storage/v1/object/${path}`]: { file: 'png' } },
      { file: stored('image/png') },
    );

    expect((await screen.findByAltText('Preview of été.bin')).getAttribute('src')).toBe(
      'blob:preview',
    );
    expect(calls.some(({ url }) => /\/(sign|public)\//.test(url.pathname))).toBe(false);
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:preview');
  });

  it('shows a PDF in a frame that has no right at all', async () => {
    open(
      { [`GET /storage/v1/object/${path}`]: { file: '%PDF' } },
      { file: stored('application/pdf') },
    );

    const frame = await screen.findByTitle('Preview of été.bin');
    expect(frame.getAttribute('sandbox')).toBe('');
  });

  it('shows the source of an HTML file', async () => {
    open(
      { [`GET /storage/v1/object/${path}`]: { file: '<script>alert(1)</script>' } },
      { file: stored('text/html; charset=utf-8') },
    );

    const preview = await screen.findByLabelText('Preview');
    expect(preview.textContent).toBe('<script>alert(1)</script>');
    expect(within(preview).queryByText('script')).toBeNull();
  });

  it.each([
    ['a text over 1 MB', stored('text/plain', 1024 * 1024 + 1)],
    ['another type', zip],
  ])('reads nothing for %s', async (_kind, file) => {
    const { calls } = open({}, { file });

    await screen.findByText('max-age=60');
    expect(calls.map(({ url }) => url.pathname)).toEqual([`/storage/v1/info/${path}`]);
  });
});
