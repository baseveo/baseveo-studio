/**
 * The SQL that reads the rows of a table outside the exposed schema, which the rest service does
 * not serve.
 * @module
 */
import { ApiError } from '../api/client';
import type { Column, Table } from '../api/schemas';
import { typeFamily } from '../tables/columnTypes';
import { isValuesFor, splitList, type RowFilter, type SortKey } from '../tables/rowQuery';
import { arrayLiteral, qualifiedName, quoteIdentifier, type Statement } from './sql';

/** Which rows to read. */
export interface SelectPage {
  readonly limit: number;
  readonly offset: number;
  readonly filters: readonly RowFilter[];
  readonly order: readonly SortKey[];
}

const comparisons = {
  eq: '=',
  neq: '<>',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
} as const satisfies Partial<Record<RowFilter['operator'], string>>;

const patternParts: Readonly<Record<string, string>> = {
  '*': '%',
  '\\*': '*',
  '\\\\': '\\\\',
  '\\': '\\\\',
  '%': '\\%',
  _: '\\_',
};

/** The LIKE pattern of a filter, read as the rest service does: * is any text, \* a star. */
function likePattern(value: string): string {
  return value.replace(/\\[*\\]|[*\\%_]/g, (part) => patternParts[part] ?? part);
}

/**
 * Reads a page of table. Its columns come from the catalog, and those that page names, which an
 * address may hold, must be among them; the values of filters are parameters.
 */
export function selectStatement(schema: string, table: Table, page: SelectPage): Statement {
  const params: string[] = [];
  const bind = (value: string) => `$${String(params.push(value))}`;
  // With the name of the table, a column is never mistaken for a column of the result.
  const reference = (column: Column) => `source.${quoteIdentifier(column.name)}`;
  const find = (name: string) => {
    const column = table.columns.find((candidate) => candidate.name === name);
    if (column === undefined) {
      throw new ApiError(0, 'invalid_query', `There is no column ${name} in ${table.name}.`);
    }
    return column;
  };

  const condition = ({ column: name, operator, value }: RowFilter) => {
    const column = find(name);
    if (operator === 'is') {
      if (!isValuesFor(column.type).includes(value)) {
        throw new ApiError(0, 'invalid_query', `"is" does not accept ${value} on ${name}.`);
      }
      return `${reference(column)} IS ${value.toUpperCase()}`;
    }
    if (operator === 'in') {
      return `${reference(column)} = ANY (${bind(arrayLiteral(splitList(value)))})`;
    }
    if (operator === 'like' || operator === 'ilike') {
      return `${reference(column)}::text ${operator.toUpperCase()} ${bind(likePattern(value))}`;
    }
    return `${reference(column)} ${comparisons[operator]} ${bind(value)}`;
  };

  // Postgres displays a boolean as t or f, and writes it as true or false.
  const selected = table.columns.map((column) =>
    typeFamily(column.type) === 'boolean'
      ? `${reference(column)}::text AS ${quoteIdentifier(column.name)}`
      : reference(column),
  );
  const conditions = page.filters.map(condition);
  const order = page.order.map(
    (key) => `${reference(find(key.column))} ${key.direction === 'asc' ? 'ASC' : 'DESC'}`,
  );
  const clauses = [
    `SELECT ${selected.join(', ')}`,
    `FROM ${qualifiedName(schema, table.name)} AS source`,
    ...(conditions.length === 0 ? [] : [`WHERE ${conditions.join(' AND ')}`]),
    ...(order.length === 0 ? [] : [`ORDER BY ${order.join(', ')}`]),
    `LIMIT ${bind(String(page.limit))} OFFSET ${bind(String(page.offset))}`,
  ];
  return { query: clauses.join(' '), params };
}
