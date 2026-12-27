import { normalizeTechStack } from './normalizeTechStack';

describe('normalizeTechStack', () => {
  it('tira os espaços, as vazias e as repetidas sem contar maiúsculas', () => {
    expect(
      normalizeTechStack([' React ', 'react', '', 'Nest  JS', 'NestJS']),
    ).toEqual(['React', 'Nest JS', 'NestJS']);
  });

  it('mantém a ordem em que vieram', () => {
    expect(normalizeTechStack(['Postgres', 'Flutter', 'Go'])).toEqual([
      'Postgres',
      'Flutter',
      'Go',
    ]);
  });
});
