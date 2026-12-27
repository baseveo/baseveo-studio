import type { ApiClient } from '../api/client';
import type { Bucket } from '../api/schemas';
import { ServicePolicies } from '../policies/ServicePolicies';
import { bucketTemplates, concernsBucket, outsideBucket } from './bucketPolicies';

interface BucketPoliciesProps {
  readonly client: ApiClient;
  readonly bucket: Bucket;
}

/** Who may list, read and write the files of one bucket: policies on storage.objects. */
export function BucketPolicies({ client, bucket }: BucketPoliciesProps) {
  return (
    <section aria-label={`Policies of ${bucket.id}`}>
      <p>
        A policy lets the anon and authenticated roles list, read (<code>SELECT</code>), add (
        <code>INSERT</code>), replace or move (<code>UPDATE</code>) or delete files. Without one,
        only service_role can.
      </p>
      {bucket.public && (
        <p className="warning">
          This bucket is public: its public URLs give any file whose name is known, whatever the
          policies. Listing and writing still need a policy.
        </p>
      )}
      <ServicePolicies
        client={client}
        schema="storage"
        table="objects"
        templates={bucketTemplates(bucket.id)}
        concerns={(policy) => concernsBucket(policy, bucket.id)}
        warningOf={(draft) => outsideBucket(draft, bucket.id)}
        none="No policy names this bucket."
        othersTitle="Policies that do not name this bucket, which may still apply to it"
      />
    </section>
  );
}
