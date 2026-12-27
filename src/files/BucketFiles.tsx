import { useCallback, useEffect, useState } from 'react';

import { errorMessage, type ApiClient, type ObjectOrder } from '../api/client';
import type { Bucket, StoredObject } from '../api/schemas';
import type { CopyText } from '../snippets/CopyButton';
import { FilePanel } from './FilePanel';
import { FileTable } from './FileTable';
import { baseName, folderContents, folderTrail, sortFiles } from './folderTree';
import { NewFolderForm } from './NewFolderForm';
import { UploadList } from './UploadList';
import { filesPerPage, firstFiles, useFiles, type FileQuery } from './useFiles';
import { useFolder } from './useFolder';
import { useUploads } from './useUploads';

interface BucketFilesProps {
  readonly client: ApiClient;
  readonly bucket: Bucket;
  readonly apiURL: string | null;
  readonly saveFile: (contents: Blob, name: string) => void;
  readonly copyText?: CopyText | undefined;
}

/**
 * What one bucket holds, a folder at a time. A search, or asking for the subfolders too, lists the
 * files below the folder instead, found and sorted by the storage service.
 */
export function BucketFiles({ client, bucket, apiURL, saveFile, copyText }: BucketFilesProps) {
  const [query, setQuery] = useState(firstFiles);
  const [deep, setDeep] = useState(false);
  /** Page of the folder; the pages of a search are in query. */
  const [page, setPage] = useState(0);
  const [created, setCreated] = useState<readonly string[]>([]);
  const [naming, setNaming] = useState(false);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const [opened, setOpened] = useState<StoredObject | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Why the last download or deletion failed. */
  const [actionError, setActionError] = useState<string | null>(null);

  const folder = query.prefix;
  const flat = deep || query.search !== '';
  const found = useFiles(client, bucket.id, flat ? query : null);
  const tree = useFolder(client, bucket.id, flat ? null : folder);
  const uploads = useUploads(client, bucket.id, (name) => {
    // The storage service now has the folder.
    setCreated((paths) => paths.filter((path) => !name.startsWith(path)));
    reload();
  });
  const list = flat ? found : tree;

  function reload() {
    found.reload();
    tree.reload();
  }

  /** Shows other files: what was chosen or waited for a confirmation does not follow. */
  const show = useCallback((changes: Partial<FileQuery>) => {
    // Another list starts at its first page, unless changes say which page.
    setQuery((previous) => ({ ...previous, starts: [], ...changes }));
    setPage(0);
    setChecked(new Set());
    setDeleting(false);
    setActionError(null);
  }, []);

  async function download(file: StoredObject) {
    saveFile(await client.downloadObject(bucket.id, file.name), baseName(file.name));
  }

  async function attempt(action: () => Promise<void>) {
    setActionError(null);
    try {
      await action();
    } catch (caught) {
      setActionError(errorMessage(caught));
    }
  }

  const contents = folderContents(tree.objects ?? [], folder, created);
  const sorted = sortFiles(contents.files, query);
  const start = page * filesPerPage;
  const folders = flat ? [] : contents.folders.slice(start, start + filesPerPage);
  const fileStart = Math.max(0, start - contents.folders.length);
  const files = flat
    ? (found.shown?.objects ?? [])
    : sorted.slice(fileStart, fileStart + filesPerPage - folders.length);
  const chosen = files.filter((file) => checked.has(file.name));
  const pageCount = Math.max(
    1,
    Math.ceil((contents.folders.length + sorted.length) / filesPerPage),
  );
  // Deletions can empty the last page.
  useEffect(() => {
    if (!flat && !tree.loading && page >= pageCount) {
      setPage(pageCount - 1);
    }
  }, [flat, tree.loading, page, pageCount]);

  function deleteChosen() {
    return attempt(async () => {
      const deleted = await client.deleteObjects(
        bucket.id,
        chosen.map((file) => file.name),
      );
      setChecked(new Set());
      setDeleting(false);
      reload();
      if (deleted.length < chosen.length) {
        setActionError(
          `${String(chosen.length - deleted.length)} of the files were no longer there.`,
        );
      }
    });
  }

  const ready = flat ? found.shown !== null : tree.objects !== null;
  const empty = ready && !list.loading && list.error === null;
  return (
    <section
      aria-label={`Bucket ${bucket.id}`}
      className={dragging ? 'drop-zone dragging' : 'drop-zone'}
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) {
          // Without this the browser opens the file instead.
          event.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(event) => {
        // Going over an element of the zone also leaves the one before.
        const to = event.relatedTarget;
        setDragging(to instanceof Node && event.currentTarget.contains(to));
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        uploads.add([...event.dataTransfer.files], folder);
      }}
    >
      <header className="table-header">
        <nav aria-label="Folder" className="folder-trail">
          {[{ name: bucket.id, path: '' }, ...folderTrail(folder)].map(({ name, path }) => (
            <button
              key={path}
              type="button"
              className="link"
              aria-current={path === folder ? 'true' : undefined}
              onClick={() => {
                show({ prefix: path, search: '' });
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        {bucket.public && (
          <p className="warning">Public bucket: anyone can read its files without a key.</p>
        )}
        <label>
          Search in names{' '}
          <input
            type="search"
            value={query.search}
            title="Finds the text in this folder and those below, whatever its case"
            onChange={(event) => {
              show({ search: event.target.value });
            }}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={deep}
            onChange={(event) => {
              setDeep(event.target.checked);
              show({});
            }}
          />
          Files of subfolders too
        </label>
        <button
          type="button"
          onClick={() => {
            setNaming(true);
          }}
        >
          New folder
        </button>
        <label>
          Upload files{' '}
          <input
            type="file"
            multiple
            // The browser offers the accepted types first; the storage service still checks.
            accept={bucket.allowed_mime_types?.join(',')}
            onChange={(event) => {
              uploads.add([...(event.target.files ?? [])], folder);
              event.target.value = '';
            }}
          />
        </label>
      </header>

      {naming && (
        <NewFolderForm
          onCreate={(name) => {
            const path = `${folder}${name}/`;
            setCreated([...created.filter((other) => other !== path), path]);
            setNaming(false);
            show({ prefix: path, search: '' });
          }}
          onCancel={() => {
            setNaming(false);
          }}
        />
      )}
      <UploadList uploads={uploads.uploads} replace={uploads.replace} dismiss={uploads.dismiss} />

      {actionError !== null && <p role="alert">{actionError}</p>}
      {list.error !== null && <p role="alert">{list.error}</p>}

      {chosen.length > 0 && (
        <div className="actions" role="group" aria-label="Selected files">
          <span>
            {chosen.length} file{chosen.length === 1 ? '' : 's'} selected
          </span>
          <button
            type="button"
            onClick={() =>
              void attempt(async () => {
                for (const file of chosen) {
                  await download(file);
                }
              })
            }
          >
            Download selected
          </button>
          {deleting ? (
            <>
              <button type="button" className="danger" onClick={() => void deleteChosen()}>
                Confirm deletion of {chosen.length}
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
              Delete selected
            </button>
          )}
        </div>
      )}

      {!ready ? (
        list.loading && <p>Loading files…</p>
      ) : (
        <>
          <FileTable
            folders={folders}
            files={files}
            nameOf={(file) =>
              // The files of a former folder stay on screen until those of this one arrive.
              file.name.startsWith(folder) ? file.name.slice(folder.length) : file.name
            }
            order={query}
            busy={list.loading}
            checked={checked}
            onSort={({ sort, direction }: ObjectOrder) => {
              show({ sort, direction });
            }}
            onOpenFolder={(name) => {
              show({ prefix: `${folder}${name}/` });
            }}
            onOpenFile={setOpened}
            onCheck={(names) => {
              setChecked(names);
              setDeleting(false);
            }}
          />
          {empty && folders.length + files.length === 0 && (
            <p>
              {query.search !== ''
                ? 'No matching files.'
                : created.includes(folder)
                  ? 'This folder exists once a file is in it: upload one.'
                  : 'No files.'}
            </p>
          )}
          {!flat && tree.partial && (
            <p className="warning">
              Only the first {tree.objects?.length.toLocaleString('en')} files below this folder
              were read: folders may be missing.{' '}
              <button type="button" disabled={tree.loading} onClick={tree.readMore}>
                Read more
              </button>
            </p>
          )}
          <nav className="pages" aria-label="File pages">
            <button
              type="button"
              disabled={(flat ? query.starts.length : page) === 0 || list.loading}
              onClick={() => {
                if (flat) {
                  show({ starts: query.starts.slice(0, -1) });
                } else {
                  show({});
                  setPage(page - 1);
                }
              }}
            >
              Previous
            </button>
            <span>
              {list.loading
                ? 'Loading…'
                : `Page ${String((flat ? query.starts.length : page) + 1)}`}
            </span>
            <button
              type="button"
              disabled={flat ? found.next === null : page + 1 >= pageCount || tree.loading}
              onClick={() => {
                if (!flat) {
                  show({});
                  setPage(page + 1);
                } else if (found.next !== null) {
                  show({ starts: [...query.starts, found.next] });
                }
              }}
            >
              Next
            </button>
          </nav>
        </>
      )}

      {opened !== null && (
        <FilePanel
          // Another file, or the same name with other contents, starts from a clean panel.
          key={`${opened.name} ${opened.updated_at}`}
          client={client}
          bucket={bucket}
          file={opened}
          apiURL={apiURL}
          copyText={copyText}
          onDownload={download}
          onClose={() => {
            setOpened(null);
          }}
          onChange={(file) => {
            setOpened(file);
            reload();
          }}
        />
      )}
    </section>
  );
}
