import { useEffect, useState } from 'react';

import type { ApiClient } from '../api/client';
import type { Table } from '../api/schemas';
import { ServicePolicies } from '../policies/ServicePolicies';
import { AudienceFields } from './AudienceFields';
import { channelTemplates, memberTables, openTopic, type Audience } from './channelPolicies';

interface RealtimePageProps {
  readonly client: ApiClient;
  /** The exposed schema, whose tables can list the members of a channel. */
  readonly schema: string;
}

/** Who may receive and send in private channels: the policies of realtime.messages. */
export function RealtimePage({ client, schema }: RealtimePageProps) {
  const [tables, setTables] = useState<readonly Table[]>([]);
  const [audience, setAudience] = useState<Audience>({ kind: 'signed-in', topic: 'room:42' });

  useEffect(() => {
    let current = true;
    client.listTables(schema).then(
      (listed) => {
        if (current) {
          setTables(memberTables(listed));
        }
      },
      () => {
        // Only the templates for members need them: the rest of the screen works without.
      },
    );
    return () => {
      current = false;
    };
  }, [client, schema]);

  return (
    <section className="policies-page" aria-labelledby="realtime-title">
      <header className="screen-header">
        <h2 id="realtime-title">Private channels</h2>
        <p>
          A channel joined with <code>private: true</code> only lets in the clients that a policy of{' '}
          <code>realtime.messages</code> allows: <code>SELECT</code> to receive, <code>INSERT</code>{' '}
          to send, for the <code>extension</code> <code>broadcast</code> or <code>presence</code>.
          These policies do not apply to public channels, nor to the changes of tables, which follow
          the policies of each table.
        </p>
      </header>
      <p className="warning">
        A changed policy applies to the next join. A client that is already in a channel keeps its
        rights until it joins again or its token changes or expires.
      </p>
      <ServicePolicies
        client={client}
        schema="realtime"
        table="messages"
        templates={channelTemplates(audience)}
        templateFields={
          <AudienceFields
            schema={schema}
            tables={tables}
            audience={audience}
            onChange={setAudience}
          />
        }
        warningOf={openTopic}
        none="No policy: private channels are closed to everyone but service_role."
      />
    </section>
  );
}
