import { fireEvent, render, screen, within } from '@testing-library/react';

import { testClient } from '../test-support/client';
import { fakeFetch } from '../test-support/fakeFetch';
import { todosTable } from '../test-support/tables';
import { unknownConnection, type ProjectConnection } from './connection';
import { HomePage } from './HomePage';

const connection: ProjectConnection = {
  apiURL: 'https://api.example.com',
  anonKey: 'anon-key-of-the-project',
  database: { host: '127.0.0.1', port: 54401 },
};

function showHome(
  props: Partial<Parameters<typeof HomePage>[0]> = {},
  routes: Parameters<typeof fakeFetch>[0] = {},
) {
  const fake = fakeFetch({
    'GET /meta/v1/schemas/public/tables': {
      body: { tables: [{ ...todosTable, name: "bob's list" }, todosTable] },
    },
    'GET /auth/v1/admin/users': { body: { users: [], total: 1234 } },
    ...routes,
  });
  const navigate = vi.fn();
  render(
    <HomePage
      client={testClient(fake.fetch)}
      schema="public"
      connection={connection}
      location={{ path: '/', href: (path) => `/base${path}`, navigate }}
      {...props}
    />,
  );
  return { navigate };
}

function code(title: string) {
  return within(screen.getByRole('figure', { name: title })).getByText(/./, { selector: 'pre' })
    .textContent;
}

describe('HomePage', () => {
  it('shows the values of the project and requests that use them', async () => {
    showHome();

    await screen.findByText('2 tables');
    expect(screen.getByText('https://api.example.com')).toBeDefined();
    expect(screen.getByText('anon-key-of-the-project')).toBeDefined();
    expect(
      screen.getByText('postgres://baseveo_api:[YOUR-PASSWORD]@127.0.0.1:54401/baseveo'),
    ).toBeDefined();
    expect(code('First query')).toContain("url: 'https://api.example.com'");
    expect(code('First query')).toContain("apiKey: 'anon-key-of-the-project'");
    expect(code('First query')).toContain("from('bob\\'s list')");
    expect(code('curl')).toBe(
      "curl 'https://api.example.com/rest/v1/bob'\\''s%20list?limit=10' \\\n" +
        `  -H 'apikey: ${connection.anonKey ?? ''}'`,
    );
  });

  it('names the variable of each value that is not configured, and guesses none', async () => {
    showHome({ connection: unknownConnection });

    await screen.findByText('2 tables');
    expect(
      screen.getAllByText(/^Not configured/).map((paragraph) => paragraph.textContent),
    ).toEqual([
      'Not configured: set STUDIO_PUBLIC_API_URL on Studio’s container.',
      'Not configured: set ANON_KEY on Studio’s container.',
      'Not configured: set STUDIO_DATABASE_HOST and STUDIO_DATABASE_PORT on Studio’s container.',
    ]);
    expect(code('curl')).toContain('https://YOUR-API-URL/rest/v1/');
  });

  it('copies a value, and says when the clipboard is not available', async () => {
    const copyText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
    showHome({ copyText });

    fireEvent.click(screen.getByRole('button', { name: 'Copy anon key' }));
    expect(await screen.findByText('Copied')).toBeDefined();
    expect(copyText).toHaveBeenCalledWith('anon-key-of-the-project');

    fireEvent.click(screen.getByRole('button', { name: 'Copy API URL' }));
    expect(await screen.findByText(/clipboard is not available/)).toBeDefined();
  });

  it('opens the screens, with how many tables and users there are', async () => {
    const { navigate } = showHome();

    expect(await screen.findByText('1,234 users')).toBeDefined();
    const link = screen.getByRole('link', { name: 'Users' });
    expect(link.getAttribute('href')).toBe('/base/users');
    fireEvent.click(link);
    expect(navigate).toHaveBeenCalledWith('/users');
  });

  it('still shows how to connect when a count fails', async () => {
    showHome(
      {},
      {
        'GET /auth/v1/admin/users': {
          status: 502,
          body: { error: 'service_unavailable', message: 'Auth is down.' },
        },
      },
    );

    expect((await screen.findByRole('alert')).textContent).toBe('Auth is down.');
    expect(screen.getByText('https://api.example.com')).toBeDefined();
    expect(await screen.findByText('2 tables')).toBeDefined();
  });
});
