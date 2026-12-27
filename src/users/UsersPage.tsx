import { useCallback, useEffect, useState } from 'react';

import {
  defaultUserOrder,
  errorMessage,
  type ApiClient,
  type UserOrder,
  type UserSearch,
} from '../api/client';
import type { User, UsersPage as Page } from '../api/schemas';
import type { CopyText } from '../snippets/CopyButton';
import { InviteUserForm } from './InviteUserForm';
import { NewUserForm } from './NewUserForm';
import { UserBadges } from './UserBadges';
import { UserPanel } from './UserPanel';
import { UserSortHeader } from './UserSortHeader';
import { moment, signInMethods, userName } from './userState';

/** Users per page of the list. */
export const usersPerPage = 50;

type Filters = Pick<UserSearch, 'email' | 'anonymous' | 'banned' | 'provider'>;

const noFilters: Filters = { email: '', anonymous: null, banned: null, provider: '' };

interface UsersPageProps {
  readonly client: ApiClient;
  /** Copies text to the clipboard; replaced in tests. */
  readonly copyText?: CopyText;
}

/** Accounts of the project: find, create, invite, change and delete them. */
export function UsersPage({ client, copyText }: UsersPageProps) {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(noFilters);
  const [order, setOrder] = useState(defaultUserOrder);
  const [providers, setProviders] = useState<readonly string[]>([]);
  const [found, setFound] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<'create' | 'invite' | null>(null);
  const [selected, setSelected] = useState<User | null>(null);
  /** Changes when the accounts do, to read the list again. */
  const [version, setVersion] = useState(0);

  useEffect(() => {
    // An answer that arrives after a newer request must not replace the newer list.
    let current = true;
    client.listUsers({ page, perPage: usersPerPage, order, ...filters }).then(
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
  }, [client, page, filters, order, version]);

  useEffect(() => {
    let current = true;
    client.listAuthProviders().then(
      (names) => {
        if (current) {
          setProviders(names);
        }
      },
      () => {
        // The list works without them: the filter then only offers email.
      },
    );
    return () => {
      current = false;
    };
  }, [client]);

  const filtered =
    filters.email !== '' ||
    filters.anonymous !== null ||
    filters.banned !== null ||
    filters.provider !== '';

  /** Another selection starts from its first page: the one on screen may not exist in it. */
  function filter(change: Partial<Filters>) {
    setFilters({ ...filters, ...change });
    setPage(1);
  }

  function sort(next: UserOrder) {
    setOrder(next);
    setPage(1);
  }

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

  /** Opens the panel on the account as the list has it, then as it is now. */
  function open(user: User) {
    setSelected(user);
    client.getUser(user.id).then(
      (fresh) => {
        // Unless another account, or a change made in the panel, came first.
        setSelected((shown) => (shown === user ? fresh : shown));
      },
      () => {
        // The panel works on what the list has: its actions say what is wrong.
      },
    );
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
            value={filters.email}
            onChange={(event) => {
              filter({ email: event.target.value });
            }}
          />
        </label>
        <Choice
          label="Show"
          value={filters.anonymous}
          names={['All', 'Anonymous', 'Not anonymous']}
          onChange={(anonymous) => {
            filter({ anonymous });
          }}
        />
        <Choice
          label="Ban"
          value={filters.banned}
          names={['Any', 'Banned', 'Not banned']}
          onChange={(banned) => {
            filter({ banned });
          }}
        />
        <label>
          Provider{' '}
          <select
            value={filters.provider}
            onChange={(event) => {
              filter({ provider: event.target.value });
            }}
          >
            <option value="">Any</option>
            <option>email</option>
            {providers.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setFilters(noFilters);
              setPage(1);
            }}
          >
            Clear filters
          </button>
        )}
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
          {found.total === 0 && filtered && <p>No user passes these filters.</p>}
          <div className="grid">
            <table>
              <thead>
                <tr>
                  <UserSortHeader by="email" order={order} onSort={sort}>
                    User
                  </UserSortHeader>
                  <UserSortHeader by="created_at" order={order} onSort={sort}>
                    Created
                  </UserSortHeader>
                  <UserSortHeader by="last_sign_in_at" order={order} onSort={sort}>
                    Last sign-in
                  </UserSortHeader>
                  <th scope="col">Signs in with</th>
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
                          open(user);
                        }}
                      >
                        {userName(user)}
                      </button>
                    </td>
                    <td>{moment(user.created_at)}</td>
                    <td>{moment(user.last_sign_in_at)}</td>
                    <td>{signInMethods(user)}</td>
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

interface ChoiceProps {
  readonly label: string;
  readonly value: boolean | null;
  /** What null, true and false are called. */
  readonly names: readonly [string, string, string];
  readonly onChange: (value: boolean | null) => void;
}

/** A filter that keeps every user, or those on one side or the other. */
function Choice({ label, value, names, onChange }: ChoiceProps) {
  return (
    <label>
      {label}{' '}
      <select
        value={String(value)}
        onChange={(event) => {
          onChange(event.target.value === 'null' ? null : event.target.value === 'true');
        }}
      >
        <option value="null">{names[0]}</option>
        <option value="true">{names[1]}</option>
        <option value="false">{names[2]}</option>
      </select>
    </label>
  );
}
