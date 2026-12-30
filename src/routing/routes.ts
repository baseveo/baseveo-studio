/**
 * The screens of Studio and their paths, relative to the base path the host gives:
 * /tables/public/todos in the image, /project/<id>/tables/public/todos in the cloud.
 * @module
 */

/** A screen of Studio, with what its path selects. */
export type Route =
  | { readonly screen: 'home' }
  | {
      readonly screen: 'tables';
      /** Null for the schema that the API exposes. */
      readonly schema: string | null;
      readonly table: string | null;
      /** The filters, sort and page of the table, as the address writes them, without "?". */
      readonly query: string;
    }
  | { readonly screen: 'sql' }
  | { readonly screen: 'schema'; readonly schema: string | null }
  | { readonly screen: 'users' }
  | { readonly screen: 'policies' }
  | { readonly screen: 'files' }
  | { readonly screen: 'realtime' }
  | { readonly screen: 'functions'; readonly name: string | null }
  | {
      readonly screen: 'api-docs';
      /** A guide, or the page of a table or view, or of a function. */
      readonly kind: 'guide' | 'tables' | 'functions';
      readonly name: string;
    }
  | { readonly screen: 'not-found' };

function splitOnce(text: string, separator: string): string[] {
  const index = text.indexOf(separator);
  return index === -1 ? [text] : [text.slice(0, index), text.slice(index + 1)];
}

/** Reads the route of location, a path and its query relative to Studio's base path. */
export function parseRoute(location: string): Route {
  const [path = '', query = ''] = splitOnce(location, '?');
  let segments: string[];
  try {
    segments = path
      .split('/')
      .filter((segment) => segment !== '')
      .map((segment) => decodeURIComponent(segment));
  } catch {
    // A malformed escape cannot name a table or a screen.
    return { screen: 'not-found' };
  }
  const [screen, ...rest] = segments;
  if (screen === undefined) {
    return { screen: 'home' };
  }
  if (screen === 'tables' && rest.length <= 1) {
    return { screen: 'tables', schema: rest[0] ?? null, table: null, query: '' };
  }
  if (screen === 'tables' && rest.length === 2 && rest[0] !== undefined && rest[1] !== undefined) {
    return { screen: 'tables', schema: rest[0], table: rest[1], query };
  }
  if (screen === 'api-docs' && rest.length <= 1) {
    return { screen, kind: 'guide', name: rest[0] ?? 'introduction' };
  }
  if (
    screen === 'api-docs' &&
    (rest[0] === 'tables' || rest[0] === 'functions') &&
    rest.length === 2 &&
    rest[1] !== undefined
  ) {
    return { screen, kind: rest[0], name: rest[1] };
  }
  if (screen === 'schema' && rest.length <= 1) {
    return { screen, schema: rest[0] ?? null };
  }
  if (screen === 'functions' && rest.length <= 1) {
    return { screen, name: rest[0] ?? null };
  }
  if (
    (screen === 'sql' ||
      screen === 'users' ||
      screen === 'policies' ||
      screen === 'files' ||
      screen === 'realtime') &&
    rest.length === 0
  ) {
    return { screen };
  }
  return { screen: 'not-found' };
}

/** The path of route, relative to Studio's base path. */
export function routePath(route: Route): string {
  switch (route.screen) {
    case 'tables':
      if (route.schema === null) {
        return '/tables';
      }
      return route.table === null
        ? `/tables/${encodeURIComponent(route.schema)}`
        : `/tables/${encodeURIComponent(route.schema)}/${encodeURIComponent(route.table)}${
            route.query === '' ? '' : `?${route.query}`
          }`;
    case 'schema':
      return route.schema === null ? '/schema' : `/schema/${encodeURIComponent(route.schema)}`;
    case 'functions':
      return route.name === null ? '/functions' : `/functions/${encodeURIComponent(route.name)}`;
    case 'api-docs':
      return route.kind === 'guide'
        ? `/api-docs/${encodeURIComponent(route.name)}`
        : `/api-docs/${route.kind}/${encodeURIComponent(route.name)}`;
    case 'home':
    case 'not-found':
      return '/';
    default:
      return `/${route.screen}`;
  }
}
