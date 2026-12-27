import { useEffect, useState, type SubmitEvent } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { Bucket, StoredObject } from '../api/schemas';
import { CopyButton, type CopyText } from '../snippets/CopyButton';
import { SidePanel } from '../tables/SidePanel';
import { FilePreview } from './FilePreview';
import { baseName } from './folderTree';
import { formatSize } from './formatSize';
import { completeSignedURL, expiries, parseExpiry, publicURL } from './links';

interface FilePanelProps {
  readonly client: ApiClient;
  readonly bucket: Bucket;
  readonly file: StoredObject;
  /** The gateway as applications reach it, for links; null when it is not configured. */
  readonly apiURL: string | null;
  readonly onDownload: (file: StoredObject) => Promise<void>;
  /** The bucket changed: the file to show from now on, or null when it is deleted. */
  readonly onChange: (file: StoredObject | null) => void;
  readonly onClose: () => void;
  readonly copyText?: CopyText | undefined;
}

/** One file: its details, a preview, and what can be done with it. */
export function FilePanel({
  client,
  bucket,
  file,
  apiURL,
  onDownload,
  onChange,
  onClose,
  copyText,
}: FilePanelProps) {
  const [details, setDetails] = useState(file);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState(file.name);
  const [expiry, setExpiry] = useState(String(expiries[0].seconds));
  const [seconds, setSeconds] = useState('');
  const [signed, setSigned] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let current = true;
    client.getObjectInfo(file.bucket, file.name).then(
      (read) => {
        if (current) {
          setDetails(read);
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
  }, [client, file.bucket, file.name]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  async function sign(event: SubmitEvent<HTMLFormElement>, api: string) {
    event.preventDefault();
    setSigned(null);
    const lifetime = parseExpiry(expiry === '' ? seconds : expiry);
    if ('error' in lifetime) {
      setError(lifetime.error);
      return;
    }
    await run(async () => {
      const path = await client.signObject(bucket.id, file.name, lifetime.seconds);
      setSigned(completeSignedURL(api, path));
    });
  }

  const elsewhere = target !== '' && target !== file.name;
  return (
    <SidePanel title={baseName(file.name)} onClose={onClose}>
      {error !== null && <p role="alert">{error}</p>}
      <FilePreview client={client} file={file} />
      <dl className="record">
        <div>
          <dt>Path</dt>
          <dd>{details.name}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{formatSize(details.size)}</dd>
        </div>
        <div>
          <dt>Type</dt>
          <dd>{details.content_type}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{new Date(details.created_at).toLocaleString('en-US')}</dd>
        </div>
        <div>
          <dt>Modified</dt>
          <dd>{new Date(details.updated_at).toLocaleString('en-US')}</dd>
        </div>
        {details.cache_control !== undefined && details.cache_control !== null && (
          <div>
            <dt>Cache-Control</dt>
            <dd>{details.cache_control}</dd>
          </div>
        )}
        {details.user_metadata !== undefined && Object.keys(details.user_metadata).length > 0 && (
          <div>
            <dt>Metadata</dt>
            <dd>{JSON.stringify(details.user_metadata)}</dd>
          </div>
        )}
      </dl>

      <div className="actions">
        <button type="button" disabled={busy} onClick={() => void run(() => onDownload(file))}>
          Download
        </button>
      </div>

      <fieldset>
        <legend>Rename, move or copy</legend>
        <label>
          Path in the bucket
          <input
            value={target}
            onChange={(event) => {
              setTarget(event.target.value);
            }}
          />
        </label>
        <div className="actions">
          <button
            type="button"
            disabled={busy || !elsewhere}
            onClick={() =>
              void run(async () => {
                onChange(await client.moveObject(bucket.id, file.name, target));
              })
            }
          >
            Move
          </button>
          <button
            type="button"
            disabled={busy || !elsewhere}
            onClick={() =>
              void run(async () => {
                onChange(await client.copyObject(bucket.id, file.name, target));
              })
            }
          >
            Copy
          </button>
        </div>
      </fieldset>

      <fieldset>
        <legend>Links</legend>
        {apiURL === null ? (
          <p>Links need the API’s public URL: set STUDIO_PUBLIC_API_URL on Studio’s container.</p>
        ) : (
          <>
            {bucket.public && (
              <p>
                Public URL{' '}
                <CopyButton
                  text={publicURL(apiURL, bucket.id, file.name)}
                  label="public URL"
                  copyText={copyText}
                />
              </p>
            )}
            <form
              className="actions"
              aria-label="Signed URL"
              onSubmit={(event) => void sign(event, apiURL)}
            >
              <label>
                Signed URL for
                <select
                  value={expiry}
                  onChange={(event) => {
                    setExpiry(event.target.value);
                  }}
                >
                  {expiries.map((choice) => (
                    <option key={choice.seconds} value={choice.seconds}>
                      {choice.label}
                    </option>
                  ))}
                  <option value="">Other…</option>
                </select>
              </label>
              {expiry === '' && (
                <label>
                  Seconds
                  <input
                    inputMode="numeric"
                    value={seconds}
                    onChange={(event) => {
                      setSeconds(event.target.value);
                    }}
                  />
                </label>
              )}
              <button type="submit" disabled={busy}>
                Create signed URL
              </button>
            </form>
            <p className="muted">
              Anyone who has a signed URL reads the file until it expires, or until the file is
              replaced or deleted.
            </p>
            {signed !== null && (
              <p>
                <code className="signed-url">{signed}</code>{' '}
                <CopyButton text={signed} label="signed URL" copyText={copyText} />
              </p>
            )}
          </>
        )}
      </fieldset>

      <div className="actions">
        {deleting ? (
          <>
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await client.deleteObject(bucket.id, file.name);
                  onChange(null);
                })
              }
            >
              Confirm deletion
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleting(false);
              }}
            >
              Keep
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              setDeleting(true);
            }}
          >
            Delete
          </button>
        )}
      </div>
    </SidePanel>
  );
}
