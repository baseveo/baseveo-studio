import { useEffect, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { Table } from '../api/schemas';
import { followInside } from '../routing/followInside';
import type { StudioLocation } from '../routing/location';
import { CopyButton, type CopyText } from '../snippets/CopyButton';
import { Snippet } from '../snippets/Snippet';
import { connectionString, missingDatabaseVariables, type ProjectConnection } from './connection';
import { curlSnippet, firstQuerySnippet } from './snippets';

interface HomePageProps {
  readonly client: ApiClient;
  readonly schema: string;
  readonly connection: ProjectConnection;
  readonly location: StudioLocation;
  /** Copies text to the clipboard; replaced in tests. */
  readonly copyText?: CopyText;
}

/** What a request to the project said: its value, why it failed, or null while it runs. */
type Answer<Value> = { readonly value: Value } | { readonly error: string } | null;

/** The start of a project: how to connect an application, and the way to each screen. */
export function HomePage({ client, schema, connection, location, copyText }: HomePageProps) {
  const [tables, setTables] = useState<Answer<readonly Table[]>>(null);
  const [userCount, setUserCount] = useState<Answer<number>>(null);

  useEffect(() => {
    let current = true;
    function show<Value>(request: Promise<Value>, set: (answer: Answer<Value>) => void) {
      request.then(
        (value) => {
          if (current) {
            set({ value });
          }
        },
        (caught: unknown) => {
          if (current) {
            set({ error: errorMessage(caught) });
          }
        },
      );
    }
    show(client.listTables(schema), setTables);
    show(
      client
        .listUsers({ page: 1, perPage: 1, email: '', anonymous: null })
        .then((page) => page.total),
      setUserCount,
    );
    return () => {
      current = false;
    };
  }, [client, schema]);

  const firstTable = tables !== null && 'value' in tables ? (tables.value[0]?.name ?? null) : null;
  const databaseURL = connectionString(connection);
  const screens = [
    {
      label: 'Table editor',
      path: '/tables',
      about: count(tables, (list) => list.length, 'table') ?? 'Read and edit rows',
    },
    { label: 'SQL editor', path: '/sql', about: 'Run scripts on the database' },
    {
      label: 'Users',
      path: '/users',
      about: count(userCount, (total) => total, 'user') ?? 'Accounts of your application',
    },
    { label: 'Policies', path: '/policies', about: 'Who may read and write each row' },
    { label: 'Files', path: '/files', about: 'Buckets and what they hold' },
  ];

  return (
    <section className="home-page" aria-label="Home">
      <header className="screen-header">
        <h2>Home</h2>
        <p>Connect an application to this project, or open one of its screens.</p>
      </header>

      <section aria-labelledby="home-connect">
        <h3 id="home-connect">Connect</h3>
        <dl className="connection">
          <ConnectionValue
            label="API URL"
            value={connection.apiURL}
            missing={['STUDIO_PUBLIC_API_URL']}
            copyText={copyText}
          />
          <ConnectionValue
            label="anon key"
            value={connection.anonKey}
            missing={['ANON_KEY']}
            note="Public: it ships in your application, and the policies of each table decide what it may do."
            copyText={copyText}
          />
          <ConnectionValue
            label="Connection string"
            value={databaseURL}
            missing={missingDatabaseVariables(connection)}
            note="Replace [YOUR-PASSWORD] with API_DB_PASSWORD, from the stack's .env file."
            copyText={copyText}
          />
          <div>
            <dt>service_role key</dt>
            <dd>
              <p>
                Never shown here: it bypasses every policy, so keep it on your servers. It is{' '}
                <code>SERVICE_ROLE_KEY</code> in the stack’s <code>.env</code> file, and{' '}
                <code>baseveo status</code> prints it for a local project.
              </p>
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="home-first-request">
        <h3 id="home-first-request">First request</h3>
        <Snippet
          title="Install the SDK"
          code="npm install @baseveo/baseveo-js"
          copyText={copyText}
        />
        <Snippet
          title="First query"
          code={firstQuerySnippet(connection, firstTable)}
          copyText={copyText}
        />
        <Snippet title="curl" code={curlSnippet(connection, firstTable)} copyText={copyText} />
        <p className="muted">
          A table with row level security returns no row until one of its policies allows it.
        </p>
      </section>

      <section aria-labelledby="home-screens">
        <h3 id="home-screens">Screens</h3>
        {[tables, userCount].map(
          (answer, index) =>
            answer !== null &&
            'error' in answer && (
              <p key={index} role="alert">
                {answer.error}
              </p>
            ),
        )}
        <ul className="home-screens">
          {screens.map((screen) => (
            <li key={screen.path}>
              <a
                href={location.href(screen.path)}
                onClick={(event) => {
                  followInside(event, location, screen.path);
                }}
              >
                {screen.label}
              </a>
              <span className="muted">{screen.about}</span>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

/** "3 tables", or null without an answer. */
function count<Value>(
  answer: Answer<Value>,
  size: (value: Value) => number,
  noun: string,
): string | null {
  if (answer === null || 'error' in answer) {
    return null;
  }
  const total = size(answer.value);
  return `${total.toLocaleString('en-US')} ${noun}${total === 1 ? '' : 's'}`;
}

interface ConnectionValueProps {
  readonly label: string;
  readonly value: string | null;
  /** The variables of Studio's image that give the value. */
  readonly missing: readonly string[];
  readonly note?: string;
  readonly copyText?: CopyText | undefined;
}

function ConnectionValue({ label, value, missing, note, copyText }: ConnectionValueProps) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value === null ? (
          <p>
            Not configured: set{' '}
            {missing.map((variable, index) => (
              <span key={variable}>
                {index > 0 && ' and '}
                <code>{variable}</code>
              </span>
            ))}{' '}
            on Studio’s container.
          </p>
        ) : (
          <>
            <p>
              <code>{value}</code> <CopyButton text={value} label={label} copyText={copyText} />
            </p>
            {note !== undefined && <p className="muted">{note}</p>}
          </>
        )}
      </dd>
    </div>
  );
}
