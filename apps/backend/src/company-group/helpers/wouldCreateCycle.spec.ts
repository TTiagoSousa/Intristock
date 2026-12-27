import { wouldCreateCycle } from './wouldCreateCycle';

const tree = (links: Record<string, string | null>) => (id: string) =>
  links[id];

describe('wouldCreateCycle', () => {
  it('aceita tirar a mãe', () => {
    expect(wouldCreateCycle('a', null, tree({}))).toBe(false);
  });

  it('recusa a própria empresa como mãe', () => {
    expect(wouldCreateCycle('a', 'a', tree({ a: null }))).toBe(true);
  });

  it('recusa uma filha (ou neta) como mãe', () => {
    // c → b → a
    const links = tree({ a: null, b: 'a', c: 'b' });
    expect(wouldCreateCycle('a', 'b', links)).toBe(true);
    expect(wouldCreateCycle('a', 'c', links)).toBe(true);
  });

  it('aceita uma empresa de outro ramo', () => {
    const links = tree({ a: null, b: 'a', x: null, y: 'x' });
    expect(wouldCreateCycle('b', 'y', links)).toBe(false);
    expect(wouldCreateCycle('x', 'b', links)).toBe(false);
  });

  it('não fica preso num ciclo que já existia', () => {
    const links = tree({ p: 'q', q: 'p' });
    expect(wouldCreateCycle('a', 'p', links)).toBe(false);
  });
});
