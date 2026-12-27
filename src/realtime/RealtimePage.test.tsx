import { fireEvent, render, screen } from '@testing-library/react';

import type { Policy } from '../api/schemas';
import { testClient } from '../test-support/client';
import { fakeFetch, type FakeResponse } from '../test-support/fakeFetch';
import { column, todosTable } from '../test-support/tables';
import { RealtimePage } from './RealtimePage';

const lobby: Policy = {
  table: 'messages',
  name: 'lobby',
  command: 'SELECT',
  permissive: true,
  roles: ['authenticated'],
  using: "(topic = 'lobby'::text)",
  with_check: null,
};
const members = {
  ...todosTable,
  name: 'project_members',
  columns: [column('project_id', 'bigint'), column('user_id', 'uuid')],
};

function open(routes: Record<string, FakeResponse | FakeResponse[]> = {}) {
  const fake = fakeFetch({
    'GET /meta/v1/schemas/public/tables': { body: { tables: [todosTable, members] } },
    'GET /meta/v1/schemas/realtime/tables': {
      body: { tables: [{ ...todosTable, name: 'messages', columns: [column('topic')] }] },
    },
    'GET /meta/v1/schemas/realtime/policies': { body: { policies: [lobby] } },
    'POST /meta/v1/query': { body: { results: [] } },
    ...routes,
  });
  render(<RealtimePage client={testClient(fake.fetch)} schema="public" />);
  return {
    sent: () =>
      fake.calls
        .filter(({ method }) => method === 'POST')
        .map(({ body }) => (body as { query: string }).query),
  };
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('RealtimePage', () => {
  it('shows the policies there are and when a change applies', async () => {
    open();

    expect(await screen.findByText('lobby')).toBeDefined();
    expect(screen.getByText(/applies to the next join/)).toBeDefined();
  });

  it('adds a policy for the members of a table, and leaves the others alone', async () => {
    const { sent } = open();
    await screen.findByText('lobby');

    click('New policy');
    fireEvent.change(screen.getByLabelText('Who'), { target: { value: 'members' } });
    fireEvent.change(screen.getByLabelText('Start of the topic'), {
      target: { value: 'project:' },
    });
    expect(screen.getByLabelText('End of the topic')).toHaveProperty('value', 'project_id');
    expect(screen.getByLabelText('User ID')).toHaveProperty('value', 'user_id');
    click('Send broadcasts');
    click('Save policy');

    await screen.findByRole('button', { name: 'New policy' });
    await vi.waitFor(() => {
      expect(sent()).toHaveLength(1);
    });
    expect(sent()[0]).toMatch(/^create policy "send broadcasts: project_members of project:"/);
    expect(sent()[0]).toContain('"public"."project_members" as member');
    expect(sent()[0]).not.toContain('drop policy');
    await vi.waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Save policy' })).toBeNull();
    });
  });

  it('works without the tables of the schema, except for members', async () => {
    open({
      'GET /meta/v1/schemas/public/tables': {
        status: 503,
        body: { error: 'unavailable', message: 'later' },
      },
    });
    await screen.findByText('lobby');

    click('New policy');

    expect(screen.getByRole('option', { name: 'The members that a table lists' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
