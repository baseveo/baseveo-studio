/**
 * How an application reaches the project, and the first lines of code that do so.
 * @module
 */

/**
 * What the host tells about reaching the project. All of it is public: never give the
 * service_role key or a password here. A null value is shown as not configured.
 */
export interface ProjectConnection {
  /** The gateway as applications reach it, such as https://api.example.com. */
  readonly apiURL: string | null;
  /** The key that ships in applications. */
  readonly anonKey: string | null;
  /** Where Postgres is published. */
  readonly database: { readonly host: string | null; readonly port: number | null };
}

/** The connection of a host that gives none. */
export const unknownConnection: ProjectConnection = {
  apiURL: null,
  anonKey: null,
  database: { host: null, port: null },
};

/** What a snippet shows in place of a value that is not configured. */
const placeholders = { apiURL: 'https://YOUR-API-URL', anonKey: 'YOUR-ANON-KEY' } as const;

/** The address and key that snippets use. */
export function snippetTarget(connection: ProjectConnection) {
  return {
    apiURL: connection.apiURL ?? placeholders.apiURL,
    anonKey: connection.anonKey ?? placeholders.anonKey,
  };
}

/** The connection string of Postgres, without its password; null when its address is unknown. */
export function connectionString({ database }: ProjectConnection): string | null {
  if (database.host === null || database.port === null) {
    return null;
  }
  const host = database.host.includes(':') ? `[${database.host}]` : database.host;
  return `postgres://baseveo_api:[YOUR-PASSWORD]@${host}:${String(database.port)}/baseveo`;
}

/** The variables of Studio's image that connectionString misses. */
export function missingDatabaseVariables({ database }: ProjectConnection): string[] {
  return [
    ...(database.host === null ? ['STUDIO_DATABASE_HOST'] : []),
    ...(database.port === null ? ['STUDIO_DATABASE_PORT'] : []),
  ];
}
