import { useState } from 'react';

import { metadataChanges, parseMetadata, type Metadata } from './metadata';

interface MetadataEditorProps {
  readonly name: 'user_metadata' | 'app_metadata';
  readonly hint: string;
  readonly metadata: Metadata;
  readonly disabled: boolean;
  /** Receives the keys to set, and those to remove as null. */
  readonly onSave: (changes: Metadata) => void;
}

/** One of a user's metadata, as JSON text. Give it a key that changes with the metadata. */
export function MetadataEditor({ name, hint, metadata, disabled, onSave }: MetadataEditorProps) {
  const [text, setText] = useState(() => JSON.stringify(metadata, null, 2));
  const [error, setError] = useState<string | null>(null);

  function save() {
    const parsed = parseMetadata(text);
    if ('error' in parsed) {
      setError(parsed.error);
      return;
    }
    setError(null);
    const changes = metadataChanges(metadata, parsed.metadata);
    if (changes !== null) {
      onSave(changes);
    }
  }

  return (
    <fieldset>
      <legend>{name}</legend>
      <p className="muted">{hint}</p>
      <textarea
        aria-label={name}
        rows={6}
        spellCheck={false}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      {error !== null && <p role="alert">{error}</p>}
      <div className="actions">
        <button type="button" disabled={disabled} onClick={save}>
          Save {name}
        </button>
      </div>
    </fieldset>
  );
}
