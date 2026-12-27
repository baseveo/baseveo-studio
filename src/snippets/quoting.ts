/**
 * Writes values into the code that Studio shows to copy.
 * @module
 */

/** A JavaScript string literal of text, in single quotes. */
export function scriptString(text: string): string {
  const escaped = JSON.stringify(text).slice(1, -1).replaceAll('\\"', '"').replaceAll("'", "\\'");
  return `'${escaped}'`;
}

/** An argument of a shell command, in single quotes. */
export function shellArgument(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}
