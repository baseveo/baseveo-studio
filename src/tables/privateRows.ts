/**
 * Reads the rows of a table that the API does not expose, through the meta service and with the
 * rights of its database user. It changes nothing: neither the rights, nor the policies, nor what
 * the rest service exposes.
 * @module
 */
import { ApiError, type ApiClient } from '../api/client';
import type { Table } from '../api/schemas';
import { selectStatement } from '../database/selectSql';
import { stableOrder } from './rowQuery';
import type { RowReader } from './useRows';

/** Reads the rows of table, of schema, in a transaction that cannot write. */
export function privateRows(client: ApiClient, schema: string, table: Table): RowReader {
  return async (query, signal) => {
    const statement = selectStatement(schema, table, {
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
      filters: query.filters,
      order: stableOrder(query.order, table.primary_key),
    });
    let results;
    try {
      results = await client.runStatements(
        [
          // A view may call a function that writes.
          { query: 'SET TRANSACTION READ ONLY', params: [] },
          // Rows that a policy hides are an error, which an empty table is not.
          { query: 'SET LOCAL row_security = off', params: [] },
          statement,
        ],
        signal,
      );
    } catch (caught) {
      if (caught instanceof ApiError && caught.reason === 'insufficient_privilege') {
        throw new ApiError(
          caught.status,
          caught.code,
          `Access denied: Studio's database user may not read ${schema}.${table.name} (${caught.message}).`,
          { reason: caught.reason },
        );
      }
      throw caught;
    }
    const result = results.at(-1);
    return {
      rows: (result?.rows ?? []).map((values) =>
        Object.fromEntries(
          table.columns.map((column, index) => [column.name, values[index] ?? null]),
        ),
      ),
      total: query.filters.length === 0 ? table.estimated_rows : null,
      truncated: result?.truncated ?? false,
    };
  };
}
