/**
 * The pages of the documentation that do not depend on the project's schema. Their samples are
 * those of the README of baseveo-js: change both together.
 * @module
 */
import type { ReactNode } from 'react';

import type { ProjectConnection } from '../home/connection';
import { createClientSnippet } from '../home/snippets';
import { curl, type Example } from './examples';

/** A page written once, for every project. */
export interface Guide {
  readonly name: string;
  readonly title: string;
  readonly about: ReactNode;
  readonly examples: (connection: ProjectConnection) => readonly Example[];
}

const documentation = 'https://baseveo.com/docs';

/** The guides, in the order of the list. */
export const guides: readonly Guide[] = [
  {
    name: 'introduction',
    title: 'Introduction',
    about: (
      <>
        <p>
          Each request carries the project’s <code>anon</code> key, which is public. Once a user is
          signed in, it carries their token too. The policies of each table decide what comes back.
        </p>
        <p>
          The SDK never throws for a refused request: it returns <code>data</code> or{' '}
          <code>error</code>, never both. An error has a <code>status</code>, a <code>code</code>{' '}
          such as <code>permission_denied</code>, a <code>message</code> and <code>details</code>.
          Without the SDK, the same fields are in the JSON body.
        </p>
      </>
    ),
    examples: (connection) => [
      {
        title: 'Create the client',
        code: {
          'baseveo-js': createClientSnippet(connection),
          curl: curl(connection, { method: 'GET', path: '/rest/v1/' }),
        },
      },
      {
        title: 'Handle an error',
        code: {
          'baseveo-js': `const { data, error } = await baseveo.from('todos').select();
if (error) {
  console.error(error.code, error.message);
}`,
          curl: `# --fail-with-body exits with an error and still prints the JSON body
${curl(connection, { method: 'GET', path: '/rest/v1/todos' }).replace('curl ', 'curl --fail-with-body ')}`,
        },
      },
    ],
  },
  {
    name: 'auth',
    title: 'Auth',
    about: (
      <p>
        Sign-up, sign-in and sessions. When the server confirms addresses by email, a sign-up
        returns no session until the link is opened.{' '}
        <a href={`${documentation}/reference/auth/`} target="_blank" rel="noreferrer">
          Auth reference
        </a>
      </p>
    ),
    examples: (connection) => [
      {
        title: 'Sign up',
        code: {
          'baseveo-js': `const { data, error } = await baseveo.auth.signUp({
  email: 'alice@example.com',
  password: 'correct horse battery staple',
});`,
          curl: curl(connection, {
            method: 'POST',
            path: '/auth/v1/signup',
            body: { email: 'alice@example.com', password: 'correct horse battery staple' },
          }),
        },
      },
      {
        title: 'Sign in',
        code: {
          'baseveo-js': `const { data, error } = await baseveo.auth.signInWithPassword({
  email: 'alice@example.com',
  password: 'correct horse battery staple',
});`,
          curl: curl(connection, {
            method: 'POST',
            path: '/auth/v1/token',
            query: [['grant_type', 'password']],
            body: { email: 'alice@example.com', password: 'correct horse battery staple' },
          }),
        },
      },
      {
        title: 'Read the signed-in user',
        code: {
          'baseveo-js': 'const { data: user, error } = await baseveo.auth.getUser();',
          curl: curl(connection, {
            method: 'GET',
            path: '/auth/v1/user',
            headers: ['Authorization: Bearer USER-ACCESS-TOKEN'],
          }),
        },
      },
      {
        title: 'Sign out',
        code: {
          'baseveo-js': 'await baseveo.auth.signOut();',
          curl: curl(connection, {
            method: 'POST',
            path: '/auth/v1/logout',
            headers: ['Authorization: Bearer USER-ACCESS-TOKEN'],
          }),
        },
      },
    ],
  },
  {
    name: 'storage',
    title: 'Storage',
    about: (
      <p>
        Files live in buckets. The policies of <code>storage.objects</code> decide who reads and
        writes them; anyone reads the files of a public bucket.{' '}
        <a href={`${documentation}/reference/storage/`} target="_blank" rel="noreferrer">
          Storage reference
        </a>
      </p>
    ),
    examples: (connection) => [
      {
        title: 'Upload a file',
        code: {
          'baseveo-js': `const { data, error } = await baseveo.storage
  .from('photos')
  .upload('alice/cat.jpg', file);`,
          curl: `${curl(connection, {
            method: 'POST',
            path: '/storage/v1/object/photos/alice/cat.jpg',
            headers: ['Authorization: Bearer USER-ACCESS-TOKEN', 'Content-Type: image/jpeg'],
          })} \\
  --data-binary @cat.jpg`,
        },
      },
      {
        title: 'Download a file',
        code: {
          'baseveo-js': `const { data: blob, error } = await baseveo.storage
  .from('photos')
  .download('alice/cat.jpg');`,
          curl: `${curl(connection, {
            method: 'GET',
            path: '/storage/v1/object/photos/alice/cat.jpg',
            headers: ['Authorization: Bearer USER-ACCESS-TOKEN'],
          })} \\
  -o cat.jpg`,
        },
      },
    ],
  },
  {
    name: 'realtime',
    title: 'Realtime',
    about: (
      <p>
        Follow the changes of a table, or send messages between clients on a channel. A table must
        have Realtime on, in the table editor’s Structure.{' '}
        <a href={`${documentation}/reference/realtime/`} target="_blank" rel="noreferrer">
          Realtime reference
        </a>
      </p>
    ),
    examples: () => [
      {
        title: 'Join a channel',
        code: {
          'baseveo-js': `const room = baseveo.realtime
  .channel('room:42')
  .on('broadcast', { event: 'typing' }, ({ payload }) => console.log(payload))
  .subscribe((status) => {
    if (status.status === 'joined') {
      void room.send({ event: 'typing', payload: { user: 'alice' } });
    }
  });`,
          curl: '# Realtime goes through a WebSocket: use baseveo-js.',
        },
      },
      {
        title: 'Follow the changes of a table',
        code: {
          'baseveo-js': `const subscription = baseveo.realtime.subscribe(
  { table: 'todos', event: 'INSERT' },
  { onChange: (change) => console.log(change.record) },
);`,
          curl: '# Realtime goes through a WebSocket: use baseveo-js.',
        },
      },
    ],
  },
];
