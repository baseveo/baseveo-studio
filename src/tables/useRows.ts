/**
 * Reads the rows the grid shows, one request at a time.
 * @module
 */
import { useCallback, useEffect, useState } from 'react';

import { errorMessage, type ApiClient, type RowsRead } from '../api/client';
import type { Table } from '../api/schemas';
import { selectList, stableOrder, type RowQuery } from './rowQuery';

/** Rows on screen, with where they start in the table. */
export interface ShownRows extends RowsRead {
  readonly offset: number;
}

/** State of the grid's rows. */
export interface RowsState {
  /** The rows of the last request that succeeded: a refused filter leaves them. */
  readonly shown: ShownRows;
  readonly error: string | null;
  readonly loading: boolean;
  /** Reads the same page again. */
  readonly reload: () => void;
}

/** Reads the page of rows that query asks for. */
export type RowReader = (query: RowQuery, signal: AbortSignal) => Promise<RowsRead>;

/** Reads the rows of a table of the exposed schema, through the rest service. */
export function exposedRows(client: ApiClient, table: Table): RowReader {
  return (query, signal) =>
    client.readRows(
      table.name,
      {
        limit: query.pageSize,
        offset: (query.page - 1) * query.pageSize,
        filters: query.filters,
        order: stableOrder(query.order, table.primary_key),
        select: selectList(table.columns),
        count: 'estimated',
      },
      signal,
    );
}

const noRows: ShownRows = { rows: [], total: null, offset: 0 };

/**
 * The rows that query asks for. Only the last request counts: a new one, another reader or leaving
 * the table drops the answer of the one before, whichever comes first and whether it succeeded or not.
 */
export function useRows(read: RowReader, query: RowQuery): RowsState {
  const [shown, setShown] = useState(noRows);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [readings, setReadings] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const offset = (query.page - 1) * query.pageSize;
    setLoading(true);
    read(query, request.signal).then(
      (page) => {
        if (!request.signal.aborted) {
          setShown({ ...page, offset });
          setError(null);
          setLoading(false);
        }
      },
      (caught: unknown) => {
        if (!request.signal.aborted) {
          setError(errorMessage(caught));
          setLoading(false);
        }
      },
    );
    return () => {
      request.abort();
    };
  }, [read, query, readings]);

  const reload = useCallback(() => {
    setReadings((count) => count + 1);
  }, []);
  return { shown, error, loading, reload };
}
