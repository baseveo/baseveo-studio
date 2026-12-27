import { scriptString, shellArgument } from './quoting';

describe('scriptString', () => {
  it('writes a literal that reads back as the text, whatever it holds', () => {
    expect(scriptString('todos')).toBe("'todos'");
    expect(scriptString(`it's "a\\b"\n`)).toBe(`'it\\'s "a\\\\b"\\n'`);
  });
});

describe('shellArgument', () => {
  it('lets no character out of the quotes', () => {
    expect(shellArgument(`a'b $HOME`)).toBe(`'a'\\''b $HOME'`);
  });
});
