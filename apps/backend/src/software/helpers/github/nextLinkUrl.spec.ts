import { nextLinkUrl } from './nextLinkUrl';

describe('nextLinkUrl', () => {
  it('devolve a página seguinte', () => {
    const link =
      '<https://api.github.com/user/repos?per_page=100&page=2>; rel="next", <https://api.github.com/user/repos?per_page=100&page=5>; rel="last"';
    expect(nextLinkUrl(link)).toBe(
      'https://api.github.com/user/repos?per_page=100&page=2',
    );
  });

  it('encontra o next fora da primeira posição', () => {
    const link =
      '<https://api.github.com/x?page=1>; rel="prev", <https://api.github.com/x?page=3>; rel="next"';
    expect(nextLinkUrl(link)).toBe('https://api.github.com/x?page=3');
  });

  it('nulo na última página ou sem cabeçalho', () => {
    expect(
      nextLinkUrl(
        '<https://api.github.com/x?page=1>; rel="first", <https://api.github.com/x?page=2>; rel="prev"',
      ),
    ).toBeNull();
    expect(nextLinkUrl(null)).toBeNull();
    expect(nextLinkUrl('')).toBeNull();
  });
});
