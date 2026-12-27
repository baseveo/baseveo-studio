/**
 * What the documentation says of each table and function: the rest service's description, which
 * knows what the API lets do, completed by the catalog, which knows SQL types, keys and RLS.
 * @module
 */
import type { ApiDescription, DescribedObject, DescribedValue, Table } from '../api/schemas';

/** The JSON type of a value; without one, any JSON. */
export interface ValueType {
  readonly type?: string | undefined;
  readonly format?: string | undefined;
  readonly items?:
    { readonly type?: string | undefined; readonly format?: string | undefined } | undefined;
}

/** A column, as the documentation shows it. */
export interface DocumentedColumn {
  readonly name: string;
  readonly sqlType: string;
  readonly value: ValueType;
  readonly nullable: boolean;
  readonly default: string | null;
  readonly comment: string;
  /** Whether an insert must give it. */
  readonly required: boolean;
  /** Whether a write may give it: a generated column is computed. */
  readonly writable: boolean;
}

/** A table or view of the API. */
export interface DocumentedTable {
  readonly name: string;
  readonly kind: Table['kind'];
  readonly comment: string;
  readonly rowLevelSecurity: boolean;
  readonly realtime: boolean;
  readonly primaryKey: readonly string[];
  readonly columns: readonly DocumentedColumn[];
  readonly methods: {
    readonly read: boolean;
    readonly insert: boolean;
    readonly update: boolean;
    readonly delete: boolean;
  };
}

/** An argument of a function. */
export interface DocumentedArgument {
  readonly name: string;
  readonly value: ValueType;
  readonly required: boolean;
}

/** A function of the API, with its versions when several share its name. */
export interface DocumentedFunction {
  readonly name: string;
  readonly versions: readonly {
    readonly arguments: readonly DocumentedArgument[];
    /** The type of the single argument of a function that does not name it. */
    readonly unnamed?: ValueType;
  }[];
  readonly result: ValueType;
}

/** The type of value, whether or not it may be null. */
function typeOf(value: DescribedValue): ValueType {
  const known = value.anyOf?.find((candidate) => candidate.type !== 'null') ?? value;
  return {
    ...simpleType(known),
    ...(known.items === undefined ? {} : { items: simpleType(known.items) }),
  };
}

function simpleType({ type, format, pattern }: DescribedValue) {
  // The service gives a bigint as a string with a pattern: its digits.
  return { type, format: pattern === undefined ? format : 'digits' };
}

/** The name of a type, for a reader. */
export function typeName({ type, format, items }: ValueType): string {
  if (type === 'array') {
    return items === undefined ? 'array' : `array of ${typeName(items)}`;
  }
  if (type === undefined) {
    return 'any JSON';
  }
  return format === undefined ? type : `${type} (${format})`;
}

/**
 * The comment of a column. The service writes it before what it says of the key, the default and
 * the type, which the page shows on their own.
 */
function commentOf(description: string, column: Table['columns'][number], key: boolean): string {
  let comment = description;
  for (const note of [
    `SQL type: ${column.type}.`,
    ...(column.default === null ? [] : [`Default: ${column.default}.`]),
    ...(key ? ['Primary key.'] : []),
  ]) {
    if (comment.endsWith(note)) {
      comment = comment.slice(0, -note.length).trimEnd();
    }
  }
  return comment;
}

/** The tables and views that the API serves, in alphabetical order. */
export function documentedTables(
  description: ApiDescription,
  catalog: readonly Table[],
): DocumentedTable[] {
  return catalog
    .flatMap((table) => {
      const path = description.paths[`/${table.name}`];
      const row = description.components.schemas[table.name];
      if (path === undefined || row === undefined) {
        return [];
      }
      return [
        {
          name: table.name,
          kind: table.kind,
          comment: row.description ?? '',
          rowLevelSecurity: table.row_level_security,
          realtime: table.realtime,
          primaryKey: table.primary_key,
          columns: table.columns.flatMap((column) => {
            const value = row.properties?.[column.name];
            return value === undefined
              ? []
              : [
                  {
                    name: column.name,
                    sqlType: column.type,
                    value: typeOf(value),
                    nullable: column.nullable,
                    default: column.default,
                    comment: commentOf(
                      value.description ?? '',
                      column,
                      table.primary_key.includes(column.name),
                    ),
                    required: row.required?.includes(column.name) ?? false,
                    writable: !column.generated && !column.identity,
                  },
                ];
          }),
          methods: {
            read: path.get !== undefined,
            insert: path.post !== undefined,
            update: path.patch !== undefined,
            delete: path.delete !== undefined,
          },
        },
      ];
    })
    .sort((first, second) => first.name.localeCompare(second.name));
}

function argumentsOf(described: DescribedObject): DocumentedFunction['versions'][number] {
  if (described.properties === undefined) {
    return { arguments: [], unnamed: typeOf(described) };
  }
  return {
    arguments: Object.entries(described.properties).map(([name, value]) => ({
      name,
      value: typeOf(value),
      required: described.required?.includes(name) ?? false,
    })),
  };
}

const functionPrefix = '/rpc/';

/** The functions that the API serves, in alphabetical order. */
export function documentedFunctions(description: ApiDescription): DocumentedFunction[] {
  return Object.entries(description.paths)
    .flatMap(([path, { post }]) => {
      if (!path.startsWith(functionPrefix) || post === undefined) {
        return [];
      }
      const body = post.requestBody?.content?.['application/json'].schema ?? {};
      return [
        {
          name: path.slice(functionPrefix.length),
          versions: (body.oneOf ?? [body]).map(argumentsOf),
          result: typeOf(post.responses['200']?.content?.['application/json'].schema ?? {}),
        },
      ];
    })
    .sort((first, second) => first.name.localeCompare(second.name));
}
