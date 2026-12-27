/**
 * Folders of a bucket. The storage service has none: a folder is what names have before a slash,
 * so it is there as long as a file is below it.
 * @module
 */
import type { ObjectOrder } from '../api/client';
import type { StoredObject } from '../api/schemas';

/** What a folder holds itself, without what its subfolders hold. */
export interface FolderContents {
  /** Names of the subfolders, without their path, in alphabetical order. */
  readonly folders: readonly string[];
  readonly files: readonly StoredObject[];
}

/**
 * Splits the objects whose name starts with folder, empty for the bucket or ending with a slash,
 * into subfolders and files. created are folders without a file yet, with their whole path.
 */
export function folderContents(
  objects: readonly StoredObject[],
  folder: string,
  created: readonly string[] = [],
): FolderContents {
  const folders = new Set<string>();
  const files: StoredObject[] = [];
  for (const object of objects) {
    const [name = '', ...rest] = object.name.slice(folder.length).split('/');
    if (rest.length > 0) {
      folders.add(name);
    } else {
      files.push(object);
    }
  }
  for (const path of created) {
    const name = path.slice(folder.length).split('/')[0];
    if (path.startsWith(folder) && name !== undefined && name !== '') {
      folders.add(name);
    }
  }
  return { folders: [...folders].sort((first, second) => first.localeCompare(second)), files };
}

/** The files in the order of the list; files that are equal go by name, in the same direction. */
export function sortFiles(
  files: readonly StoredObject[],
  { sort, direction }: ObjectOrder,
): StoredObject[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...files].sort((first, second) => {
    const byName = first.name.localeCompare(second.name);
    if (sort === 'name') {
      return sign * byName;
    }
    const difference =
      sort === 'size'
        ? first.size - second.size
        : Date.parse(first[sort]) - Date.parse(second[sort]);
    return sign * (difference === 0 ? byName : difference);
  });
}

/** The folders on the way to folder, itself included: a/b/ gives a/, then a/b/. */
export function folderTrail(folder: string): { readonly name: string; readonly path: string }[] {
  const names = folder.split('/').slice(0, -1);
  return names.map((name, index) => ({
    name,
    path: `${names.slice(0, index + 1).join('/')}/`,
  }));
}

/** The last part of a file's name. */
export function baseName(name: string): string {
  return name.slice(name.lastIndexOf('/') + 1);
}

/** Why text cannot name a new folder, or null when it can. */
export function folderNameError(text: string): string | null {
  if (text === '' || text === '.' || text === '..' || /[/\p{Cc}]/u.test(text)) {
    return 'A folder name is not empty, . or .., and has no slash.';
  }
  return null;
}
