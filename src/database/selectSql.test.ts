import { column, todosTable } from '../test-support/tables';
import type { RowFilter } from '../tables/rowQuery';
import { selectStatement } from './selectSql';

const page = { limit: 50, offset: 100, filters: [], order: [] };

function whereOf(filter: RowFilter, table = todosTable) {
  const { query, params } = selectStatement('research', table, { ...page, filters: [filter] });
  return [/WHERE (.*) LIMIT/.exec(query)?.[1], params[0]];
}

describe('selectStatement', () => {
  it('reads one page, and a boolean as true or false', () => {
    expect(
      selectStatement('research', todosTable, {
        ...page,
        order: [
          { column: 'title', direction: 'desc' },
          { column: 'id', direction: 'asc' },
        ],
      }),
    ).toEqual({
      query:
        'SELECT source."id", source."title", source."done"::text AS "done" ' +
        'FROM "research"."todos" AS source ' +
        'ORDER BY source."title" DESC, source."id" ASC LIMIT $1 OFFSET $2',
      params: ['50', '100'],
    });
  });

  it('keeps each name whole, quotes included', () => {
    const table = { ...todosTable, name: 'it"ems', columns: [column('a" OR "b')] };

    expect(selectStatement('re"search', table, page).query).toBe(
      'SELECT source."a"" OR ""b" FROM "re""search"."it""ems" AS source LIMIT $1 OFFSET $2',
    );
  });

  it('sends the values of filters apart from the SQL', () => {
    const value = "x'; DROP TABLE todos; --";

    expect(whereOf({ column: 'title', operator: 'eq', value })).toEqual([
      'source."title" = $1',
      value,
    ]);
    expect(whereOf({ column: 'title', operator: 'ilike', value: 'mi*' })).toEqual([
      'source."title"::text ILIKE $1',
      'mi%',
    ]);
    // As the rest service reads a pattern: only a star is a wildcard.
    for (const [pattern, expected] of [
      ['100%_*', String.raw`100\%\_%`],
      [String.raw`5\*3`, '5*3'],
      [String.raw`C:\\*`, String.raw`C:\\%`],
      [String.raw`C:\dir`, String.raw`C:\\dir`],
    ] as const) {
      expect(whereOf({ column: 'title', operator: 'like', value: pattern })[1]).toBe(expected);
    }
    expect(whereOf({ column: 'id', operator: 'in', value: '1, "2,3"' })).toEqual([
      'source."id" = ANY ($1)',
      '{"1","2,3"}',
    ]);
    expect(whereOf({ column: 'done', operator: 'is', value: 'true' })[0]).toBe(
      'source."done" IS TRUE',
    );
  });

  it('refuses what an address may hold and the table does not', () => {
    expect(() => whereOf({ column: 'secret', operator: 'eq', value: '1' })).toThrow(
      'There is no column secret in todos.',
    );
    expect(() => whereOf({ column: 'title', operator: 'is', value: 'null OR true' })).toThrow();
    expect(() =>
      selectStatement('research', todosTable, {
        ...page,
        order: [{ column: 'secret', direction: 'asc' }],
      }),
    ).toThrow('There is no column secret in todos.');
  });
});
