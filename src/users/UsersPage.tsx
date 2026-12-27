import { useCallback, useEffect, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { User, UsersPage as Page } from '../api/schemas';
import type { CopyText } from '../snippets/CopyButton';
import { InviteUserForm } from './InviteUserForm';
import { NewUserForm } from './NewUserForm';
import { UserBadges } from './UserBadges';
import { UserPanel } from './UserPanel';
import { moment, userName } from './userState';

/** Users per page of the list. */
export const usersPerPage = 50;

interface UsersPageProps {
  readonly client: ApiClient;
  /** Copies text to the clipboard; replaced in tests. */
  readonly copyText?: CopyText;
}

/** Accounts of the project: find, create, invite, change and delete them. */
export function UsersPage({ client, copyText }: UsersPageProps) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [anonymous, setAnonymous] = useState<boolean | null>(null);
  const [found, setFound] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<'create' | 'invite' | null>(null);
  const [selected, setSelected] = useState<User | null>(null);
  /** Changes when the accounts do, to read the list again. */
  const [version, setVersion] = useState(0);

  useEffect(() => {
    // An answer that arrives after a newer request must not replace the newer list.
    let current = true;
    client.listUsers({ page, perPage: usersPerPage, email: search, anonymous }).then(
      (answer) => {
        if (!current) {
          return;
        }
        setError(null);
        const lastPage = Math.max(1, Math.ceil(answer.total / usersPerPage));
        if (page > lastPage) {
          // The last account of the last page was deleted.
          setPage(lastPage);
        } else {
          setFound(answer);
        }
      },
      (caught: unknown) => {
        if (current) {
          setError(errorMessage(caught));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [client, page, search, anonymous, version]);

  function reload() {
    setVersion((previous) => previous + 1);
  }

  async function create(email: string, password: string): Promise<string | null> {
    try {
      await client.createUser(email, password);
    } catch (caught) {
      return errorMessage(caught);
    }
    setForm(null);
    reload();
    return null;
  }

  const closePanel = useCallback(() => {
    setSelected(null);
  }, []);

  const pageCount = found === null ? 1 : Math.max(1, Math.ceil(found.total / usersPerPage));

  return (
    <section aria-label="Users">
      <header className="table-header">
        <h2>Users</h2>
        <label>
          Search by email{' '}
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Show{' '}
          <select
            value={String(anonymous)}
            onChange={(event) => {
              setAnonymous(event.target.value === 'null' ? null : event.target.value === 'true');
              setPage(1);
            }}
          >
            <option value="null">All</option>
            <option value="true">Anonymous</option>
            <option value="false">Not anonymous</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            setForm('invite');
          }}
        >
          Invite user
        </button>
        <button
          type="button"
          onClick={() => {
            setForm('create');
          }}
        >
          New user
        </button>
      </header>

      {form === 'create' && (
        <NewUserForm
          onCreate={create}
          onCancel={() => {
            setForm(null);
          }}
        />
      )}
      {form === 'invite' && (
        <InviteUserForm
          client={client}
          onInvited={() => {
            setForm(null);
            reload();
          }}
          onCancel={() => {
            setForm(null);
          }}
        />
      )}

      {error !== null && <p role="alert">{error}</p>}

      {found === null ? (
        error === null && <p>Loading users…</p>
      ) : (
        <>
          <p>
            {found.total} user{found.total === 1 ? '' : 's'}
          </p>
          <div className="grid">
            <table>
              <thead>
                <tr>
                  <th scope="col">User</th>
                  <th scope="col">Created</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {found.users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          setSelected(user);
                        }}
                      >
                        {userName(user)}
                      </button>
                    </td>
                    <td>{moment(user.created_at)}</td>
                    <td>{moment(user.last_sign_in_at)}</td>
                    <td>
                      <UserBadges user={user} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="pages" aria-label="User pages">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
              }}
            >
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => {
                setPage(page + 1);
              }}
            >
              Next
            </button>
          </nav>
        </>
      )}

      {selected !== null && (
        <UserPanel
          key={selected.id}
          client={client}
          user={selected}
          copyText={copyText}
          onClose={closePanel}
          onChange={(changed) => {
            setSelected(changed);
            reload();
          }}
        />
      )}
    </section>
  );
}
