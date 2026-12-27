/**
 * The first lines of an application of the project.
 * @module
 */
import { scriptString, shellArgument } from '../snippets/quoting';
import { snippetTarget, type ProjectConnection } from './connection';

/** Stands for a table, in a project that has none yet. */
const exampleTable = 'your_table';

/** The code that creates the SDK's client. */
export function createClientSnippet(connection: ProjectConnection): string {
  const { apiURL, anonKey } = snippetTarget(connection);
  return `import { createClient } from '@baseveo/baseveo-js';

const baseveo = createClient({
  url: ${scriptString(apiURL)},
  apiKey: ${scriptString(anonKey)},
});`;
}

/** A first query with the SDK, on table or on a name to replace. */
export function firstQuerySnippet(connection: ProjectConnection, table: string | null): string {
  return `${createClientSnippet(connection)}

const { data, error } = await baseveo.from(${scriptString(table ?? exampleTable)}).select().limit(10);`;
}

/** The same query with curl. */
export function curlSnippet(connection: ProjectConnection, table: string | null): string {
  const { apiURL, anonKey } = snippetTarget(connection);
  const url = `${apiURL}/rest/v1/${encodeURIComponent(table ?? exampleTable)}?limit=10`;
  return `curl ${shellArgument(url)} \\
  -H ${shellArgument(`apikey: ${anonKey}`)}`;
}
