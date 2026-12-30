import { parseRoute, routePath } from './routes';

describe('parseRoute', () => {
  it('opens the home screen on an empty path', () => {
    expect(parseRoute('/')).toEqual({ screen: 'home' });
    expect(routePath({ screen: 'home' })).toBe('/');
  });

  it('opens the table editor without a table', () => {
    expect(parseRoute('/tables')).toEqual({
      screen: 'tables',
      schema: null,
      table: null,
      query: '',
    });
  });

  it('reads the schema and table of a table address, escapes included', () => {
    expect(parseRoute('/tables/public/my%20notes')).toEqual({
      screen: 'tables',
      schema: 'public',
      table: 'my notes',
      query: '',
    });
  });

  it('reads each screen without a selection', () => {
    expect(
      ['/sql', '/schema', '/users', '/policies', '/files', '/realtime'].map(
        (path) => parseRoute(path).screen,
      ),
    ).toEqual(['sql', 'schema', 'users', 'policies', 'files', 'realtime']);
  });

  it('reads the function that is selected, or none', () => {
    expect(parseRoute('/functions')).toEqual({ screen: 'functions', name: null });
    expect(parseRoute('/functions/send-email')).toEqual({
      screen: 'functions',
      name: 'send-email',
    });
    expect(parseRoute('/functions/a/b').screen).toBe('not-found');
    expect(routePath({ screen: 'functions', name: 'send-email' })).toBe('/functions/send-email');
  });

  it('reads the page of the API documentation, and writes its address', () => {
    expect(parseRoute('/api-docs')).toEqual({
      screen: 'api-docs',
      kind: 'guide',
      name: 'introduction',
    });
    for (const path of ['/api-docs/auth', '/api-docs/tables/my%20notes', '/api-docs/functions/f']) {
      expect(routePath(parseRoute(path))).toBe(path);
    }
    expect(parseRoute('/api-docs/tables/a/b').screen).toBe('not-found');
  });

  it('treats an unknown or malformed address as not found', () => {
    expect(
      ['/billing', '/tables/public/a/b', '/schema/a/b', '/sql/extra', '/tables/%E0/x'].map(
        (path) => parseRoute(path).screen,
      ),
    ).toEqual(['not-found', 'not-found', 'not-found', 'not-found', 'not-found']);
  });
});

describe('routePath', () => {
  it('names a schema without a table, whatever its name holds', () => {
    for (const route of [
      { screen: 'tables', schema: 'my "lab"/1', table: null, query: '' },
      { screen: 'schema', schema: 'my "lab"/1' },
      { screen: 'schema', schema: null },
    ] as const) {
      expect(parseRoute(routePath(route))).toEqual(route);
    }
    expect(routePath({ screen: 'schema', schema: 'research' })).toBe('/schema/research');
  });

  it('escapes the table name so that the address reads back the same', () => {
    const route = { screen: 'tables', schema: 'public', table: 'a/b c', query: '' } as const;

    expect(parseRoute(routePath(route))).toEqual(route);
  });

  it('keeps the filters and sort of a table, whatever they hold', () => {
    const route = {
      screen: 'tables',
      schema: 'public',
      table: 'todos',
      query: 'filter=url:like:*?a=/b*&page=2',
    } as const;

    expect(parseRoute(routePath(route))).toEqual(route);
  });
});
