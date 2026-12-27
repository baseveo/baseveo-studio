import { useCallback, useEffect, useState, type SubmitEvent } from 'react';

import { errorMessage, type ApiClient, type BucketSettings } from '../api/client';
import type { Bucket } from '../api/schemas';
import type { CopyText } from '../snippets/CopyButton';
import { BucketFiles } from './BucketFiles';
import { BucketPolicies } from './BucketPolicies';
import { BucketSettingsPanel, SettingsFields } from './BucketSettingsForm';
import { emptySettingsText, parseSettings, type SettingsText } from './bucketSettings';
import { saveWithLink } from './saveWithLink';

interface FilesPageProps {
  readonly client: ApiClient;
  /** The gateway as applications reach it, for links; null when it is not configured. */
  readonly apiURL?: string | null;
  /** Saves downloaded contents on the user's machine; replaced in tests. */
  readonly saveFile?: (contents: Blob, name: string) => void;
  /** Copies text to the clipboard; replaced in tests. */
  readonly copyText?: CopyText;
}

/** Buckets of the project beside the files of the selected one. */
export function FilesPage({
  client,
  apiURL = null,
  saveFile = saveWithLink,
  copyText,
}: FilesPageProps) {
  const [buckets, setBuckets] = useState<Bucket[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const [view, setView] = useState<'files' | 'policies'>('files');

  const loadBuckets = useCallback(async () => {
    try {
      const listed = await client.listBuckets();
      setBuckets(listed);
      setSelectedId((previous) =>
        listed.some((bucket) => bucket.id === previous) ? previous : (listed[0]?.id ?? null),
      );
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [client]);

  useEffect(() => {
    void loadBuckets();
  }, [loadBuckets]);

  async function createBucket(id: string, settings: BucketSettings): Promise<string | null> {
    try {
      await client.createBucket(id, settings);
    } catch (caught) {
      return errorMessage(caught);
    }
    setSelectedId(id);
    await loadBuckets();
    return null;
  }

  async function updateBucket(id: string, settings: BucketSettings): Promise<string | null> {
    try {
      await client.updateBucket(id, settings);
    } catch (caught) {
      return errorMessage(caught);
    }
    await loadBuckets();
    return null;
  }

  async function deleteBucket(id: string) {
    try {
      await client.deleteBucket(id);
      setPendingDelete(false);
      await loadBuckets();
    } catch (caught) {
      setPendingDelete(false);
      setError(errorMessage(caught));
    }
  }

  if (buckets === null) {
    return error === null ? <p>Loading buckets…</p> : <p role="alert">{error}</p>;
  }
  const selected = buckets.find((bucket) => bucket.id === selectedId);
  return (
    <div className="tables-page">
      <aside>
        <h2>Buckets</h2>
        <ul>
          {buckets.map((bucket) => (
            <li key={bucket.id}>
              <button
                type="button"
                aria-current={bucket.id === selectedId ? 'true' : undefined}
                onClick={() => {
                  setSelectedId(bucket.id);
                  setPendingDelete(false);
                  setError(null);
                }}
              >
                {bucket.id} {bucket.public && <small>public</small>}
              </button>
            </li>
          ))}
        </ul>
        <NewBucketForm onCreate={createBucket} />
      </aside>
      <div>
        {error !== null && <p role="alert">{error}</p>}
        {selected !== undefined && (
          <>
            <div className="actions">
              {pendingDelete ? (
                <>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => void deleteBucket(selected.id)}
                  >
                    Confirm bucket deletion
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDelete(false);
                    }}
                  >
                    Keep
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPendingDelete(true);
                    setError(null);
                  }}
                >
                  Delete bucket
                </button>
              )}
            </div>
            <BucketSettingsPanel
              key={`settings-${selected.id}`}
              bucket={selected}
              onSave={(settings) => updateBucket(selected.id, settings)}
            />
            <div className="actions" role="group" aria-label="Show">
              {(['files', 'policies'] as const).map((choice) => (
                <button
                  key={choice}
                  type="button"
                  aria-pressed={view === choice}
                  onClick={() => {
                    setView(choice);
                  }}
                >
                  {choice === 'files' ? 'Files' : 'Policies'}
                </button>
              ))}
            </div>
            {/* Kept behind the policies: uploads go on there, and may wait for an answer. */}
            <div hidden={view !== 'files'}>
              <BucketFiles
                key={selected.id}
                client={client}
                bucket={selected}
                apiURL={apiURL}
                saveFile={saveFile}
                copyText={copyText}
              />
            </div>
            {view === 'policies' && (
              <BucketPolicies key={selected.id} client={client} bucket={selected} />
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface NewBucketFormProps {
  /** Resolves to an error message to show, or null once the bucket exists. */
  readonly onCreate: (id: string, settings: BucketSettings) => Promise<string | null>;
}

function NewBucketForm({ onCreate }: NewBucketFormProps) {
  const [id, setId] = useState('');
  const [text, setText] = useState<SettingsText>(emptySettingsText);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseSettings(text);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    const failure = await onCreate(id, parsed.settings);
    setError(failure);
    if (failure === null) {
      setId('');
      setText(emptySettingsText);
    }
  }

  return (
    <form className="bucket-form" aria-label="New bucket" onSubmit={(event) => void submit(event)}>
      <label>
        New bucket name
        <input
          required
          value={id}
          onChange={(event) => {
            setId(event.target.value);
          }}
        />
      </label>
      <SettingsFields text={text} onChange={setText} />
      {error !== null && <p role="alert">{error}</p>}
      <button type="submit">Create bucket</button>
    </form>
  );
}
