import { createPolicySql } from '../policies/policySql';
import { column, todosTable } from '../test-support/tables';
import {
  channelTemplates,
  defaultTopicColumn,
  memberTables,
  openTopic,
  topicCondition,
} from './channelPolicies';

const members = {
  ...todosTable,
  name: 'project_members',
  columns: [column('role'), column('project_id', 'bigint'), column('user_id', 'uuid')],
};

describe('channel policies', () => {
  it('gives each right on its own, for broadcasts and presence apart', () => {
    const drafts = channelTemplates({ kind: 'signed-in', topic: "it's" }).map(({ draft }) => draft);

    expect(drafts.map(({ command, using, withCheck }) => [command, using, withCheck])).toEqual([
      ['SELECT', "extension = 'broadcast' and topic = 'it''s'", ''],
      ['INSERT', '', "extension = 'broadcast' and topic = 'it''s'"],
      ['SELECT', "extension = 'presence' and topic = 'it''s'", ''],
      ['INSERT', '', "extension = 'presence' and topic = 'it''s'"],
    ]);
    expect(new Set(drafts.map(({ name }) => name)).size).toBe(4);
    expect(drafts.map(openTopic)).toEqual([null, null, null, null]);
  });

  it('writes the conditions of a personal topic and of the members of a table', () => {
    expect(topicCondition({ kind: 'own', prefix: 'user:' })).toBe(
      "topic = 'user:' || baseveo.user_id()",
    );
    const audience = {
      kind: 'members',
      prefix: 'project:',
      schema: 'public',
      table: 'project "members"',
      topicColumn: 'topic',
      userColumn: 'user_id',
    } as const;
    expect(topicCondition(audience).replace(/\s+/g, ' ')).toBe(
      'exists ( select 1 from "public"."project ""members""" as member ' +
        'where messages.topic = \'project:\' || member."topic" ' +
        'and member."user_id" = baseveo.user_id() )',
    );
  });

  it('offers the tables that can list members, with their likely column', () => {
    expect(memberTables([todosTable, members])).toEqual([members]);
    expect(defaultTopicColumn(members)).toBe('project_id');
  });

  it('points out a policy that opens every channel', () => {
    const [receive] = channelTemplates({ kind: 'own', prefix: 'user:' });
    const draft = receive?.draft;
    if (draft === undefined) {
      throw new Error('no template');
    }

    expect(openTopic({ ...draft, using: "extension = 'broadcast'" })).toMatch(/every private/);
    // Receiving is limited to a topic, sending is not.
    expect(openTopic({ ...draft, command: 'ALL', withCheck: 'true' })).toMatch(/every private/);
    expect(openTopic({ ...draft, command: 'ALL' })).toBeNull();
    expect(createPolicySql('realtime', 'messages', draft)).toContain('on "realtime"."messages"');
  });
});
