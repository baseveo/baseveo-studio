import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { Policy, Table } from '../api/schemas';
import { PolicyEditor } from './PolicyEditor';
import { PolicyItem } from './PolicyItem';
import { dropPolicySql, type PolicyDraft, type PolicyTemplate } from './policySql';

interface ServicePoliciesProps {
  readonly client: ApiClient;
  /** The table of a service that policies open, such as storage.objects. */
  readonly schema: string;
  readonly table: string;
  readonly templates: readonly PolicyTemplate[];
  readonly templateFields?: ReactNode;
  readonly warningOf?: (draft: PolicyDraft) => string | null;
  /** Keeps the policies to change here; the others are shown apart, and left alone. */
  readonly concerns?: (policy: Policy) => boolean;
  /** What to say when no policy concerns this screen. */
  readonly none: string;
  /** Title of the others. */
  readonly othersTitle?: string;
}

/**
 * The policies of a service's table, whose row level security is always on. Every change runs as
 * the SQL that the editor shows first, and touches one policy.
 */
export function ServicePolicies({
  client,
  schema,
  table: tableName,
  templates,
  templateFields,
  warningOf,
  concerns = () => true,
  none,
  othersTitle = 'Other policies',
}: ServicePoliciesProps) {
  const [catalog, setCatalog] = useState<{
    readonly table: Table;
    readonly policies: readonly Policy[];
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /** The policy in the editor; null for a new one, undefined when it is closed. */
  const [editing, setEditing] = useState<Policy | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    const [tables, policies] = await Promise.all([
      client.listTables(schema),
      client.listPolicies(schema),
    ]);
    const table = tables.find(({ name }) => name === tableName);
    if (table === undefined) {
      throw new Error(`The project has no table ${schema}.${tableName}.`);
    }
    return { table, policies: policies.filter((policy) => policy.table === tableName) };
  }, [client, schema, tableName]);

  useEffect(() => {
    let current = true;
    load().then(
      (loaded) => {
        if (current) {
          setCatalog(loaded);
        }
      },
      (caught: unknown) => {
        if (current) {
          setLoadError(errorMessage(caught));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [load]);

  /** Runs sql, then reads the policies again; resolves to an error message, or null. */
  async function apply(sql: string): Promise<string | null> {
    try {
      await client.runQuery(sql);
    } catch (caught) {
      return errorMessage(caught);
    }
    try {
      setCatalog(await load());
    } catch (caught) {
      return `Saved, but the policies could not be read again: ${errorMessage(caught)}`;
    }
    return null;
  }

  async function drop(policy: Policy) {
    setWorking(true);
    setActionError(await apply(dropPolicySql(schema, policy)));
    setDeleting(null);
    setWorking(false);
  }

  if (loadError !== null) {
    return <p role="alert">{loadError}</p>;
  }
  if (catalog === null) {
    return <p>Loading policies…</p>;
  }
  const concerned = catalog.policies.filter(concerns);
  const others = catalog.policies.filter((policy) => !concerns(policy));
  return (
    <div className="policy-table">
      {!catalog.table.row_level_security && (
        <p className="warning">
          Row level security is off on {schema}.{tableName}: its policies are ignored.
        </p>
      )}
      {actionError !== null && <p role="alert">{actionError}</p>}
      <div className="actions">
        <button
          type="button"
          onClick={() => {
            setEditing(null);
          }}
        >
          New policy
        </button>
      </div>
      {concerned.length === 0 ? (
        <p className="muted">{none}</p>
      ) : (
        <ul className="policy-list">
          {concerned.map((policy) => (
            <PolicyItem
              key={policy.name}
              policy={policy}
              confirming={deleting === policy.name}
              working={working}
              onEdit={() => {
                setEditing(policy);
              }}
              onDelete={() => {
                setDeleting(policy.name);
              }}
              onConfirm={() => void drop(policy)}
              onCancel={() => {
                setDeleting(null);
              }}
            />
          ))}
        </ul>
      )}
      {editing !== undefined && (
        <PolicyEditor
          key={editing?.name ?? 'new'}
          schema={schema}
          table={catalog.table}
          original={editing}
          templates={templates}
          templateFields={templateFields}
          warningOf={warningOf}
          onCancel={() => {
            setEditing(undefined);
          }}
          onSave={async (sql) => {
            const failure = await apply(sql);
            if (failure === null) {
              setEditing(undefined);
            }
            return failure;
          }}
        />
      )}
      {others.length > 0 && (
        <details>
          <summary>
            {othersTitle} ({others.length})
          </summary>
          <ul className="policy-list">
            {others.map((policy) => (
              <PolicyItem key={policy.name} policy={policy} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
