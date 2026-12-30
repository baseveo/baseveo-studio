import { useEffect, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';

interface SchemaSelectProps {
  readonly client: ApiClient;
  /** The schema on screen. */
  readonly value: string;
  /** The schema that the API exposes. */
  readonly exposedSchema: string;
  readonly onChange: (schema: string) => void;
}

/** Picks the schema on screen, and says when the API does not expose it. */
export function SchemaSelect({ client, value, exposedSchema, onChange }: SchemaSelectProps) {
  const [schemas, setSchemas] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    client.listSchemas().then(
      (listed) => {
        if (current) {
          setSchemas(listed);
          setError(null);
        }
      },
      (caught: unknown) => {
        if (current) {
          setError(errorMessage(caught));
        }
      },
    );
    return () => {
      current = false;
    };
  }, [client]);

  // The schema of an address stays selected, even when the database has none of that name.
  const others = [...new Set([...schemas, value])].filter((name) => name !== exposedSchema);
  return (
    <div className="schema-select">
      <label>
        Schema
        <select
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        >
          <optgroup label="Exposed by the API">
            <option value={exposedSchema}>{exposedSchema}</option>
          </optgroup>
          {others.length > 0 && (
            <optgroup label="Not exposed, read only">
              {others.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </label>
      {value !== exposedSchema && (
        <p>The API does not expose this schema: Studio shows it read only.</p>
      )}
      {error !== null && <p role="status">The other schemas could not be listed: {error}</p>}
    </div>
  );
}
