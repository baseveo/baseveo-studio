import { useState, type SubmitEvent } from 'react';

import { folderNameError } from './folderTree';

interface NewFolderFormProps {
  readonly onCreate: (name: string) => void;
  readonly onCancel: () => void;
}

/** Names a folder. It exists on this screen alone until a file is uploaded into it. */
export function NewFolderForm({ onCreate, onCancel }: NewFolderFormProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const refused = folderNameError(name);
    setError(refused);
    if (refused === null) {
      onCreate(name);
    }
  }

  return (
    <form className="actions" aria-label="New folder" onSubmit={submit}>
      <label>
        Folder name{' '}
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </label>
      <button type="submit">Create folder</button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      {error !== null && <p role="alert">{error}</p>}
    </form>
  );
}
