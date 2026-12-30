import { Plus, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import { SchemaSelect } from '../schema/SchemaSelect';
import { useTables } from '../schema/useTables';
import { PrivateTableView } from './PrivateTableView';
import { parseRowQuery, writeRowQuery } from './rowQuery';
import { TableCreate } from './TableCreate';
import { TableList } from './TableList';
import { TableView } from './TableView';

interface TablesPageProps {
  readonly client: ApiClient;
  /** The schema whose tables are listed. */
  readonly schema: string;
  /** The schema that the API exposes, the only one whose tables are edited here. */
  readonly exposedSchema: string;
  /** The table to open, from the URL; null opens the first one. */
  readonly selectedName: string | null;
  /** The filters, sort and page of the table, as the URL writes them. */
  readonly query: string;
  /** Opens a table, or the first one for null, with the filters, sort and page of query. */
  readonly onOpen: (name: string | null, query: string) => void;
  readonly onSchemaChange: (schema: string) => void;
  /** The screen where policies are written, and how to go there. */
  readonly policiesHref: string;
  readonly onOpenPolicies: () => void;
  /** Hears which table has edits that are not saved, or null when none has. */
  readonly onUnsaved: (table: string | null) => void;
}

/**
 * Table editor: the tables of a schema beside the rows of the selected one, which are read only
 * outside the exposed schema.
 */
export function TablesPage({
  client,
  schema,
  exposedSchema,
  selectedName,
  query,
  onOpen,
  onSchemaChange,
  policiesHref,
  onOpenPolicies,
  onUnsaved,
}: TablesPageProps) {
  const { tables, error, replaceTables } = useTables(client, schema);
  // Both belong to the schema they were made in: going to another one drops them.
  const [search, setSearch] = useState({ schema, text: '' });
  const [creatingIn, setCreatingIn] = useState<string | null>(null);
  const searched = search.schema === schema ? search.text : '';
  const exposed = schema === exposedSchema;
  /** The schema on screen, null once the page is left. */
  const shown = useRef<string | null>(schema);
  const rowQuery = useMemo(() => parseRowQuery(query), [query]);

  const selected =
    selectedName === null ? tables?.[0] : tables?.find((table) => table.name === selectedName);
  const openedName = selected?.name ?? null;
  const reportUnsaved = useCallback(
    (unsaved: boolean) => {
      onUnsaved(unsaved ? openedName : null);
    },
    [onUnsaved, openedName],
  );

  useEffect(() => {
    shown.current = schema;
    return () => {
      shown.current = null;
    };
  }, [schema]);

  /** Reads the tables again after a change to one of them, and opens it under the name it has now. */
  async function structureChanged(name: string | null, previous: string | null) {
    try {
      const listed = await client.listTables(schema);
      // The user may have gone to another screen or schema in the meantime.
      if (shown.current === schema) {
        replaceTables(listed);
        setCreatingIn(null);
        if (name !== previous) {
          onOpen(name, '');
        }
      }
      return null;
    } catch (caught) {
      return `The SQL has run, but the tables could not be read again: ${errorMessage(caught)}`;
    }
  }

  const visibleTables =
    tables?.filter((t) => t.name.toLowerCase().includes(searched.trim().toLowerCase())) ?? [];
  return (
    <div className="tables-page">
      <aside>
        <h2>Tables</h2>
        <SchemaSelect
          client={client}
          value={schema}
          exposedSchema={exposedSchema}
          onChange={onSchemaChange}
        />
        <div className="table-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search tables"
            placeholder="Search tables"
            value={searched}
            onChange={(e) => {
              setSearch({ schema, text: e.target.value });
            }}
          />
        </div>
        {exposed && tables !== null && (
          <button
            type="button"
            onClick={() => {
              setCreatingIn(schema);
            }}
          >
            <Plus size={15} aria-hidden="true" /> New table
          </button>
        )}
        {tables === null ? (
          error === null && <p>Loading tables…</p>
        ) : visibleTables.length === 0 && tables.length > 0 ? (
          <p role="status">No matching tables.</p>
        ) : (
          <TableList
            tables={visibleTables}
            selectedName={selected?.name ?? null}
            onSelect={(name) => {
              // Filters and sort name columns of the table that is left.
              onOpen(name, '');
            }}
          />
        )}
      </aside>
      {error !== null && <p role="alert">{error}</p>}
      {tables !== null && selected === undefined && selectedName !== null && (
        <p role="alert">
          There is no table {selectedName} in {schema}.
        </p>
      )}
      {selected !== undefined && !exposed && (
        <PrivateTableView
          key={JSON.stringify([schema, selected.name])}
          client={client}
          schema={schema}
          table={selected}
          query={rowQuery}
          onQueryChange={(next) => {
            onOpen(selected.name, writeRowQuery(next));
          }}
        />
      )}
      {selected !== undefined && exposed && (
        <TableView
          key={JSON.stringify([schema, selected.name])}
          client={client}
          schema={schema}
          table={selected}
          query={rowQuery}
          onUnsaved={reportUnsaved}
          onStructureChanged={(name) => structureChanged(name, selected.name)}
          onQueryChange={(next) => {
            onOpen(selected.name, writeRowQuery(next));
          }}
        />
      )}
      {exposed && creatingIn === schema && (
        <TableCreate
          client={client}
          schema={schema}
          policiesHref={policiesHref}
          onOpenPolicies={onOpenPolicies}
          onCreated={(name) => structureChanged(name, null)}
          onClose={() => {
            setCreatingIn(null);
          }}
        />
      )}
    </div>
  );
}
