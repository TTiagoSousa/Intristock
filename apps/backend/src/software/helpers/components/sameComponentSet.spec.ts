import { sameComponentSet } from './sameComponentSet';

describe('sameComponentSet', () => {
  it('aceita as mesmas partes noutra ordem', () => {
    expect(sameComponentSet(['a', 'b', 'c'], ['c', 'a', 'b'])).toBe(true);
  });

  it('recusa partes a menos, repetidas ou de fora', () => {
    expect(sameComponentSet(['a', 'b'], ['a'])).toBe(false);
    expect(sameComponentSet(['a', 'b'], ['a', 'a'])).toBe(false);
    expect(sameComponentSet(['a', 'b'], ['a', 'x'])).toBe(false);
  });
});
