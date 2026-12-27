import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { testClient } from '../test-support/client';
import { fakeFetch } from '../test-support/fakeFetch';
import { UsersPage } from './UsersPage';

const alice = { id: 'user-1', email: 'alice@example.com', created_at: '2026-12-05T10:00:00Z' };
const bob = { id: 'user-2', email: 'bob@example.com', created_at: '2026-12-05T11:00:00Z' };

async function showUsers(routes: Parameters<typeof fakeFetch>[0]) {
  const fake = fakeFetch({
    'GET /auth/v1/admin/users': { body: { users: [alice, bob], total: 2 } },
    ...routes,
  });
  render(<UsersPage client={testClient(fake.fetch)} />);
  await screen.findByText('alice@example.com');
  return fake;
}

describe('UsersPage', () => {
  it('lists the users with their total', async () => {
    await showUsers({});

    expect(screen.getByText('bob@example.com')).toBeDefined();
    expect(screen.getByText('2 users')).toBeDefined();
  });

  it('searches by email from the first page', async () => {
    const fake = await showUsers({});

    fireEvent.change(screen.getByLabelText(/Search by email/), {
      target: { value: 'ali' },
    });

    await screen.findByText('alice@example.com');
    const last = fake.calls.at(-1);
    expect(last?.url.searchParams.get('email')).toBe('ali');
    expect(last?.url.searchParams.get('page')).toBe('1');
  });

  it('creates a user with the typed email and password', async () => {
    const fake = await showUsers({ 'POST /auth/v1/admin/users': { status: 201, body: alice } });

    fireEvent.click(screen.getByRole('button', { name: 'New user' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'carol@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'correct horse battery staple' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    await screen.findByRole('button', { name: 'New user' });
    expect(fake.calls.find((call) => call.method === 'POST')?.body).toEqual({
      email: 'carol@example.com',
      password: 'correct horse battery staple',
    });
  });

  it('shows why a user could not be created', async () => {
    await showUsers({
      'POST /auth/v1/admin/users': {
        status: 409,
        body: { error: 'email_taken', message: 'email already registered' },
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'New user' }));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alice@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'correct horse battery staple' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));

    expect((await screen.findByRole('alert')).textContent).toBe('email already registered');
  });

  it('shows who is anonymous, not confirmed or banned, and filters the anonymous', async () => {
    const fake = await showUsers({
      'GET /auth/v1/admin/users': {
        body: {
          users: [
            {
              ...alice,
              email_confirmed_at: alice.created_at,
              last_sign_in_at: alice.created_at,
              banned_until: '2999-01-01T00:00:00Z',
            },
            { ...bob, banned_until: '2020-01-01T00:00:00Z' },
            { ...bob, id: 'user-3', email: null, is_anonymous: true },
          ],
          total: 3,
        },
      },
    });

    expect(
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell').at(-1)?.textContent),
    ).toEqual(['ConfirmedBanned', 'Not confirmed', 'Anonymous']);
    expect(screen.getByRole('button', { name: 'Anonymous user user-3' })).toBeDefined();

    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'true' } });
    await waitFor(() => {
      expect(fake.calls.at(-1)?.url.searchParams.get('anonymous')).toBe('true');
    });
    fireEvent.change(screen.getByLabelText('Show'), { target: { value: 'null' } });
    await waitFor(() => {
      expect(fake.calls.at(-1)?.url.searchParams.has('anonymous')).toBe(false);
    });
  });

  it('keeps the list of the last search when an older answer arrives late', async () => {
    let answerFirst: (value: unknown) => void = () => undefined;
    await showUsers({
      'GET /auth/v1/admin/users': [
        { body: { users: [alice, bob], total: 2 } },
        {
          after: new Promise((resolve) => (answerFirst = resolve)),
          body: { users: [bob], total: 1 },
        },
        { body: { users: [alice], total: 1 } },
      ],
    });
    const search = screen.getByLabelText(/Search by email/);

    fireEvent.change(search, { target: { value: 'b' } });
    fireEvent.change(search, { target: { value: 'ali' } });
    await screen.findByText('1 user');
    await act(async () => {
      answerFirst(undefined);
      await Promise.resolve();
    });

    expect(screen.getByRole('button', { name: 'alice@example.com' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'bob@example.com' })).toBeNull();
  });

  it('invites a user with metadata, and says that an address is taken', async () => {
    const fake = await showUsers({
      'POST /auth/v1/invite': [
        { status: 409, body: { error: 'email_taken', message: 'email already registered' } },
        { status: 201, body: bob },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Invite user' }));
    const form = within(screen.getByRole('form', { name: 'Invite user' }));
    fireEvent.change(form.getByLabelText('Email'), { target: { value: 'bob@example.com' } });
    const metadata = form.getByLabelText(/User metadata/);

    fireEvent.change(metadata, { target: { value: '{name}' } });
    fireEvent.click(form.getByRole('button', { name: 'Send invitation' }));
    expect((await form.findByRole('alert')).textContent).toContain('Not valid JSON');
    expect(fake.calls.some((call) => call.method === 'POST')).toBe(false);

    fireEvent.change(metadata, { target: { value: '{"name": "Bob"}' } });
    fireEvent.click(form.getByRole('button', { name: 'Send invitation' }));
    await form.findByText('This address already has an account.');

    fireEvent.click(form.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'Invite user' })).toBeNull();
    });
    expect(fake.calls.filter((call) => call.method === 'POST').at(-1)?.body).toEqual({
      email: 'bob@example.com',
      data: { name: 'Bob' },
    });
    expect(fake.calls.at(-1)?.method).toBe('GET');
  });

  it('goes back to the last page when the only account of a page is deleted', async () => {
    const fake = await showUsers({
      'GET /auth/v1/admin/users': [
        { body: { users: [alice, bob], total: 51 } },
        { body: { users: [bob], total: 51 } },
        { body: { users: [], total: 50 } },
        { body: { users: [alice], total: 50 } },
      ],
      'DELETE /auth/v1/admin/users/user-2': { status: 204 },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByText('Page 2 of 2');
    await waitFor(() => {
      expect(screen.queryByText('alice@example.com')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'bob@example.com' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete user' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm deletion' }));

    await screen.findByText('Page 1 of 1');
    expect(fake.calls.at(-1)?.url.searchParams.get('page')).toBe('1');
  });
});
