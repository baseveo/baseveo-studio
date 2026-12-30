/**
 * The tables of the schema on screen, for the screens that can go from one schema to another.
 * @module
 */
import { useCallback, useEffect, useState } from 'react';

import { ApiError, errorMessage, type ApiClient } from '../api/client';
import type { Table } from '../api/schemas';

interface Answer {
  readonly client: ApiClient;
  readonly schema: string;
  readonly tables: Table[] | null;
  readonly error: string | null;
}

/** Tables of a schema: both are null until the catalog has answered. */
export interface TablesState {
  readonly tables: Table[] | null;
  readonly error: string | null;
  /** Shows tables read again since, unless another schema is on screen by then. */
  readonly replaceTables: (tables: Table[]) => void;
}

/**
 * Reads the tables of schema. What it returns is always of the schema asked for: the tables of the
 * former one are gone at once, and its late answer is dropped.
 */
export function useTables(client: ApiClient, schema: string): TablesState {
  const [answer, setAnswer] = useState<Answer | null>(null);

  useEffect(() => {
    let current = true;
    client.listTables(schema).then(
      (tables) => {
        if (current) {
          setAnswer({ client, schema, tables, error: null });
        }
      },
      (caught: unknown) => {
        if (current) {
          const unknown = caught instanceof ApiError && caught.reason === 'unknown_schema';
          const error = unknown ? `There is no schema ${schema}.` : errorMessage(caught);
          setAnswer({ client, schema, tables: null, error });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [client, schema]);

  const replaceTables = useCallback(
    (tables: Table[]) => {
      setAnswer((shown) =>
        shown?.client === client && shown.schema === schema
          ? { client, schema, tables, error: null }
          : shown,
      );
    },
    [client, schema],
  );
  const shown = answer?.client === client && answer.schema === schema ? answer : null;
  return { tables: shown?.tables ?? null, error: shown?.error ?? null, replaceTables };
}
