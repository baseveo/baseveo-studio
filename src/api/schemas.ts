/**
 * Runtime shapes of the meta and rest API responses: the gateway is outside Studio's control,
 * so every body is checked before use.
 * @module
 */
import { z } from 'zod';

/** One column of a table or view, as the meta service describes it. */
export const columnSchema = z.object({
  name: z.string(),
  type: z.string(),
  nullable: z.boolean(),
  default: z.string().nullable(),
  identity: z.boolean(),
  generated: z.boolean(),
});

const referentialActionSchema = z.enum([
  'no action',
  'restrict',
  'cascade',
  'set null',
  'set default',
]);

/** A reference from columns of a table to the key of another table, maybe in another schema. */
export const foreignKeySchema = z.object({
  name: z.string(),
  columns: z.array(z.string()),
  referenced_schema: z.string(),
  referenced_table: z.string(),
  referenced_columns: z.array(z.string()),
  on_update: referentialActionSchema.default('no action'),
  on_delete: referentialActionSchema.default('no action'),
});

/** A key or a condition of a table, as Postgres writes it. */
export const constraintSchema = z.object({
  name: z.string(),
  type: z.enum(['primary_key', 'foreign_key', 'unique', 'check', 'exclusion']),
  definition: z.string(),
});

/** A table or view of a schema, as the meta service describes it. */
export const tableSchema = z.object({
  name: z.string(),
  kind: z.enum(['table', 'view', 'materialized_view', 'foreign_table']),
  row_level_security: z.boolean(),
  estimated_rows: z.number().nullable(),
  primary_key: z.array(z.string()),
  columns: z.array(columnSchema),
  // An older meta service does not send these.
  foreign_keys: z.array(foreignKeySchema).default([]),
  unique_constraints: z
    .array(z.object({ name: z.string(), columns: z.array(z.string()) }))
    .default([]),
  constraints: z.array(constraintSchema).default([]),
  /** Whether Realtime broadcasts its changes. */
  realtime: z.boolean().default(false),
});

/** Body of GET /meta/v1/schemas/{schema}/tables. */
export const tablesResponseSchema = z.object({ tables: z.array(tableSchema) });

/** Body of GET /meta/v1/schemas. */
export const schemasResponseSchema = z.object({ schemas: z.array(z.string()) });

/** A row level security policy, as the meta service describes it. */
export const policySchema = z.object({
  table: z.string(),
  name: z.string(),
  command: z.enum(['ALL', 'SELECT', 'INSERT', 'UPDATE', 'DELETE']),
  permissive: z.boolean(),
  /** ["public"] for a policy that applies to every role. */
  roles: z.array(z.string()),
  using: z.string().nullable(),
  with_check: z.string().nullable(),
});

/** Body of GET /meta/v1/schemas/{schema}/policies. */
export const policiesResponseSchema = z.object({ policies: z.array(policySchema) });

/** Result of one statement run by the SQL editor. Values are text, as Postgres prints them. */
export const queryResultSchema = z.object({
  command: z.string(),
  columns: z.array(z.object({ name: z.string(), type: z.string() })),
  rows: z.array(z.array(z.string().nullable())),
  truncated: z.boolean(),
});

/** Body of a successful POST /meta/v1/query. */
export const queryResponseSchema = z.object({ results: z.array(queryResultSchema) });

/** Error body every Baseveo service sends; the SQL editor's errors add Postgres details. */
export const errorBodySchema = z.object({
  error: z.string(),
  message: z.string(),
  detail: z.string().optional(),
  hint: z.string().optional(),
  position: z.number().optional(),
  reason: z.string().optional(),
  statement: z.number().optional(),
});

/** Rows sent back by the rest service: JSON objects keyed by column name. */
export const rowsSchema = z.array(z.record(z.string(), z.unknown()));

/** The JSON type of a value of the rest service's description. */
const describedTypeSchema = z.object({
  type: z.string().optional(),
  format: z.string().optional(),
  /** Set for a bigint, written as a string of digits. */
  pattern: z.string().optional(),
});
const describedListSchema = describedTypeSchema.extend({ items: describedTypeSchema.optional() });
/** A value of the description: only what Studio shows of its JSON Schema. */
const describedValueSchema = describedListSchema.extend({
  description: z.string().optional(),
  // A value that may be null is its type or null.
  anyOf: z.array(describedListSchema).optional(),
});

/** Named values, with the names of those that must be given. */
const describedObjectSchema = describedValueSchema.extend({
  properties: z.record(z.string(), describedValueSchema).optional(),
  required: z.array(z.string()).optional(),
});

const jsonContentSchema = z.object({
  content: z
    .object({
      'application/json': z.object({
        schema: describedObjectSchema.extend({
          /** The versions of a function that has several. */
          oneOf: z.array(describedObjectSchema).optional(),
        }),
      }),
    })
    .optional(),
});

const operationSchema = z.object({
  requestBody: jsonContentSchema.optional(),
  responses: z.record(z.string(), jsonContentSchema).default({}),
});

/** Body of GET /rest/v1: the OpenAPI description, without the parts that Studio does not read. */
export const apiDescriptionSchema = z.object({
  paths: z.record(
    z.string(),
    z.object({
      get: operationSchema.optional(),
      post: operationSchema.optional(),
      patch: operationSchema.optional(),
      delete: operationSchema.optional(),
    }),
  ),
  components: z.object({ schemas: z.record(z.string(), describedObjectSchema) }),
});

/**
 * A user account, as the auth service's admin API describes it. The other fields are kept, for the
 * raw JSON of the users screen.
 */
export const userSchema = z.looseObject({
  id: z.string(),
  /** Null for an anonymous user. */
  email: z.string().nullable(),
  created_at: z.string(),
  email_confirmed_at: z.string().nullable().default(null),
  last_sign_in_at: z.string().nullable().default(null),
  /** Set even once the ban has ended. */
  banned_until: z.string().nullable().default(null),
  is_anonymous: z.boolean().default(false),
  user_metadata: z.record(z.string(), z.unknown()).default({}),
  app_metadata: z.record(z.string(), z.unknown()).default({}),
  factors: z
    .array(
      z.object({
        id: z.string(),
        friendly_name: z.string(),
        factor_type: z.string(),
        status: z.string(),
        created_at: z.string(),
      }),
    )
    .default([]),
  /** Accounts at OAuth providers. The service never says who the user is there. */
  identities: z
    .array(z.object({ provider: z.string(), created_at: z.string(), last_sign_in_at: z.string() }))
    .default([]),
});

/** What Studio reads of GET /auth/v1/settings: the configured OAuth providers. */
export const authSettingsSchema = z.object({ providers: z.array(z.string()) });

/** Body of GET /auth/v1/admin/users. */
export const usersResponseSchema = z.object({ users: z.array(userSchema), total: z.number() });

/** A storage bucket. */
export const bucketSchema = z.object({
  id: z.string(),
  public: z.boolean(),
  /** Largest file in bytes; null for the storage service's own limit. */
  file_size_limit: z.number().nullable().default(null),
  /** Accepted media types; null for any. */
  allowed_mime_types: z.array(z.string()).nullable().default(null),
  created_at: z.string(),
});

/** A stored file, without its contents. */
export const storedObjectSchema = z.object({
  bucket: z.string(),
  name: z.string(),
  size: z.number(),
  content_type: z.string(),
  cache_control: z.string().nullish(),
  user_metadata: z.record(z.string(), z.unknown()).optional(),
  created_at: z.string(),
  updated_at: z.string(),
});

/** Answer to POST /storage/v1/sign: an address relative to /storage/v1. */
export const signedURLSchema = z.object({ signed_url: z.string() });

/** A page of a bucket's files. */
export const objectPageSchema = z.object({
  objects: z.array(storedObjectSchema),
  /** Where the next page starts; null on the last one. */
  next_after: z.string().nullable(),
});

/** A column of a table or view. */
export type Column = z.infer<typeof columnSchema>;
/** A reference from columns of a table to another table's key. */
export type ForeignKey = z.infer<typeof foreignKeySchema>;
/** What happens to a reference when the key it names changes or goes away. */
export type ReferentialAction = z.infer<typeof referentialActionSchema>;
/** A key or a condition of a table. */
export type Constraint = z.infer<typeof constraintSchema>;
/** A table or view of a schema. */
export type Table = z.infer<typeof tableSchema>;
/** A row level security policy. */
export type Policy = z.infer<typeof policySchema>;
/** Result of one statement run by the SQL editor. */
export type QueryResult = z.infer<typeof queryResultSchema>;
/** A row read through the rest service. */
export type Row = Record<string, unknown>;
/** The rest service's description of the tables and functions it serves. */
export type ApiDescription = z.infer<typeof apiDescriptionSchema>;
/** Named values of the description: a row, or the arguments of a function. */
export type DescribedObject = z.infer<typeof describedObjectSchema>;
/** A value of the description. */
export type DescribedValue = z.infer<typeof describedValueSchema>;
/** A user account. */
export type User = z.infer<typeof userSchema>;
/** One page of users with the number of users matched in all. */
export type UsersPage = z.infer<typeof usersResponseSchema>;
/** A storage bucket. */
export type Bucket = z.infer<typeof bucketSchema>;
/** A stored file, without its contents. */
export type StoredObject = z.infer<typeof storedObjectSchema>;
/** A page of a bucket's files. */
export type ObjectPage = z.infer<typeof objectPageSchema>;
