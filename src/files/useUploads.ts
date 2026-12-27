/**
 * The files being uploaded to a bucket, one after the other.
 * @module
 */
import { useCallback, useRef, useState } from 'react';

import { ApiError, errorMessage, type ApiClient } from '../api/client';

/** A file on its way. */
export interface Upload {
  readonly id: number;
  /** The whole name it gets in the bucket. */
  readonly name: string;
  readonly file: File;
  /** exists waits for the user: a file already has this name. */
  readonly state: 'waiting' | 'sending' | 'exists' | 'failed' | 'done';
  /** The part sent, from 0 to 1; null when the host cannot tell. */
  readonly sent: number | null;
  readonly error: string | null;
}

/** The uploads, and what the user can do with them. */
export interface Uploads {
  readonly uploads: readonly Upload[];
  /** Uploads files into folder, which is empty or ends with a slash. */
  readonly add: (files: readonly File[], folder: string) => void;
  /** Sends a file again, over the one that has its name. */
  readonly replace: (upload: Upload) => void;
  readonly dismiss: (id: number) => void;
}

/** Uploads to bucket. onUploaded receives the name of each file that arrived. */
export function useUploads(
  client: ApiClient,
  bucket: string,
  onUploaded: (name: string) => void,
): Uploads {
  const [uploads, setUploads] = useState<readonly Upload[]>([]);
  const lastID = useRef(0);
  /** Ends when the uploads asked for so far have. */
  const queue = useRef(Promise.resolve());
  const uploaded = useRef(onUploaded);
  uploaded.current = onUploaded;

  const change = useCallback((id: number, changes: Partial<Upload>) => {
    setUploads((all) =>
      all.map((upload) => (upload.id === id ? { ...upload, ...changes } : upload)),
    );
  }, []);

  function send({ id, name, file }: Upload, upsert: boolean) {
    queue.current = queue.current.then(async () => {
      change(id, { state: 'sending' });
      try {
        await client.uploadObject(bucket, name, file, {
          upsert,
          onProgress(sent) {
            change(id, { sent });
          },
        });
        change(id, { state: 'done', sent: 1 });
        uploaded.current(name);
      } catch (caught) {
        const exists = caught instanceof ApiError && caught.reason === 'object_exists';
        change(id, {
          state: exists ? 'exists' : 'failed',
          error: exists ? null : errorMessage(caught),
        });
      }
    });
  }

  return {
    uploads,
    add(files, folder) {
      const added = files.map((file): Upload => {
        lastID.current += 1;
        return {
          id: lastID.current,
          name: folder + file.name,
          file,
          state: 'waiting',
          sent: null,
          error: null,
        };
      });
      setUploads((all) => [...all.filter((upload) => upload.state !== 'done'), ...added]);
      for (const upload of added) {
        send(upload, false);
      }
    },
    replace(upload) {
      change(upload.id, { state: 'waiting', sent: null });
      send(upload, true);
    },
    dismiss(id) {
      setUploads((all) => all.filter((upload) => upload.id !== id));
    },
  };
}
