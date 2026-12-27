import { metadataChanges, parseMetadata } from './metadata';

describe('parseMetadata', () => {
  it('reads a JSON object, and nothing else', () => {
    expect(parseMetadata('{"plan": "pro"}')).toEqual({ metadata: { plan: 'pro' } });
    for (const text of ['', '{plan}', '[]', 'null', '"pro"', '3']) {
      expect(parseMetadata(text)).toHaveProperty('error');
    }
  });
});

describe('metadataChanges', () => {
  it('sends the keys that changed, and those that went as null', () => {
    expect(
      metadataChanges(
        { provider: 'email', plan: 'free', limits: { seats: 1 }, beta: true },
        { provider: 'email', plan: 'pro', limits: { seats: 1 }, region: 'eu' },
      ),
    ).toEqual({ plan: 'pro', region: 'eu', beta: null });
  });

  it('sends nothing when nothing changed', () => {
    expect(metadataChanges({ tags: ['a'] }, { tags: ['a'] })).toBeNull();
  });
});
