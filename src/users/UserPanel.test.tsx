import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { userSchema } from '../api/schemas';
import { testClient } from '../test-support/client';
import { fakeFetch } from '../test-support/fakeFetch';
import { UserPanel } from './UserPanel';

const alice = {
  id: 'user-1',
  email: 'alice@example.com',
  created_at: '2026-12-05T10:00:00Z',
  user_metadata: { name: 'Alice', theme: 'dark' },
  app_metadata: { provider: 'email', providers: ['email'], plan: 'free' },
  factors: [
    {
      id: 'factor-1',
      friendly_name: 'Phone',
      factor_type: 'totp',
      status: 'verified',
      created_at: '2026-12-06T10:00:00Z',
    },
  ],
};
const path = '/auth/v1/admin/users/user-1';

function showUser(routes: Parameters<typeof fakeFetch>[0] = {}, changes: object = {}) {
  const fake = fakeFetch({ [`PUT ${path}`]: { body: alice }, ...routes });
  const onChange = vi.fn();
  const copyText = vi.fn(() => Promise.resolve());
  render(
    <UserPanel
      client={testClient(fake.fetch)}
      user={userSchema.parse({ ...alice, ...changes })}
      onClose={vi.fn()}
      onChange={onChange}
      copyText={copyText}
    />,
  );
  return { fake, onChange, copyText };
}

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

describe('UserPanel', () => {
  it('copies the ID, and shows the whole account as JSON', async () => {
    const { copyText } = showUser({}, { new_email: 'next@example.com' });

    press('Copy ID');
    expect(copyText).toHaveBeenCalledWith('user-1');
    await screen.findByText('Copied');
    expect(screen.getByText(/"new_email": "next@example.com"/)).toBeDefined();
  });

  it.each([
    ['Send magic link', '/auth/v1/otp', { email: 'alice@example.com', create_user: false }],
    ['Send password reset', '/auth/v1/recover', { email: 'alice@example.com' }],
  ])('%s', async (button, route, body) => {
    const { fake } = showUser({ [`POST ${route}`]: { status: 202, body: {} } });

    press(button);

    await screen.findByText(/on its way to alice@example.com/);
    expect(fake.calls).toHaveLength(1);
    expect(fake.calls[0]?.body).toEqual(body);
  });

  it('says why an email was not sent', async () => {
    showUser({
      'POST /auth/v1/otp': {
        status: 503,
        body: { error: 'email_disabled', message: 'this server sends no email' },
      },
    });

    press('Send magic link');

    expect((await screen.findByRole('alert')).textContent).toContain('this server sends no email');
  });

  it('confirms an address that is not', async () => {
    const { fake, onChange } = showUser();

    press('Confirm email');

    await screen.findByText('The address is confirmed.');
    expect(fake.calls[0]?.body).toEqual({ email_confirm: true });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'user-1' }));
  });

  it('bans for the chosen time, and lifts a ban', async () => {
    const { fake } = showUser({}, { banned_until: '2999-01-01T00:00:00Z' });

    fireEvent.change(screen.getByLabelText('Duration'), { target: { value: '876000h' } });
    press('Ban user');
    await screen.findByText('The user is banned.');
    press('Lift the ban');
    await screen.findByText('The ban is lifted.');

    expect(fake.calls.map((call) => call.body)).toEqual([
      { ban_duration: '876000h' },
      { ban_duration: 'none' },
    ]);
  });

  it('offers no lift to a user whose ban has ended', () => {
    showUser({}, { banned_until: '2020-01-01T00:00:00Z' });

    expect(screen.queryByRole('button', { name: 'Lift the ban' })).toBeNull();
  });

  it('removes a second factor once confirmed, then reads the account again', async () => {
    const { fake, onChange } = showUser({
      [`DELETE ${path}/factors/factor-1`]: { status: 204 },
      [`GET ${path}`]: { body: { ...alice, factors: [] } },
    });

    press('Remove Phone');
    expect(fake.calls).toHaveLength(0);
    press('Confirm removal');

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ factors: [] }));
    });
  });

  it('sends the metadata keys that changed, and those removed as null', async () => {
    const { fake } = showUser();

    fireEvent.change(screen.getByLabelText('user_metadata'), {
      target: { value: '{"name": "Alice B."}' },
    });
    press('Save user_metadata');

    await screen.findByText('user_metadata is saved.');
    expect(fake.calls[0]?.body).toEqual({ user_metadata: { name: 'Alice B.', theme: null } });
  });

  it('refuses invalid JSON before sending, and shows what the service refuses', async () => {
    const { fake } = showUser({
      [`PUT ${path}`]: {
        status: 400,
        body: {
          error: 'invalid_request',
          reason: 'metadata_too_large',
          message: 'app_metadata is limited to 4096 bytes',
        },
      },
    });
    const editor = screen.getByLabelText('app_metadata');

    fireEvent.change(editor, { target: { value: '{"plan": }' } });
    press('Save app_metadata');
    expect(screen.getByRole('alert').textContent).toContain('Not valid JSON');
    expect(fake.calls).toHaveLength(0);

    fireEvent.change(editor, {
      target: { value: JSON.stringify({ ...alice.app_metadata, plan: 'pro' }) },
    });
    press('Save app_metadata');
    expect((await screen.findByRole('alert')).textContent).toContain('limited to 4096 bytes');
    expect(fake.calls[0]?.body).toEqual({ app_metadata: { plan: 'pro' } });
  });

  it.each([
    [false, ''],
    [true, 'true'],
  ])('deletes once confirmed, keeping the row: %s', async (soft, sent) => {
    const { fake, onChange } = showUser({ [`DELETE ${path}`]: { status: 204 } });

    press('Delete user');
    expect(fake.calls).toHaveLength(0);
    if (soft) {
      fireEvent.click(screen.getByLabelText(/Keep the row/));
    }
    press('Confirm deletion');

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith(null);
    });
    expect(fake.calls[0]?.url.searchParams.get('soft') ?? '').toBe(sent);
  });

  it('offers no email to an anonymous user', () => {
    showUser({}, { email: null, is_anonymous: true });

    expect(within(screen.getByRole('dialog')).queryByText('Send magic link')).toBeNull();
  });
});
