/**
 * The policies of realtime.messages, which decide who enters a private channel. SELECT lets a
 * client receive, INSERT lets it send, each for broadcasts or for presence.
 * @module
 */
import type { Table } from '../api/schemas';
import { qualifiedName, quoteIdentifier, quoteLiteral } from '../database/sql';
import {
  conditionsOf,
  ownerColumn,
  type PolicyDraft,
  type PolicyTemplate,
} from '../policies/policySql';

/** Whom a private channel lets in. */
export type Audience =
  /** Every signed-in user, on one topic. */
  | { readonly kind: 'signed-in'; readonly topic: string }
  /** The user whose ID ends the topic. */
  | { readonly kind: 'own'; readonly prefix: string }
  /** The users that a table links to what ends the topic, such as the members of a project. */
  | {
      readonly kind: 'members';
      readonly prefix: string;
      readonly schema: string;
      readonly table: string;
      /** The column whose value ends the topic. */
      readonly topicColumn: string;
      readonly userColumn: string;
    };

/** The condition that a topic meets for audience. */
export function topicCondition(audience: Audience): string {
  switch (audience.kind) {
    case 'signed-in':
      return `topic = ${quoteLiteral(audience.topic)}`;
    case 'own':
      return `topic = ${quoteLiteral(audience.prefix)} || baseveo.user_id()`;
    case 'members': {
      const { schema, table, prefix, topicColumn, userColumn } = audience;
      // Both names are qualified: the table may have a topic column of its own.
      return [
        'exists (',
        `    select 1 from ${qualifiedName(schema, table)} as member`,
        `    where messages.topic = ${quoteLiteral(prefix)} || member.${quoteIdentifier(topicColumn)}`,
        `      and member.${quoteIdentifier(userColumn)} = baseveo.user_id()`,
        '  )',
      ].join('\n');
    }
  }
}

function audienceName(audience: Audience): string {
  switch (audience.kind) {
    case 'signed-in':
      return audience.topic;
    case 'own':
      return `own ${audience.prefix}`;
    case 'members':
      return `${audience.table} of ${audience.prefix}`;
  }
}

/** One template for each right, so that broadcasts and presence are given apart. */
export function channelTemplates(audience: Audience): PolicyTemplate[] {
  const condition = topicCondition(audience);
  const rights = [
    { label: 'Receive broadcasts', extension: 'broadcast', command: 'SELECT' },
    { label: 'Send broadcasts', extension: 'broadcast', command: 'INSERT' },
    { label: 'See presence', extension: 'presence', command: 'SELECT' },
    { label: 'Share presence', extension: 'presence', command: 'INSERT' },
  ] as const;
  return rights.map(({ label, extension, command }) => {
    const clause = `extension = ${quoteLiteral(extension)} and ${condition}`;
    return {
      label,
      draft: {
        name: `${label.toLowerCase()}: ${audienceName(audience)}`,
        command,
        permissive: true,
        roles: ['authenticated'],
        using: command === 'SELECT' ? clause : '',
        withCheck: command === 'INSERT' ? clause : '',
      },
    };
  });
}

/** The tables that can say who belongs to what: those with a column for the user and another. */
export function memberTables(tables: readonly Table[]): readonly Table[] {
  return tables.filter(
    ({ kind, columns }) => kind === 'table' && ownerColumn(columns) !== null && columns.length > 1,
  );
}

/** The column that most likely ends the topic: what the table refers to, besides the user. */
export function defaultTopicColumn(table: Table): string {
  const user = ownerColumn(table.columns);
  const others = table.columns.filter(({ name }) => name !== user);
  const likely =
    others.find(({ name }) => table.foreign_keys.some((key) => key.columns.includes(name))) ??
    others.find(({ name }) => name.endsWith('_id')) ??
    others[0];
  return likely?.name ?? '';
}

/** What to point out about a draft, or null. */
export function openTopic(draft: PolicyDraft): string | null {
  return conditionsOf(draft).every((condition) => condition.includes('topic'))
    ? null
    : 'A condition does not name a topic: this policy opens every private channel.';
}
