import { fireEvent, render, screen, within } from '@testing-library/react';

import type { Policy } from '../api/schemas';
import { testClient } from '../test-support/client';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { column, todosTable } from '../test-support/tables';
import { BucketPolicies } from './BucketPolicies';

function policy(name: string, using: string): Policy {
  return {
    table: 'objects',
    name,
    command: 'SELECT',
    permissive: true,
    roles: ['authenticated'],
    using,
    with_check: null,
  };
}
const read = policy('read photos', "(bucket_id = 'photos'::text)");
const other = policy('read logos', "(bucket_id = 'logos'::text)");

const tables = {
  body: {
    tables: [
      { ...todosTable, name: 'objects', columns: [column('bucket_id'), column('owner', 'uuid')] },
    ],
  },
};
const ran = { body: { results: [] } };

function open(routes: Record<string, FakeResponse | FakeResponse[]> = {}, isPublic = false) {
  const fake = fakeFetch({
    'GET /meta/v1/schemas/storage/tables': tables,
    'GET /meta/v1/schemas/storage/policies': { body: { policies: [read, other] } },
    'POST /meta/v1/query': ran,
    ...routes,
  });
  render(
    <BucketPolicies
      client={testClient(fake.fetch)}
      bucket={{
        id: 'photos',
        public: isPublic,
        file_size_limit: null,
        allowed_mime_types: null,
        created_at: '2026-12-05T10:00:00Z',
      }}
    />,
  );
  return {
    sent: () =>
      fake.calls
        .filter(({ method }) => method === 'POST')
        .map(({ body }) => (body as { query: string }).query),
  };
}

describe('BucketPolicies', () => {
  it('lets only the policies of the bucket be changed, and shows the others', async () => {
    open();

    const own = (await screen.findByText('read photos')).closest('li') as HTMLElement;
    expect(within(own).getByRole('button', { name: 'Edit' })).toBeDefined();
    const others = screen.getByText('read logos').closest('li') as HTMLElement;
    expect(within(others).queryByRole('button')).toBeNull();
  });

  it('creates a policy from a template and reads the list again', async () => {
    const { sent } = open({
      'GET /meta/v1/schemas/storage/policies': [
        { body: { policies: [] } },
        { body: { policies: [read] } },
      ],
    });
    expect(await screen.findByText('No policy names this bucket.')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'New policy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Signed-in users read all' }));
    expect(screen.queryByText(/other buckets/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save policy' }));

    expect(await screen.findByText('read photos')).toBeDefined();
    expect(sent()).toEqual([expect.stringContaining("using (bucket_id = 'photos')")]);
  });

  it('deletes one policy after a confirmation', async () => {
    const { sent } = open();

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(sent()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));

    await screen.findByRole('button', { name: 'Delete' });
    expect(sent()).toEqual(['drop policy "read photos" on "storage"."objects";']);
  });

  it('warns that a condition reaches other buckets, and shows why a change was refused', async () => {
    open({
      'POST /meta/v1/query': {
        status: 403,
        body: { error: 'forbidden', message: 'must be owner of table objects' },
      },
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText(/USING/), { target: { value: 'true' } });
    expect(screen.getByText(/also applies to the files of other buckets/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Save policy' }));

    expect((await screen.findByRole('alert')).textContent).toBe('must be owner of table objects');
    expect(screen.getByLabelText(/USING/)).toHaveProperty('value', 'true');
  });

  it('says why the policies could not be read', async () => {
    open({
      'GET /meta/v1/schemas/storage/policies': {
        status: 503,
        body: { error: 'unavailable', message: 'try again later' },
      },
    });

    expect((await screen.findByRole('alert')).textContent).toBe('try again later');
  });

  it('tells a public URL from the right to list or write', async () => {
    open({}, true);

    expect(screen.getByText(/Listing and writing still need a policy/)).toBeDefined();
    await screen.findByText('read photos');
  });
});
