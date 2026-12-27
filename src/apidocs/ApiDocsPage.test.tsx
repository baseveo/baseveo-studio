import { fireEvent, render, screen, within } from '@testing-library/react';

import { apiDescription, documentedTodos, orderLines } from '../test-support/apiDescription';
import { testClient } from '../test-support/client';
import { fakeFetch } from '../test-support/fakeFetch';
import { ApiDocsPage } from './ApiDocsPage';

type Props = Parameters<typeof ApiDocsPage>[0];

function props(page: Pick<Props['page'], 'kind' | 'name'>, routes = {}): Props {
  const fake = fakeFetch({
    'GET /rest/v1': { body: apiDescription },
    'GET /meta/v1/schemas/public/tables': { body: { tables: [documentedTodos, orderLines] } },
    ...routes,
  });
  return {
    client: testClient(fake.fetch),
    schema: 'public',
    connection: {
      apiURL: 'https://api.example.com',
      anonKey: 'anon-key',
      database: { host: null, port: null },
    },
    location: { path: '/api-docs', href: (path) => `/base${path}`, navigate: vi.fn() },
    page: { screen: 'api-docs', ...page },
  };
}

function code(title: string) {
  return within(screen.getByRole('figure', { name: title })).getByText(/./, { selector: 'pre' })
    .textContent;
}

afterEach(() => {
  sessionStorage.clear();
});

describe('ApiDocsPage', () => {
  it('lists the guides, then the tables and functions of the API', async () => {
    const given = props({ kind: 'guide', name: 'introduction' });
    render(<ApiDocsPage {...given} />);

    const todos = await screen.findByRole('link', { name: 'todos' });
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Introduction',
      'Auth',
      'Storage',
      'Realtime',
      "Bob's lines",
      'todos',
      'add_todo',
      'import',
    ]);
    expect(todos.getAttribute('href')).toBe('/base/api-docs/tables/todos');
    fireEvent.click(todos);
    expect(given.location.navigate).toHaveBeenCalledWith('/api-docs/tables/todos');
  });

  it('describes a table: its comment, its rules and its columns', async () => {
    render(<ApiDocsPage {...props({ kind: 'tables', name: 'todos' })} />);

    expect(await screen.findByText('What is left to do.')).toBeDefined();
    expect(screen.getByText('RLS on')).toBeDefined();
    const title = screen.getByRole('row', { name: /^title/ });
    expect(
      within(title)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['title', 'text', 'string', 'no', '', 'Shown in the list.']);
  });

  it('describes a function: its arguments and what it returns', async () => {
    render(<ApiDocsPage {...props({ kind: 'functions', name: 'add_todo' })} />);

    expect(await screen.findByText('Returns string (digits).')).toBeDefined();
    expect(
      screen.getByRole('row', { name: 'urgent boolean optional, it has a default' }),
    ).toBeDefined();
  });

  it('keeps the language of the samples from one page to the next', async () => {
    const first = render(<ApiDocsPage {...props({ kind: 'tables', name: 'todos' })} />);
    await screen.findByRole('figure', { name: 'Read rows' });
    expect(code('Read rows')).toContain("baseveo.from('todos')");
    fireEvent.click(screen.getByRole('button', { name: 'curl' }));
    expect(code('Read rows')).toContain('https://api.example.com/rest/v1/todos?id=eq.1&limit=10');
    first.unmount();

    render(<ApiDocsPage {...props({ kind: 'guide', name: 'auth' })} />);
    expect(code('Sign in')).toContain('/auth/v1/token?grant_type=password');
    await screen.findByRole('link', { name: 'todos' });
  });

  it('copies a sample', async () => {
    const copyText = vi.fn(() => Promise.resolve());
    render(<ApiDocsPage {...props({ kind: 'functions', name: 'add_todo' })} copyText={copyText} />);

    const sample = await screen.findByRole('figure', { name: 'Call the function' });
    fireEvent.click(within(sample).getByRole('button'));
    expect(copyText).toHaveBeenCalledWith(
      "const { data, error } = await baseveo.rpc('add_todo', { title: 'text' });",
    );
    await within(sample).findByText('Copied');
  });

  it('reads the API again on each page, so that a new table appears', async () => {
    const given = props(
      { kind: 'guide', name: 'introduction' },
      { 'GET /rest/v1': [{ body: { ...apiDescription, paths: {} } }, { body: apiDescription }] },
    );
    const { rerender } = render(<ApiDocsPage {...given} />);
    await screen.findAllByText('None in public.');
    expect(screen.queryByRole('link', { name: 'todos' })).toBeNull();

    rerender(<ApiDocsPage {...given} page={{ screen: 'api-docs', kind: 'guide', name: 'auth' }} />);
    expect(await screen.findByRole('link', { name: 'todos' })).toBeDefined();
  });

  it('says that a table is not served, and shows a failure', async () => {
    const missing = render(<ApiDocsPage {...props({ kind: 'tables', name: 'nothing' })} />);
    expect((await screen.findByRole('alert')).textContent).toContain('does not serve nothing');
    missing.unmount();

    render(
      <ApiDocsPage
        {...props(
          { kind: 'tables', name: 'todos' },
          {
            'GET /rest/v1': { status: 503, body: { error: 'unavailable', message: 'Try later' } },
          },
        )}
      />,
    );
    expect((await screen.findByRole('alert')).textContent).toContain('Try later');
  });
});
