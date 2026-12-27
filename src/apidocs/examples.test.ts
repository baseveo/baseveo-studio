import { apiDescriptionSchema } from '../api/schemas';
import type { ProjectConnection } from '../home/connection';
import { apiDescription, documentedTodos, orderLines } from '../test-support/apiDescription';
import { documentedFunctions, documentedTables, typeName } from './description';
import { functionExample, tableExamples } from './examples';

const connection: ProjectConnection = {
  apiURL: 'https://api.example.com',
  anonKey: 'anon-key',
  database: { host: null, port: null },
};
const description = apiDescriptionSchema.parse(apiDescription);
const [lines, todos] = documentedTables(description, [documentedTodos, orderLines]);
const [addTodo, importAll] = documentedFunctions(description);

function samples(table: typeof todos) {
  return new Map(
    table === undefined
      ? []
      : tableExamples(connection, table).map((example) => [example.title, example.code]),
  );
}

describe('documentedTables', () => {
  it('separates the comment of a column from what the service adds to it', () => {
    expect(
      todos?.columns.map(({ name, comment, required }) => ({ name, comment, required })),
    ).toEqual([
      { name: 'id', comment: '', required: false },
      { name: 'title', comment: 'Shown in the list.', required: true },
      { name: 'done', comment: '', required: false },
    ]);
    expect(todos?.comment).toBe('What is left to do.');
  });

  it('names the JSON type of a value, null or not', () => {
    expect(lines?.columns.map((column) => typeName(column.value))).toEqual([
      'string (uuid)',
      'integer',
      'string (decimal)',
      'array of string',
    ]);
  });

  it('leaves out a table that the API does not serve', () => {
    expect(documentedTables(description, [{ ...documentedTodos, name: 'private' }])).toEqual([]);
  });
});

describe('tableExamples', () => {
  it('inserts the required columns, and changes one that is not the key', () => {
    expect(samples(todos).get('Insert a row')?.['baseveo-js']).toBe(
      "const { data, error } = await baseveo.from('todos')\n  .insert({ title: 'text' });",
    );
    expect(samples(todos).get('Update a row')?.['baseveo-js']).toBe(
      "const { data, error } = await baseveo.from('todos')\n  .update({ title: 'text' })\n  .eq('id', '1');",
    );
  });

  it('quotes names, and filters on every column of the key', () => {
    const update = samples(lines).get('Update a row');
    expect(update?.['baseveo-js']).toBe(
      "const { data, error } = await baseveo.from('Bob\\'s lines')\n" +
        "  .update({ 'price, net': '19.90' })\n" +
        "  .eq('order id', '123e4567-e89b-12d3-a456-426614174000')\n" +
        "  .eq('line', 1);",
    );
    expect(update?.curl).toBe(
      "curl -X PATCH 'https://api.example.com/rest/v1/Bob'\\''s%20lines" +
        "?order%20id=eq.123e4567-e89b-12d3-a456-426614174000&line=eq.1' \\\n" +
        "  -H 'apikey: anon-key' \\\n" +
        "  -H 'Prefer: return=representation' \\\n" +
        "  -H 'Content-Type: application/json' \\\n" +
        `  -d '{"price, net":"19.90"}'`,
    );
  });

  it('shows Realtime only for a table that is published', () => {
    expect(samples(todos).has('Follow the changes')).toBe(true);
    expect(samples(lines).has('Follow the changes')).toBe(false);
  });

  it('shows only what the API lets do, and no write of one row without a key', () => {
    const view = todos && {
      ...todos,
      primaryKey: [],
      methods: { ...todos.methods, insert: false },
    };
    expect([...samples(view).keys()]).toEqual(['Read rows', 'Follow the changes']);
  });
});

describe('functionExample', () => {
  it('gives the arguments that have no default', () => {
    const code = addTodo && functionExample(connection, addTodo).code;
    expect(code?.['baseveo-js']).toBe(
      "const { data, error } = await baseveo.rpc('add_todo', { title: 'text' });",
    );
    expect(code?.curl).toContain(`-d '{"title":"text"}'`);
  });

  it('sends the only argument of a function that does not name it as the body', () => {
    const code = importAll && functionExample(connection, importAll).code;
    expect(code?.['baseveo-js']).toContain('call it with curl');
    expect(code?.curl).toContain(`-d '{"key":"value"}'`);
  });
});
