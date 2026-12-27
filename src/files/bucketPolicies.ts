/**
 * The policies of storage.objects seen from one bucket. The table holds the files of every
 * bucket, so a policy only stays in one when its conditions name it.
 * @module
 */
import type { Policy } from '../api/schemas';
import { quoteLiteral } from '../database/sql';
import { conditionsOf, type PolicyDraft, type PolicyTemplate } from '../policies/policySql';

/** Whether a condition compares the bucket of a file with bucket, as far as its text tells. */
function names(condition: string, bucket: string): boolean {
  return condition.includes('bucket_id') && condition.includes(quoteLiteral(bucket));
}

/** Whether policy names bucket: the others are left to their own buckets. */
export function concernsBucket(policy: Policy, bucket: string): boolean {
  return names(policy.using ?? '', bucket) || names(policy.with_check ?? '', bucket);
}

/** What to say of a draft that would reach the files of other buckets, or null. */
export function outsideBucket(draft: PolicyDraft, bucket: string): string | null {
  return conditionsOf(draft).every((condition) => names(condition, bucket))
    ? null
    : `A condition does not name the bucket: this policy also applies to the files of other buckets. Add bucket_id = ${quoteLiteral(bucket)}.`;
}

/** Starting points of a policy on the files of bucket. */
export function bucketTemplates(bucket: string): PolicyTemplate[] {
  const inBucket = `bucket_id = ${quoteLiteral(bucket)}`;
  const own = `${inBucket} and owner = baseveo.user_id()`;
  const folder = `${inBucket} and (storage.foldername(name))[1] = baseveo.user_id()::text`;
  const base = { permissive: true, roles: ['authenticated'], using: '', withCheck: '' } as const;
  return [
    {
      label: 'Signed-in users read all',
      draft: {
        ...base,
        name: `signed-in users read ${bucket}`,
        command: 'SELECT',
        using: inBucket,
      },
    },
    {
      label: 'Signed-in users add files',
      draft: {
        ...base,
        name: `signed-in users add to ${bucket}`,
        command: 'INSERT',
        withCheck: own,
      },
    },
    {
      label: 'Users manage the files they uploaded',
      draft: {
        ...base,
        name: `users manage their own files in ${bucket}`,
        command: 'ALL',
        using: own,
        withCheck: own,
      },
    },
    {
      label: 'Users manage a folder named by their ID',
      draft: {
        ...base,
        name: `users manage their folder in ${bucket}`,
        command: 'ALL',
        using: folder,
        withCheck: folder,
      },
    },
    {
      label: 'Anyone reads and lists',
      draft: {
        ...base,
        name: `anyone reads ${bucket}`,
        command: 'SELECT',
        roles: ['anon', 'authenticated'],
        using: inBucket,
      },
    },
  ];
}
