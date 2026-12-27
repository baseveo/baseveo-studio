import { useState } from 'react';

import { errorMessage, type ApiClient, type UserUpdate } from '../api/client';
import type { User } from '../api/schemas';
import { CopyButton, type CopyText } from '../snippets/CopyButton';
import { SidePanel } from '../tables/SidePanel';
import { MetadataEditor } from './MetadataEditor';
import { UserBadges } from './UserBadges';
import { isBanned, moment, userName } from './userState';

/** The bans on offer. The service has no endless one: the last is a century. */
const bans = [
  { label: '1 hour', duration: '1h' },
  { label: '24 hours', duration: '24h' },
  { label: '7 days', duration: '168h' },
  { label: '30 days', duration: '720h' },
  { label: 'Permanent', duration: '876000h' },
] as const;

interface UserPanelProps {
  readonly client: ApiClient;
  readonly user: User;
  readonly onClose: () => void;
  /** The account changed: its new state, or null once deleted. */
  readonly onChange: (user: User | null) => void;
  readonly copyText?: CopyText | undefined;
}

/** One account: what is known of it, its metadata, and what an administrator can do. */
export function UserPanel({ client, user, onClose, onChange, copyText }: UserPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ban, setBan] = useState<string>(bans[1].duration);
  /** What waits for a confirmation: the deletion of the user, or of the factor of this ID. */
  const [pending, setPending] = useState<'user' | { readonly factor: string } | null>(null);
  const [soft, setSoft] = useState(false);

  /** Runs one action at a time, and says how it ended. */
  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(done);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  function update(change: UserUpdate, done: string) {
    return run(async () => {
      onChange(await client.updateUser(user.id, change));
    }, done);
  }

  async function removeFactor(id: string) {
    await run(async () => {
      await client.deleteFactor(user.id, id);
      setPending(null);
      onChange(await client.getUser(user.id));
    }, 'The second factor is removed.');
  }

  async function remove() {
    await run(async () => {
      await client.deleteUser(user.id, { soft });
      onChange(null);
    }, 'Deleted.');
  }

  const { email } = user;
  return (
    <SidePanel title={userName(user)} onClose={onClose}>
      <UserBadges user={user} />
      {error !== null && <p role="alert">{error}</p>}
      {notice !== null && <p role="status">{notice}</p>}

      <dl className="record">
        <div>
          <dt>ID</dt>
          <dd>
            {user.id} <CopyButton text={user.id} label="ID" copyText={copyText} />
          </dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{email ?? '—'}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{moment(user.created_at)}</dd>
        </div>
        <div>
          <dt>Last sign-in</dt>
          <dd>{moment(user.last_sign_in_at)}</dd>
        </div>
        <div>
          <dt>Email confirmed</dt>
          <dd>{moment(user.email_confirmed_at)}</dd>
        </div>
        {isBanned(user) && (
          <div>
            <dt>Banned until</dt>
            <dd>{moment(user.banned_until)}</dd>
          </div>
        )}
      </dl>

      {email !== null && (
        <fieldset>
          <legend>Email</legend>
          <div className="actions">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(
                  () => client.sendMagicLink(email),
                  `A sign-in link is on its way to ${email}.`,
                )
              }
            >
              Send magic link
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(
                  () => client.sendPasswordReset(email),
                  `A password reset link is on its way to ${email}.`,
                )
              }
            >
              Send password reset
            </button>
            {user.email_confirmed_at === null && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void update({ email_confirm: true }, 'The address is confirmed.')}
              >
                Confirm email
              </button>
            )}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend>Ban</legend>
        <p className="muted">
          A ban ends the sessions. The access tokens already issued work until they expire, 15
          minutes by default.
        </p>
        <div className="actions">
          <label>
            Duration
            <select
              value={ban}
              onChange={(event) => {
                setBan(event.target.value);
              }}
            >
              {bans.map(({ label, duration }) => (
                <option key={duration} value={duration}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void update({ ban_duration: ban }, 'The user is banned.')}
          >
            Ban user
          </button>
          {isBanned(user) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void update({ ban_duration: 'none' }, 'The ban is lifted.')}
            >
              Lift the ban
            </button>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend>Sign-in providers</legend>
        {user.identities.length === 0 ? (
          <p>None.</p>
        ) : (
          <ul>
            {user.identities.map((identity, index) => (
              // A provider can be there twice, with two of its accounts.
              <li key={index}>
                {identity.provider}{' '}
                <small className="muted">
                  since {moment(identity.created_at)}, last used {moment(identity.last_sign_in_at)}
                </small>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <fieldset>
        <legend>Second factors</legend>
        {user.factors.length === 0 && <p>None.</p>}
        {user.factors.map((factor) => {
          const name = factor.friendly_name === '' ? factor.factor_type : factor.friendly_name;
          return (
            <div key={factor.id} className="actions">
              <span>
                {name} <small className="muted">{`${factor.factor_type}, ${factor.status}`}</small>
              </span>
              {pending !== null && pending !== 'user' && pending.factor === factor.id ? (
                <>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() => void removeFactor(factor.id)}
                  >
                    Confirm removal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPending(null);
                    }}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() => {
                    setPending({ factor: factor.id });
                  }}
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
      </fieldset>

      <MetadataEditor
        key={`user ${JSON.stringify(user.user_metadata)}`}
        name="user_metadata"
        hint="Users can write it themselves: never decide access from it."
        metadata={user.user_metadata}
        disabled={busy}
        onSave={(changes) => void update({ user_metadata: changes }, 'user_metadata is saved.')}
      />
      <MetadataEditor
        key={`app ${JSON.stringify(user.app_metadata)}`}
        name="app_metadata"
        hint="Only administrators write it. The service keeps provider and providers."
        metadata={user.app_metadata}
        disabled={busy}
        onSave={(changes) => void update({ app_metadata: changes }, 'app_metadata is saved.')}
      />

      <details>
        <summary>Raw JSON</summary>
        <pre>{JSON.stringify(user, null, 2)}</pre>
      </details>

      <fieldset>
        <legend>Delete</legend>
        {pending === 'user' ? (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={soft}
                onChange={(event) => {
                  setSoft(event.target.checked);
                }}
              />
              Keep the row, without the address or metadata, for the tables that reference it
            </label>
            <div className="actions">
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                Confirm deletion
              </button>
              <button
                type="button"
                onClick={() => {
                  setPending(null);
                }}
              >
                Keep
              </button>
            </div>
          </>
        ) : (
          <div className="actions">
            <button
              type="button"
              onClick={() => {
                setPending('user');
              }}
            >
              Delete user
            </button>
          </div>
        )}
      </fieldset>
    </SidePanel>
  );
}
