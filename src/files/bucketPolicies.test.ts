import type { Policy } from '../api/schemas';
import { createPolicySql } from '../policies/policySql';
import { bucketTemplates, concernsBucket, outsideBucket } from './bucketPolicies';

function policy(using: string | null, withCheck: string | null = null): Policy {
  return {
    table: 'objects',
    name: 'p',
    command: 'ALL',
    permissive: true,
    roles: ['authenticated'],
    using,
    with_check: withCheck,
  };
}

describe('policies of a bucket', () => {
  it('recognizes them as Postgres writes them back, whole names only', () => {
    expect(concernsBucket(policy("(bucket_id = 'photos'::text)"), 'photos')).toBe(true);
    expect(concernsBucket(policy(null, "(bucket_id = 'photos'::text)"), 'photos')).toBe(true);
    expect(concernsBucket(policy("(bucket_id = 'photos-2'::text)"), 'photos')).toBe(false);
    expect(concernsBucket(policy("(name ~~ 'photos'::text)"), 'photos')).toBe(false);
    expect(concernsBucket(policy('true'), 'photos')).toBe(false);
  });

  it('offers templates that stay in the bucket, quoted', () => {
    for (const { draft } of bucketTemplates("it's")) {
      expect(outsideBucket(draft, "it's")).toBeNull();
      expect(createPolicySql('storage', 'objects', draft)).toContain("bucket_id = 'it''s'");
    }
  });

  it('warns when any condition that counts does not name the bucket', () => {
    const inside = "bucket_id = 'photos'";
    const draft = {
      name: 'p',
      command: 'UPDATE',
      permissive: true,
      roles: [],
      using: inside,
      withCheck: '',
    } as const;

    expect(outsideBucket(draft, 'photos')).toBeNull();
    expect(outsideBucket({ ...draft, withCheck: 'true' }, 'photos')).toMatch(/other buckets/);
    expect(outsideBucket({ ...draft, command: 'SELECT', withCheck: 'true' }, 'photos')).toBeNull();
    expect(outsideBucket({ ...draft, using: '' }, 'photos')).toMatch(/bucket_id = 'photos'/);
    expect(outsideBucket({ ...draft, command: 'INSERT' }, 'photos')).toMatch(/other buckets/);
  });
});
