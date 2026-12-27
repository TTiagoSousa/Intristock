import { renderTemplate, valueAt } from './renderTemplate';

const data = {
  issue: {
    title: 'O login falha',
    url: 'https://github.com/a/b/issues/7',
    number: 7,
    labels: ['bug', 'login'],
    draft: false,
  },
  n2: { taskId: 't1', meta: { a: 1 } },
};

describe('renderTemplate', () => {
  it('troca as fichas pelos valores', () => {
    expect(renderTemplate('[#{{issue.number}}] {{ issue.title }}', data)).toBe(
      '[#7] O login falha',
    );
    expect(renderTemplate('{{issue.url}}', data)).toBe(
      'https://github.com/a/b/issues/7',
    );
  });

  it('listas de textos com vírgulas, objetos em JSON, sim/não como texto', () => {
    expect(renderTemplate('{{issue.labels}}', data)).toBe('bug, login');
    expect(renderTemplate('{{n2.meta}}', data)).toBe('{"a":1}');
    expect(renderTemplate('{{issue.draft}}', data)).toBe('false');
  });

  it('o que não existe fica vazio', () => {
    expect(renderTemplate('a{{issue.nada}}b{{pr.title}}c', data)).toBe('abc');
    expect(renderTemplate(undefined, data)).toBe('');
  });

  it('não sobe ao protótipo', () => {
    expect(valueAt(data, 'issue.constructor')).toBeUndefined();
    expect(renderTemplate('{{issue.__proto__}}', data)).toBe('');
  });
});
