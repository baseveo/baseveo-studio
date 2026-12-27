import { Folder } from 'lucide-react';

import type { ObjectOrder } from '../api/client';
import type { StoredObject } from '../api/schemas';
import { FileSortHeader } from './FileSortHeader';
import { formatSize } from './formatSize';

interface FileTableProps {
  readonly folders: readonly string[];
  readonly files: readonly StoredObject[];
  /** The name to show: without the folder on screen. */
  readonly nameOf: (file: StoredObject) => string;
  readonly order: ObjectOrder;
  readonly busy: boolean;
  readonly checked: ReadonlySet<string>;
  readonly onSort: (order: ObjectOrder) => void;
  readonly onOpenFolder: (name: string) => void;
  readonly onOpenFile: (file: StoredObject) => void;
  readonly onCheck: (names: ReadonlySet<string>) => void;
}

/** Folders, then files, which can be opened and selected. */
export function FileTable({
  folders,
  files,
  nameOf,
  order,
  busy,
  checked,
  onSort,
  onOpenFolder,
  onOpenFile,
  onCheck,
}: FileTableProps) {
  const all = files.length > 0 && files.every((file) => checked.has(file.name));

  function check(name: string, on: boolean) {
    const names = new Set(checked);
    if (on) {
      names.add(name);
    } else {
      names.delete(name);
    }
    onCheck(names);
  }

  return (
    <div className="grid" aria-busy={busy}>
      <table>
        <thead>
          <tr>
            <th scope="col">
              <input
                type="checkbox"
                aria-label="Select every file of the page"
                checked={all}
                disabled={files.length === 0}
                onChange={() => {
                  onCheck(new Set(all ? [] : files.map((file) => file.name)));
                }}
              />
            </th>
            <FileSortHeader by="name" order={order} onSort={onSort}>
              Name
            </FileSortHeader>
            <FileSortHeader by="size" order={order} onSort={onSort}>
              Size
            </FileSortHeader>
            <th scope="col">Type</th>
            <FileSortHeader by="updated_at" order={order} onSort={onSort}>
              Modified
            </FileSortHeader>
          </tr>
        </thead>
        <tbody>
          {folders.map((name) => (
            <tr key={`${name}/`}>
              <td />
              <td>
                <button
                  type="button"
                  className="link"
                  aria-label={`Folder ${name}`}
                  onClick={() => {
                    onOpenFolder(name);
                  }}
                >
                  <Folder aria-hidden="true" size={14} /> {name}
                </button>
              </td>
              <td />
              <td>folder</td>
              <td />
            </tr>
          ))}
          {files.map((file) => {
            const name = nameOf(file);
            return (
              <tr key={file.name}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Select ${name}`}
                    checked={checked.has(file.name)}
                    onChange={(event) => {
                      check(file.name, event.target.checked);
                    }}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    className="link"
                    onClick={() => {
                      onOpenFile(file);
                    }}
                  >
                    {name}
                  </button>
                </td>
                <td>{formatSize(file.size)}</td>
                <td>{file.content_type}</td>
                <td>{new Date(file.updated_at).toLocaleString('en-US')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
