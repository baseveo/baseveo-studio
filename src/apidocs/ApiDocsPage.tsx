import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { ProjectConnection } from '../home/connection';
import { followInside } from '../routing/followInside';
import type { StudioLocation } from '../routing/location';
import { routePath, type Route } from '../routing/routes';
import type { CopyText } from '../snippets/CopyButton';
import { Snippet } from '../snippets/Snippet';
import {
  documentedFunctions,
  documentedTables,
  typeName,
  type DocumentedFunction,
  type DocumentedTable,
} from './description';
import { functionExample, tableExamples, type Example, type Language } from './examples';
import { guides } from './guides';

type ApiDocsRoute = Extract<Route, { screen: 'api-docs' }>;

interface ApiDocsPageProps {
  readonly client: ApiClient;
  readonly schema: string;
  readonly connection: ProjectConnection;
  readonly location: StudioLocation;
  readonly page: ApiDocsRoute;
  /** Copies text to the clipboard; replaced in tests. */
  readonly copyText?: CopyText;
}

interface Documentation {
  readonly tables: readonly DocumentedTable[];
  readonly functions: readonly DocumentedFunction[];
}

/** Kept for the session, so that every page opens in the language chosen last. */
const languageKey = 'baseveo-studio:api-docs-language';

function readLanguage(): Language {
  try {
    return sessionStorage.getItem(languageKey) === 'curl' ? 'curl' : 'baseveo-js';
  } catch {
    return 'baseveo-js';
  }
}

/** The project's API: guides, then a page for each table, view and function. */
export function ApiDocsPage({
  client,
  schema,
  connection,
  location,
  page,
  copyText,
}: ApiDocsPageProps) {
  const [documentation, setDocumentation] = useState<Documentation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState(readLanguage);

  const load = useCallback(async () => {
    const [description, catalog] = await Promise.all([
      client.describeApi(),
      client.listTables(schema),
    ]);
    return {
      tables: documentedTables(description, catalog),
      functions: documentedFunctions(description),
    };
  }, [client, schema]);

  // Read again on each page: a table made meanwhile is in the list without reloading Studio.
  useEffect(() => {
    let current = true;
    load().then(
      (loaded) => {
        if (current) {
          setDocumentation(loaded);
          setError(null);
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
  }, [load, page.kind, page.name]);

  function choose(next: Language) {
    setLanguage(next);
    try {
      sessionStorage.setItem(languageKey, next);
    } catch {
      // Storage may be off: the choice then lasts as long as the screen.
    }
  }

  function link(kind: ApiDocsRoute['kind'], name: string, label = name) {
    const path = routePath({ screen: 'api-docs', kind, name });
    return (
      <li key={name}>
        <a
          href={location.href(path)}
          aria-current={page.kind === kind && page.name === name ? 'page' : undefined}
          onClick={(event) => {
            followInside(event, location, path);
          }}
        >
          {label}
        </a>
      </li>
    );
  }

  return (
    <div className="api-docs">
      <aside>
        <nav aria-label="API documentation">
          <h2>API docs</h2>
          <ul>{guides.map((guide) => link('guide', guide.name, guide.title))}</ul>
          {documentation !== null && (
            <>
              <h3>Tables and views</h3>
              {documentation.tables.length === 0 && <p className="muted">None in {schema}.</p>}
              <ul>{documentation.tables.map((table) => link('tables', table.name))}</ul>
              <h3>Functions</h3>
              {documentation.functions.length === 0 && <p className="muted">None in {schema}.</p>}
              <ul>{documentation.functions.map(({ name }) => link('functions', name))}</ul>
            </>
          )}
        </nav>
      </aside>
      <article>
        <div className="actions" role="group" aria-label="Language of the samples">
          {(['baseveo-js', 'curl'] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              aria-pressed={language === choice}
              onClick={() => {
                choose(choice);
              }}
            >
              {choice}
            </button>
          ))}
        </div>
        {error !== null && <p role="alert">{error}</p>}
        <PageContent
          page={page}
          connection={connection}
          documentation={documentation}
          failed={error !== null}
          renderExamples={(examples) =>
            examples.map((example) => (
              <Snippet
                key={example.title}
                title={example.title}
                code={example.code[language]}
                copyText={copyText}
              />
            ))
          }
        />
      </article>
    </div>
  );
}

interface PageContentProps {
  readonly page: ApiDocsRoute;
  readonly connection: ProjectConnection;
  readonly documentation: Documentation | null;
  readonly failed: boolean;
  readonly renderExamples: (examples: readonly Example[]) => ReactNode;
}

function PageContent({
  page,
  connection,
  documentation,
  failed,
  renderExamples,
}: PageContentProps) {
  if (page.kind === 'guide') {
    const guide = guides.find((candidate) => candidate.name === page.name);
    return guide === undefined ? (
      <p role="alert">This page does not exist.</p>
    ) : (
      <>
        <h2>{guide.title}</h2>
        {guide.about}
        {renderExamples(guide.examples(connection))}
      </>
    );
  }
  if (documentation === null) {
    return failed ? null : <p role="status">Loading the API’s description…</p>;
  }
  if (page.kind === 'tables') {
    const table = documentation.tables.find((candidate) => candidate.name === page.name);
    return table === undefined ? (
      <Missing name={page.name} />
    ) : (
      <TablePage table={table}>{renderExamples(tableExamples(connection, table))}</TablePage>
    );
  }
  const documented = documentation.functions.find((candidate) => candidate.name === page.name);
  return documented === undefined ? (
    <Missing name={page.name} />
  ) : (
    <FunctionPage documented={documented}>
      {renderExamples([functionExample(connection, documented)])}
    </FunctionPage>
  );
}

function Missing({ name }: { readonly name: string }) {
  return (
    <p role="alert">
      The API does not serve {name}. Something made a moment ago appears once the rest service has
      read the schema again.
    </p>
  );
}

interface TablePageProps {
  readonly table: DocumentedTable;
  readonly children: ReactNode;
}

function TablePage({ table, children }: TablePageProps) {
  return (
    <>
      <h2>{table.name}</h2>
      {table.comment !== '' && <p>{table.comment}</p>}
      {table.kind === 'table' ? (
        <p>
          <span className={`badge ${table.rowLevelSecurity ? 'on' : 'off'}`}>
            {table.rowLevelSecurity ? 'RLS on' : 'RLS off'}
          </span>{' '}
          {table.rowLevelSecurity
            ? 'A request only reaches the rows that a policy of the table allows.'
            : 'Nothing filters the rows: anyone whose role has a right on the table reaches all of them.'}
        </p>
      ) : (
        <p className="muted">A view: the policies of the tables behind it may not apply to it.</p>
      )}
      <div className="grid">
        <table>
          <thead>
            <tr>
              <th scope="col">Column</th>
              <th scope="col">Type</th>
              <th scope="col">JSON</th>
              <th scope="col">Null</th>
              <th scope="col">Default</th>
              <th scope="col">Comment</th>
            </tr>
          </thead>
          <tbody>
            {table.columns.map((column) => (
              <tr key={column.name}>
                <td>
                  <code>{column.name}</code>
                  {table.primaryKey.includes(column.name) && <small> primary key</small>}
                </td>
                <td>{column.sqlType}</td>
                <td>{typeName(column.value)}</td>
                <td>{column.nullable ? 'yes' : 'no'}</td>
                <td>{column.default === null ? '' : <code>{column.default}</code>}</td>
                <td>{column.comment}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {children}
    </>
  );
}

interface FunctionPageProps {
  readonly documented: DocumentedFunction;
  readonly children: ReactNode;
}

function FunctionPage({ documented, children }: FunctionPageProps) {
  return (
    <>
      <h2>{documented.name}</h2>
      <p>Returns {documented.result.type === 'null' ? 'nothing' : typeName(documented.result)}.</p>
      {documented.versions.map((version, index) => (
        <section key={index} aria-label={`Arguments of version ${String(index + 1)}`}>
          {documented.versions.length > 1 && <h3>Version {index + 1}</h3>}
          {version.unnamed !== undefined ? (
            <p>The body is the only argument, which has no name: {typeName(version.unnamed)}.</p>
          ) : version.arguments.length === 0 ? (
            <p>No arguments.</p>
          ) : (
            <div className="grid">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Argument</th>
                    <th scope="col">JSON</th>
                    <th scope="col">Given</th>
                  </tr>
                </thead>
                <tbody>
                  {version.arguments.map((argument) => (
                    <tr key={argument.name}>
                      <td>
                        <code>{argument.name}</code>
                      </td>
                      <td>{typeName(argument.value)}</td>
                      <td>{argument.required ? 'always' : 'optional, it has a default'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
      {children}
    </>
  );
}
