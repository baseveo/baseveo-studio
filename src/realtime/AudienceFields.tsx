import type { Table } from '../api/schemas';
import { ownerColumn } from '../policies/policySql';
import { defaultTopicColumn, type Audience } from './channelPolicies';

interface AudienceFieldsProps {
  readonly schema: string;
  /** The tables that can list members. */
  readonly tables: readonly Table[];
  readonly audience: Audience;
  readonly onChange: (audience: Audience) => void;
}

/** Whom the templates of a new policy let in, and on which topics. */
export function AudienceFields({ schema, tables, audience, onChange }: AudienceFieldsProps) {
  const text = audience.kind === 'signed-in' ? audience.topic : audience.prefix;
  const members =
    audience.kind === 'members' ? tables.find(({ name }) => name === audience.table) : undefined;

  function membersOf(table: Table, prefix: string): Audience {
    return {
      kind: 'members',
      prefix,
      schema,
      table: table.name,
      topicColumn: defaultTopicColumn(table),
      userColumn: ownerColumn(table.columns) ?? '',
    };
  }

  function choose(kind: string) {
    const [table] = tables;
    if (kind === 'signed-in') {
      onChange({ kind, topic: text });
    } else if (kind === 'own') {
      onChange({ kind, prefix: text });
    } else if (table !== undefined) {
      onChange(membersOf(table, text));
    }
  }

  return (
    <fieldset>
      <legend>Channel of the templates below</legend>
      <div className="policy-fields">
        <label>
          Who
          <select
            value={audience.kind}
            onChange={(event) => {
              choose(event.target.value);
            }}
          >
            <option value="signed-in">Signed-in users</option>
            <option value="own">The user whose ID ends the topic</option>
            <option value="members" disabled={tables.length === 0}>
              The members that a table lists
            </option>
          </select>
        </label>
        <label>
          {audience.kind === 'signed-in' ? 'Topic' : 'Start of the topic'}
          <input
            value={text}
            onChange={(event) => {
              const value = event.target.value;
              onChange(
                audience.kind === 'signed-in'
                  ? { ...audience, topic: value }
                  : { ...audience, prefix: value },
              );
            }}
          />
        </label>
      </div>
      {audience.kind === 'members' && (
        <>
          <div className="policy-fields">
            <label>
              Table of members
              <select
                value={audience.table}
                onChange={(event) => {
                  const table = tables.find(({ name }) => name === event.target.value);
                  if (table !== undefined) {
                    onChange(membersOf(table, audience.prefix));
                  }
                }}
              >
                {tables.map(({ name }) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            {(
              [
                ['End of the topic', 'topicColumn'],
                ['User ID', 'userColumn'],
              ] as const
            ).map(([label, field]) => (
              <label key={field}>
                {label}
                <select
                  value={audience[field]}
                  onChange={(event) => {
                    onChange({ ...audience, [field]: event.target.value });
                  }}
                >
                  {members?.columns.map(({ name }) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p className="muted">
            The policy reads {audience.table} as the user who joins: they must be granted SELECT on
            it, and its own policies must let them see their row.
          </p>
        </>
      )}
    </fieldset>
  );
}
