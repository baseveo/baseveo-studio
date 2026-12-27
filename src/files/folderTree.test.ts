import type { StoredObject } from '../api/schemas';
import { baseName, folderContents, folderNameError, folderTrail, sortFiles } from './folderTree';

function file(name: string, size = 1, updated = '2026-12-05T10:00:00Z'): StoredObject {
  return {
    bucket: 'photos',
    name,
    size,
    content_type: 'text/plain',
    created_at: updated,
    updated_at: updated,
  };
}

describe('folderContents', () => {
  const objects = [file('a/b/c.png'), file('a/b/e.png'), file('a/d.txt'), file('z.txt')];

  it('shows the folder of the bucket, then what is inside', () => {
    expect(folderContents(objects, '')).toEqual({ folders: ['a'], files: [file('z.txt')] });
    expect(folderContents(objects.slice(0, 3), 'a/')).toEqual({
      folders: ['b'],
      files: [file('a/d.txt')],
    });
  });

  it('adds the folders that have no file yet, at their place only', () => {
    expect(folderContents(objects, '', ['new/', 'a/deep/']).folders).toEqual(['a', 'new']);
    expect(folderContents([], 'a/', ['new/', 'a/deep/', 'a/']).folders).toEqual(['deep']);
  });
});

describe('sortFiles', () => {
  it('sorts by each column, then by name in the same direction', () => {
    const files = [file('b', 2), file('a', 2), file('c', 1, '2026-12-06T10:00:00Z')];
    const names = (sort: 'name' | 'size' | 'updated_at', direction: 'asc' | 'desc') =>
      sortFiles(files, { sort, direction }).map(({ name }) => name);

    expect(names('name', 'desc')).toEqual(['c', 'b', 'a']);
    expect(names('size', 'asc')).toEqual(['c', 'a', 'b']);
    expect(names('size', 'desc')).toEqual(['b', 'a', 'c']);
    expect(names('updated_at', 'desc')).toEqual(['c', 'b', 'a']);
  });
});

describe('names', () => {
  it('gives the way to a folder, and the last part of a name', () => {
    expect(folderTrail('')).toEqual([]);
    expect(folderTrail('a/b/')).toEqual([
      { name: 'a', path: 'a/' },
      { name: 'b', path: 'a/b/' },
    ]);
    expect(baseName('a/b/c.png')).toBe('c.png');
    expect(baseName('c.png')).toBe('c.png');
  });

  it('refuses the folder names that the storage service would refuse', () => {
    expect(['', '.', '..', 'a/b', 'a\nb'].map(folderNameError)).not.toContain(null);
    expect(folderNameError('Été 2026')).toBeNull();
  });
});
