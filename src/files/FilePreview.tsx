import { useEffect, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { StoredObject } from '../api/schemas';
import { baseName } from './folderTree';

/** The largest text shown, in bytes: more would freeze the page. */
const largestText = 1024 * 1024;
/** The largest image or PDF read for its preview alone. */
const largestDocument = 50 * 1024 * 1024;

type Kind = 'image' | 'pdf' | 'text';

/** What a file can be shown as, or null for its details alone. */
export function previewKind({ content_type: contentType, size }: StoredObject): Kind | null {
  const type = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (type.startsWith('text/') || type === 'application/json') {
    return size <= largestText ? 'text' : null;
  }
  if (size > largestDocument) {
    return null;
  }
  if (type.startsWith('image/')) {
    return 'image';
  }
  return type === 'application/pdf' ? 'pdf' : null;
}

interface FilePreviewProps {
  readonly client: ApiClient;
  readonly file: StoredObject;
}

/**
 * Shows a file from its contents, read like any download: no link is made, so a private bucket
 * stays private. Someone else's file never runs in Studio: an image runs no script, a text is
 * shown as it is, and the frame of a PDF is sandboxed.
 */
export function FilePreview({ client, file }: FilePreviewProps) {
  const kind = previewKind(file);
  const { bucket, name, updated_at: version } = file;
  const [shown, setShown] = useState<{ readonly url: string } | { readonly text: string } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (kind === null) {
      return;
    }
    let current = true;
    let url: string | null = null;
    async function read() {
      const contents = await client.downloadObject(bucket, name);
      if (kind === 'text') {
        const text = await contents.text();
        if (current) {
          setShown({ text });
        }
      } else if (current) {
        // Whatever the answer calls it, the frame only takes it as a PDF.
        url = URL.createObjectURL(
          kind === 'pdf' ? new Blob([contents], { type: 'application/pdf' }) : contents,
        );
        setShown({ url });
      }
    }
    setShown(null);
    setError(null);
    read().catch((caught: unknown) => {
      if (current) {
        setError(errorMessage(caught));
      }
    });
    return () => {
      current = false;
      if (url !== null) {
        URL.revokeObjectURL(url);
      }
    };
  }, [client, bucket, name, version, kind]);

  if (kind === null) {
    return null;
  }
  if (error !== null) {
    return <p role="alert">{error}</p>;
  }
  if (shown === null) {
    return <p>Loading the preview…</p>;
  }
  if ('text' in shown) {
    return <pre aria-label="Preview">{shown.text}</pre>;
  }
  return kind === 'image' ? (
    <img className="preview" src={shown.url} alt={`Preview of ${baseName(name)}`} />
  ) : (
    <>
      <iframe
        className="preview"
        title={`Preview of ${baseName(name)}`}
        sandbox=""
        src={shown.url}
      />
      <p className="muted">
        The preview runs no script, and some browsers then refuse to show a PDF: download it to read
        it.
      </p>
    </>
  );
}
