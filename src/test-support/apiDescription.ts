/**
 * The description that baseveo-rest gives of a small schema, as its internal/openapi writes it.
 * @module
 */
import type { Table } from '../api/schemas';
import { column, todosTable } from './tables';

const operation = { summary: 'Something', responses: {} };

/** The todos table: every method, a comment, a default. */
export const documentedTodos: Table = {
  ...todosTable,
  realtime: true,
  columns: [
    column('id', 'bigint', { nullable: false, identity: true }),
    column('title', 'text', { nullable: false }),
    column('done', 'boolean', { default: 'false' }),
  ],
};

/** A table whose names need quotes, with a key of two columns, without RLS. */
export const orderLines: Table = {
  ...todosTable,
  name: "Bob's lines",
  row_level_security: false,
  primary_key: ['order id', 'line'],
  columns: [
    column('order id', 'uuid', { nullable: false }),
    column('line', 'integer', { nullable: false }),
    column('price, net', 'numeric', { nullable: false }),
    column('tags', 'text[]'),
  ],
};

/** Body of GET /rest/v1 for these tables and two functions. */
export const apiDescription = {
  openapi: '3.1.0',
  paths: {
    '/todos': { get: operation, post: operation, patch: operation, delete: operation },
    "/Bob's lines": { get: operation, post: operation, patch: operation, delete: operation },
    '/rpc/add_todo': {
      post: {
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { title: { type: 'string' }, urgent: { type: 'boolean' } },
                required: ['title'],
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'The result of the function.',
            content: {
              'application/json': { schema: { type: 'string', pattern: '^-?[0-9]+$' } },
            },
          },
        },
      },
      get: operation,
    },
    '/rpc/import': {
      post: {
        requestBody: { content: { 'application/json': { schema: {} } } },
        responses: {
          '200': { content: { 'application/json': { schema: { type: 'null' } } } },
        },
      },
    },
  },
  components: {
    schemas: {
      todos: {
        type: 'object',
        description: 'What is left to do.',
        required: ['title'],
        properties: {
          id: {
            type: 'string',
            pattern: '^-?[0-9]+$',
            description: 'Primary key. SQL type: bigint.',
          },
          title: { type: 'string', description: 'Shown in the list. SQL type: text.' },
          done: {
            anyOf: [{ type: 'boolean' }, { type: 'null' }],
            description: 'Default: false. SQL type: boolean.',
          },
        },
      },
      "Bob's lines": {
        type: 'object',
        required: ['order id', 'line', 'price, net'],
        properties: {
          'order id': { type: 'string', format: 'uuid', description: 'SQL type: uuid.' },
          line: { type: 'integer', description: 'SQL type: integer.' },
          'price, net': { type: 'string', format: 'decimal', description: 'SQL type: numeric.' },
          tags: {
            anyOf: [{ type: 'array', items: { type: 'string' } }, { type: 'null' }],
            description: 'SQL type: text[].',
          },
        },
      },
    },
  },
};
