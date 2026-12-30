import { useMemo } from 'react';

import type { ApiClient } from '../api/client';
import type { ForeignKey, Table } from '../api/schemas';
import { boxWidth, headerHeight, layOutSchema, rowHeight } from './schemaLayout';
import { SchemaSelect } from './SchemaSelect';
import { useTables } from './useTables';

interface SchemaPageProps {
  readonly client: ApiClient;
  /** The schema shown. */
  readonly schema: string;
  /** The schema that the API exposes. */
  readonly exposedSchema: string;
  /** The href of a table in the table editor. */
  readonly tableHref: (table: string) => string;
  /** Opens a table in the table editor. */
  readonly onOpenTable: (table: string) => void;
  readonly onSchemaChange: (schema: string) => void;
}

/** "→ projects.id", or "→ auth.users.id" for a table of another schema. */
function referenceLabel(schema: string, key: ForeignKey): string {
  const table =
    key.referenced_schema === schema
      ? key.referenced_table
      : `${key.referenced_schema}.${key.referenced_table}`;
  return `→ ${table}.${key.referenced_columns.join(', ')}`;
}

/** The reference a column starts, if it is the first column of a foreign key. */
function referenceOf(table: Table, column: string): ForeignKey | undefined {
  return table.foreign_keys.find((key) => key.columns[0] === column);
}

/** The tables of a schema and the references between them (studio #3). */
export function SchemaPage({
  client,
  schema,
  exposedSchema,
  tableHref,
  onOpenTable,
  onSchemaChange,
}: SchemaPageProps) {
  const { tables, error } = useTables(client, schema);

  const layout = useMemo(
    () => (tables === null ? null : layOutSchema(schema, tables)),
    [schema, tables],
  );

  return (
    <section className="schema-page" aria-labelledby="schema-title">
      <header className="screen-header">
        <h2 id="schema-title">Schema {schema}</h2>
        <SchemaSelect
          client={client}
          value={schema}
          exposedSchema={exposedSchema}
          onChange={onSchemaChange}
        />
        <p>
          Each table, with its primary key (<span className="schema-key">key</span>) and its
          references to other tables. A referenced table stands to the left of the tables that
          reference it.
        </p>
      </header>
      {error !== null && <p role="alert">{error}</p>}
      {error === null && layout === null && <p>Loading the schema…</p>}
      {layout?.boxes.length === 0 && <p>There is no table in {schema}.</p>}
      {layout !== null && (
        <div className="schema-canvas">
          <div className="schema-diagram" style={{ width: layout.width, height: layout.height }}>
            <svg
              className="schema-links"
              width={layout.width}
              height={layout.height}
              aria-hidden="true"
            >
              {layout.links.map((link) => (
                <path key={link.name} d={link.path} />
              ))}
            </svg>
            {layout.boxes.map((box) => (
              <article
                key={box.table.name}
                className="schema-table"
                aria-label={`Table ${box.table.name}`}
                style={{ left: box.x, top: box.y, width: boxWidth, height: box.height }}
              >
                <h3 style={{ height: headerHeight }}>
                  <a
                    href={tableHref(box.table.name)}
                    onClick={(event) => {
                      if (
                        event.button === 0 &&
                        !event.metaKey &&
                        !event.ctrlKey &&
                        !event.shiftKey
                      ) {
                        event.preventDefault();
                        onOpenTable(box.table.name);
                      }
                    }}
                  >
                    {box.table.name}
                  </a>
                  {box.table.kind !== 'table' && <small>{box.table.kind.replace('_', ' ')}</small>}
                </h3>
                <ul>
                  {box.table.columns.map((column) => {
                    const reference = referenceOf(box.table, column.name);
                    return (
                      <li key={column.name} style={{ height: rowHeight }}>
                        <span className="schema-column">
                          {box.table.primary_key.includes(column.name) && (
                            <span className="schema-key" title="Primary key">
                              key
                            </span>
                          )}
                          {column.name}
                        </span>
                        {reference === undefined ? (
                          <small>{column.type}</small>
                        ) : (
                          <small className="schema-reference">
                            {referenceLabel(schema, reference)}
                          </small>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
