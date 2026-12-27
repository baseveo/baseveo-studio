/**
 * Reads every name under a folder, which is how its subfolders are found.
 * @module
 */
import { useCallback, useEffect, useState } from 'react';

import { errorMessage, type ApiClient } from '../api/client';
import type { StoredObject } from '../api/schemas';

/** Names per request: the most the storage service gives. */
const namesPerRequest = 1000;
/** Requests before asking whether to go on: a bucket can hold millions of files. */
const requestsAtOnce = 10;

/** State of a folder. */
export interface FolderState {
  /** The files read, in the folder and below; null until there are some to show. */
  readonly objects: readonly StoredObject[] | null;
  /** Whether files remain to read, so that a subfolder may be missing. */
  readonly partial: boolean;
  readonly error: string | null;
  readonly loading: boolean;
  /** Reads on, when the folder is partial. */
  readonly readMore: () => void;
  /** Reads the folder again. */
  readonly reload: () => void;
}

/** The files of bucket whose name starts with folder. Nothing is read while folder is null. */
export function useFolder(client: ApiClient, bucket: string, folder: string | null): FolderState {
  const [read, setRead] = useState<{
    readonly folder: string;
    readonly objects: readonly StoredObject[];
    readonly partial: boolean;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [readings, setReadings] = useState(0);
  const [allowed, setAllowed] = useState({ folder, requests: requestsAtOnce });
  const requests = allowed.folder === folder ? allowed.requests : requestsAtOnce;

  useEffect(() => {
    if (folder === null) {
      return;
    }
    const request = new AbortController();
    async function readFolder(prefix: string) {
      const objects: StoredObject[] = [];
      let after: string | null = null;
      for (let count = 0; count < requests; count += 1) {
        const page = await client.listObjects(
          bucket,
          { prefix, search: '', sort: 'name', direction: 'asc', limit: namesPerRequest, after },
          request.signal,
        );
        objects.push(...page.objects);
        after = page.next_after;
        if (after === null) {
          break;
        }
      }
      return { folder: prefix, objects, partial: after !== null };
    }
    setLoading(true);
    readFolder(folder).then(
      (result) => {
        if (!request.signal.aborted) {
          setRead(result);
          setError(null);
          setLoading(false);
        }
      },
      (caught: unknown) => {
        if (!request.signal.aborted) {
          setError(errorMessage(caught));
          setLoading(false);
        }
      },
    );
    return () => {
      request.abort();
    };
  }, [client, bucket, folder, requests, readings]);

  const reload = useCallback(() => {
    setReadings((count) => count + 1);
  }, []);
  // What another folder holds is not shown under this one's name.
  const current = read?.folder === folder ? read : null;
  return {
    objects: current?.objects ?? null,
    partial: current?.partial ?? false,
    error,
    loading,
    readMore() {
      setAllowed({ folder, requests: requests + requestsAtOnce });
    },
    reload,
  };
}
