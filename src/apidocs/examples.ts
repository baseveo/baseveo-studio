/**
 * The code samples of the API documentation, for one table or one function, built from the rest
 * service's description and the catalog. They hold the anon key, never another one.
 * @module
 */
import { snippetTarget, type ProjectConnection } from '../home/connection';
import { scriptString, shellArgument } from '../snippets/quoting';
import type { DocumentedFunction, DocumentedTable, ValueType } from './description';

/** The languages of the samples. */
export type Language = 'baseveo-js' | 'curl';

/** One operation, in each language. */
export interface Example {
  readonly title: string;
  readonly code: Readonly<Record<Language, string>>;
}

/** A value of the samples: what JSON can write. */
type Sample =
  string | number | boolean | null | readonly Sample[] | { readonly [name: string]: Sample };

/** A value that a column or an argument of this type accepts, as the API writes it. */
export function sampleValue(type: ValueType): Sample {
  switch (type.type) {
    case 'integer':
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'array':
      return [sampleValue({ type: type.items?.type, format: type.items?.format })];
    case 'string':
      break;
    default:
      // json and jsonb, which the description leaves open.
      return { key: 'value' };
  }
  switch (type.format) {
    case 'uuid':
      return '123e4567-e89b-12d3-a456-426614174000';
    case 'date':
      return '2026-01-31';
    case 'date-time':
      return '2026-01-31T12:00:00Z';
    case 'decimal':
      return '19.90';
    case 'digits':
      return '1';
    default:
      return 'text';
  }
}

/** Writes value as JavaScript. */
function script(value: Sample): string {
  if (typeof value === 'string') {
    return scriptString(value);
  }
  if (value === null || typeof value !== 'object') {
    return String(value);
  }
  if (isList(value)) {
    return `[${value.map(script).join(', ')}]`;
  }
  const entries = Object.entries(value).map(
    ([name, item]) =>
      `${/^[A-Za-z_$][\w$]*$/.test(name) ? name : scriptString(name)}: ${script(item)}`,
  );
  return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
}

function isList(value: Sample): value is readonly Sample[] {
  return Array.isArray(value);
}

/** Writes a value as the text of a filter in an address. */
function filterText(value: Sample): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

interface CurlRequest {
  readonly method: string;
  readonly path: string;
  readonly query?: readonly (readonly [string, string])[];
  readonly body?: Sample;
  readonly headers?: readonly string[];
}

/** A curl command that calls path of the project's API with the anon key. */
export function curl(connection: ProjectConnection, request: CurlRequest): string {
  const { apiURL, anonKey } = snippetTarget(connection);
  const query = (request.query ?? [])
    .map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`)
    .join('&');
  const url = `${apiURL}${request.path}${query === '' ? '' : `?${query}`}`;
  const lines = [
    `curl${request.method === 'GET' ? '' : ` -X ${request.method}`} ${shellArgument(url)}`,
    `-H ${shellArgument(`apikey: ${anonKey}`)}`,
    ...(request.headers ?? []).map((header) => `-H ${shellArgument(header)}`),
    ...(request.body === undefined
      ? []
      : [
          `-H 'Content-Type: application/json'`,
          `-d ${shellArgument(JSON.stringify(request.body))}`,
        ]),
  ];
  return lines.join(' \\\n  ');
}

/** The samples of a table or view: one for each thing the API lets do with it. */
export function tableExamples(connection: ProjectConnection, table: DocumentedTable): Example[] {
  const path = `/rest/v1/${encodeURIComponent(table.name)}`;
  const from = `baseveo.from(${scriptString(table.name)})`;
  const valueOf = (name: string): Sample => {
    const column = table.columns.find((candidate) => candidate.name === name);
    return sampleValue(column?.value ?? {});
  };
  const writable = table.columns.filter((column) => column.writable);
  const required = writable.filter((column) => column.required);
  // A row with nothing required still needs a column to be worth showing.
  const inserted = required.length > 0 ? required : writable.slice(0, 1);
  const row = Object.fromEntries(inserted.map((column) => [column.name, valueOf(column.name)]));
  const changed =
    writable.find((column) => !table.primaryKey.includes(column.name)) ?? writable.at(0);

  const examples: Example[] = [];
  if (table.methods.read) {
    const filtered = table.primaryKey[0] ?? table.columns[0]?.name;
    const query: [string, string][] =
      filtered === undefined ? [] : [[filtered, `eq.${filterText(valueOf(filtered))}`]];
    examples.push({
      title: 'Read rows',
      code: {
        'baseveo-js': `const { data, error } = await ${from}
  .select()${filtered === undefined ? '' : `\n  .eq(${scriptString(filtered)}, ${script(valueOf(filtered))})`}
  .limit(10);`,
        curl: curl(connection, { method: 'GET', path, query: [...query, ['limit', '10']] }),
      },
    });
  }
  if (table.methods.insert && inserted.length > 0) {
    examples.push({
      title: 'Insert a row',
      code: {
        'baseveo-js': `const { data, error } = await ${from}
  .insert(${script(row)});`,
        curl: curl(connection, {
          method: 'POST',
          path,
          headers: ['Prefer: return=representation'],
          body: row,
        }),
      },
    });
  }
  // Without a primary key, no filter is sure to reach one row only.
  if (table.primaryKey.length > 0) {
    const keyQuery = table.primaryKey.map(
      (name) => [name, `eq.${filterText(valueOf(name))}`] as const,
    );
    const keyFilters = table.primaryKey
      .map((name) => `\n  .eq(${scriptString(name)}, ${script(valueOf(name))})`)
      .join('');
    if (table.methods.update && changed !== undefined) {
      const change = { [changed.name]: valueOf(changed.name) };
      examples.push({
        title: 'Update a row',
        code: {
          'baseveo-js': `const { data, error } = await ${from}
  .update(${script(change)})${keyFilters};`,
          curl: curl(connection, {
            method: 'PATCH',
            path,
            query: keyQuery,
            headers: ['Prefer: return=representation'],
            body: change,
          }),
        },
      });
    }
    if (table.methods.delete) {
      examples.push({
        title: 'Delete a row',
        code: {
          'baseveo-js': `const { error } = await ${from}
  .delete()${keyFilters};`,
          curl: curl(connection, { method: 'DELETE', path, query: keyQuery }),
        },
      });
    }
  }
  if (table.realtime) {
    examples.push({
      title: 'Follow the changes',
      code: {
        'baseveo-js': `const subscription = baseveo.realtime.subscribe(
  { table: ${scriptString(table.name)} },
  { onChange: (change) => console.log(change.event, change.record) },
);`,
        curl: '# Realtime goes through a WebSocket: use baseveo-js.',
      },
    });
  }
  return examples;
}

/** How to call a function. */
export function functionExample(
  connection: ProjectConnection,
  documented: DocumentedFunction,
): Example {
  const [version] = documented.versions;
  const values = Object.fromEntries(
    (version?.arguments ?? [])
      .filter((argument) => argument.required)
      .map((argument) => [argument.name, sampleValue(argument.value)]),
  );
  // A single argument without a name is the body itself, which rpc cannot send.
  const body = version?.unnamed === undefined ? values : sampleValue(version.unnamed);
  const given = Object.keys(values).length === 0 ? '' : `, ${script(values)}`;
  return {
    title: 'Call the function',
    code: {
      'baseveo-js':
        version?.unnamed === undefined
          ? `const { data, error } = await baseveo.rpc(${scriptString(documented.name)}${given});`
          : '// The argument of this function has no name: call it with curl or fetch.',
      curl: curl(connection, {
        method: 'POST',
        path: `/rest/v1/rpc/${encodeURIComponent(documented.name)}`,
        body,
      }),
    },
  };
}
