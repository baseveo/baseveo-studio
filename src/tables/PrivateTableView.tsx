import { Table2 } from 'lucide-react';
import { useMemo } from 'react';

import type { ApiClient } from '../api/client';
import type { Table } from '../api/schemas';
import { FilterBar } from './FilterBar';
import { Pager } from './Pager';
import { privateRows } from './privateRows';
import { Value } from './RowGrid';
import type { RowQuery } from './rowQuery';
import { SortHeader } from './SortHeader';
import { useRows } from './useRows';

interface PrivateTableViewProps {
  readonly client: ApiClient;
  readonly schema: string;
  readonly table: Table;
  /** The filters, sort and page shown. */
  readonly query: RowQuery;
  readonly onQueryChange: (query: RowQuery) => void;
}

/** Rows of a table that the API does not expose, a page at a time, without any way to edit them. */
export function PrivateTableView({
  client,
  schema,
  table,
  query,
  onQueryChange,
}: PrivateTableViewProps) {
  const read = useMemo(() => privateRows(client, schema, table), [client, schema, table]);
  const { shown, error, loading } = useRows(read, query);
  const settled = !loading && error === null;

  return (
    <section className="table-view" aria-label={`Table ${table.name}`}>
      <header className="table-header">
        <h2>
          <Table2 size={21} aria-hidden="true" />
          {table.name}
        </h2>
        <p>Read only</p>
      </header>

      <FilterBar
        columns={table.columns}
        filters={query.filters}
        error={error}
        onChange={(filters) => {
          onQueryChange({ ...query, filters, page: 1 });
        }}
      />

      {shown.truncated === true && (
        <p role="status">
          Only the first {shown.rows.length} rows of this page are shown: the others exceed what the
          server sends at once. Show fewer rows per page to see them.
        </p>
      )}
      <div className="grid">
        <table>
          <thead>
            <tr>
              {table.columns.map((column) => (
                <SortHeader
                  key={column.name}
                  column={column}
                  order={query.order}
                  onSort={(order) => {
                    onQueryChange({ ...query, order, page: 1 });
                  }}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.rows.map((row, index) => (
              // Rows without a key have no identity but their place.
              <tr key={index}>
                {table.columns.map((column) => {
                  const value = row[column.name];
                  return (
                    <td key={column.name} className={value === null ? 'null' : undefined}>
                      <Value column={column.name} value={value} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {settled && shown.rows.length === 0 && <p>No rows.</p>}
      </div>
      {/* Not under a refusal, where it would say that there are no rows. */}
      {(settled || shown.rows.length > 0) && (
        <Pager shown={shown} query={query} loading={loading} onChange={onQueryChange} />
      )}
    </section>
  );
}
