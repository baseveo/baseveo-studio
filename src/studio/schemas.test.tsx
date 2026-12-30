import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';

import type { Table } from '../api/schemas';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { column, todosTable } from '../test-support/tables';
import { Studio } from './Studio';

const items: Table = {
  ...todosTable,
  name: 'items',
  columns: [column('id', 'bigint', { nullable: false }), column('label')],
  estimated_rows: 120,
};
const samples: Table = { ...items, name: 'samples' };

/** What the meta service answers to the three statements of a private read. */
function answer(rows: (string | null)[][], truncated = false): FakeResponse {
  const nothing = { command: 'SET', columns: [], rows: [], truncated: false };
  const read = { command: `SELECT ${String(rows.length)}`, columns: [], rows, truncated };
  return { body: { results: [nothing, nothing, read] } };
}

const routes: Record<string, FakeResponse | FakeResponse[]> = {
  'GET /meta/v1/schemas': { body: { schemas: ['empty', 'public', 'research'] } },
  'GET /meta/v1/schemas/public/tables': { body: { tables: [items] } },
  'GET /meta/v1/schemas/research/tables': { body: { tables: [items, samples] } },
  'GET /meta/v1/schemas/empty/tables': { body: { tables: [] } },
  'GET /rest/v1/items': { body: [{ id: '1', label: 'public row' }] },
  'POST /meta/v1/query': answer([['1', 'research row']]),
};

/** Studio in a host that keeps the address in memory, under a base path, as the console does. */
function showStudio(path: string, overrides: typeof routes = {}) {
  const fake = fakeFetch({ ...routes, ...overrides });
  const visited = [path];
  const transport = { baseURL: 'http://127.0.0.1:54402', headers: () => ({}), fetch: fake.fetch };
  let go: (next: string) => void = () => undefined;
  function Host() {
    const [current, setCurrent] = useState(path);
    go = setCurrent;
    return (
      <Studio
        transport={transport}
        schema="public"
        location={{
          path: current,
          href: (to) => `/project/1${to}`,
          navigate: (to) => {
            visited.push(to);
            setCurrent(to);
          },
        }}
      />
    );
  }
  render(<Host />);
  return {
    fake,
    visited,
    go: (next: string) => {
      go(next);
    },
  };
}

const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Schema' });
const privateReads = (fake: ReturnType<typeof fakeFetch>) =>
  fake.calls.filter((call) => call.url.pathname === '/meta/v1/query');

describe('going from one schema to another', () => {
  it('opens the exposed schema, and says which ones the API does not expose', async () => {
    showStudio('/tables');

    expect(await screen.findByText('public row')).toBeDefined();
    await within(select()).findByRole('option', { name: 'research' });
    expect(select().value).toBe('public');
    expect(within(select()).getByRole('option', { name: 'public' })).toBeDefined();
    const hidden = within(select()).getByRole('group', { name: 'Not exposed, read only' });
    expect(within(hidden).getByRole('option', { name: 'research' })).toBeDefined();
    expect(within(hidden).queryByRole('option', { name: 'public' })).toBeNull();
    expect(screen.getByRole('button', { name: 'New table' })).toBeDefined();
  });

  it('shows the rows of the table of the same name, read only and without the rest service', async () => {
    const { fake, visited } = showStudio('/tables/public/items');
    await screen.findByText('public row');
    const before = fake.calls.filter((call) => call.url.pathname.startsWith('/rest/')).length;
    await within(select()).findByRole('option', { name: 'research' });

    fireEvent.change(select(), { target: { value: 'research' } });

    expect(screen.queryByText('public row')).toBeNull();
    expect(await screen.findByText('research row')).toBeDefined();
    expect(visited.at(-1)).toBe('/tables/research');
    for (const name of [/new table/i, /add row/i, /import/i, /structure/i, /edit/i, /delete/i]) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    fireEvent.doubleClick(screen.getByText('research row'));
    expect(screen.queryByLabelText('Value of label')).toBeNull();
    expect(fake.calls.filter((call) => call.url.pathname.startsWith('/rest/'))).toHaveLength(
      before,
    );
  });

  it('opens a direct address in a transaction that cannot write', async () => {
    const { fake } = showStudio('/tables/research/items?filter=label:eq:x&order=label.desc');

    await screen.findByText('research row');
    expect(privateReads(fake)[0]?.body).toEqual({
      statements: [
        { query: 'SET TRANSACTION READ ONLY', params: [] },
        { query: 'SET LOCAL row_security = off', params: [] },
        {
          query:
            'SELECT source."id", source."label" FROM "research"."items" AS source ' +
            'WHERE source."label" = $1 ORDER BY source."label" DESC, source."id" ASC ' +
            'LIMIT $2 OFFSET $3',
          params: ['x', '50', '0'],
        },
      ],
    });
  });

  it('reads the pages one at a time', async () => {
    const { fake, visited } = showStudio('/tables/research/items?rows=25', {
      'POST /meta/v1/query': [
        answer(Array.from({ length: 25 }, (_, index) => [String(index), `row ${String(index)}`])),
        answer([['25', 'last row']]),
      ],
    });
    await screen.findByText('row 24');
    expect(screen.getByText('Rows 1–25 of about 120')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('last row')).toBeDefined();
    expect(visited.at(-1)).toBe('/tables/research/items?rows=25&page=2');
    const body = privateReads(fake).at(-1)?.body as { statements: { params: string[] }[] };
    expect(body.statements.at(-1)?.params).toEqual(['25', '25']);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next' }).disabled).toBe(true);
  });

  it('says when the server cut the page, and leaves the next one open', async () => {
    showStudio('/tables/research/items', {
      'POST /meta/v1/query': answer([['1', 'research row']], true),
    });

    expect(await screen.findByText(/Only the first 1 rows of this page are shown/)).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Next' }).disabled).toBe(false);
  });

  it('drops the late rows of the schema that is left', async () => {
    let release: (value: unknown) => void = () => undefined;
    const late = new Promise((resolve) => {
      release = resolve;
    });
    const { go } = showStudio('/tables/research/items', {
      'POST /meta/v1/query': { after: late, ...(answer([['1', 'late row']]) as { body: unknown }) },
    });
    await screen.findByRole('region', { name: 'Table items' });

    go('/tables/public/items');
    await screen.findByText('public row');
    release(null);
    await late;
    await Promise.resolve();

    expect(screen.queryByText('late row')).toBeNull();
    expect(screen.getByText('public row')).toBeDefined();
  });

  it('drops the late tables of the schema that is left', async () => {
    let release: (value: unknown) => void = () => undefined;
    const late = new Promise((resolve) => {
      release = resolve;
    });
    const { go } = showStudio('/tables/research', {
      'GET /meta/v1/schemas/research/tables': { after: late, body: { tables: [samples] } },
    });
    await screen.findByText('Loading tables…');

    go('/tables/public');
    await screen.findByText('public row');
    release(null);
    await late;
    await Promise.resolve();

    expect(screen.queryByRole('button', { name: 'samples' })).toBeNull();
  });

  it('tells an empty table, a refusal, a missing table and a missing schema apart', async () => {
    const { go } = showStudio('/tables/research/items', {
      'POST /meta/v1/query': [
        answer([['1', 'research row']]),
        {
          status: 400,
          body: {
            error: 'query_failed',
            message: 'permission denied for table samples',
            reason: 'insufficient_privilege',
          },
        },
        answer([]),
      ],
      'GET /meta/v1/schemas/nowhere/tables': {
        status: 404,
        body: { error: 'not_found', message: 'Unknown schema.', reason: 'unknown_schema' },
      },
    });
    await screen.findByText('research row');

    go('/tables/research/samples');
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toContain('Access denied');
    expect(screen.queryByText('research row')).toBeNull();
    expect(screen.queryByText(/no rows/i)).toBeNull();

    go('/tables/research/items');
    expect(await screen.findByText('No rows.')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();

    go('/tables/research/gone');
    expect((await screen.findByRole('alert')).textContent).toBe(
      'There is no table gone in research.',
    );
    go('/tables/empty');
    expect(await screen.findByText('No tables yet.')).toBeDefined();
    expect(screen.queryByRole('alert')).toBeNull();

    go('/tables/nowhere/items');
    expect((await screen.findByRole('alert')).textContent).toBe('There is no schema nowhere.');
    expect(select().value).toBe('nowhere');
  });

  it('names the unknown column of an address, and sends nothing', async () => {
    const { fake } = showStudio('/tables/research/items?filter=secret:eq:1');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'There is no column secret in items.',
    );
    expect(privateReads(fake)).toHaveLength(0);
  });

  it('asks before losing edits, even for a table of the same name in another schema', async () => {
    const { go } = showStudio('/tables/public/items');
    fireEvent.doubleClick(await screen.findByText('public row'));
    fireEvent.change(screen.getByLabelText('Value of label'), { target: { value: 'edited' } });
    fireEvent.keyDown(screen.getByLabelText('Value of label'), { key: 'Enter' });

    go('/tables/research/items');

    const question = await screen.findByRole('alertdialog');
    expect(screen.getByText('edited')).toBeDefined();
    fireEvent.click(within(question).getByRole('button', { name: 'Stay' }));
    expect(screen.getByText('edited')).toBeDefined();
    expect(select().value).toBe('public');
  });

  it('opens the right table from the diagram of a schema', async () => {
    const { visited } = showStudio('/schema');
    await screen.findByRole('heading', { name: 'Schema public' });
    await within(select()).findByRole('option', { name: 'research' });

    fireEvent.change(select(), { target: { value: 'research' } });
    const link = within(await screen.findByRole('article', { name: 'Table samples' })).getByRole(
      'link',
    );
    expect(visited.at(-1)).toBe('/schema/research');
    expect(link.getAttribute('href')).toBe('/project/1/tables/research/samples');
    fireEvent.click(link);

    expect(await screen.findByText('research row')).toBeDefined();
    expect(visited.at(-1)).toBe('/tables/research/samples');
  });

  it('still shows the exposed schema when the others cannot be listed', async () => {
    showStudio('/tables', {
      'GET /meta/v1/schemas': { status: 503, body: { error: 'x', message: 'Try later.' } },
    });

    expect(await screen.findByText(/could not be listed: Try later/)).toBeDefined();
    await waitFor(() => {
      expect(screen.getByText('public row')).toBeDefined();
    });
  });
});
