import { projectIdentifier } from './projectIdentifier';
import { parseTaskKey, taskKey } from './taskKey';

describe('projectIdentifier', () => {
  it('usa o prefixo escolhido, só letras e números, até 6', () => {
    expect(projectIdentifier('Qualquer', 'app-1')).toBe('APP1');
    expect(projectIdentifier('Qualquer', 'abcdefghij')).toBe('ABCDEF');
  });

  it('sem ele, as iniciais das palavras com mais de 2 letras', () => {
    expect(projectIdentifier('Loja online da empresa')).toBe('LOE');
    expect(projectIdentifier('Site de vendas')).toBe('SV');
  });

  it('com uma palavra só, as três primeiras letras sem acentos', () => {
    expect(projectIdentifier('Atualizações')).toBe('ATU');
    expect(projectIdentifier('!!')).toBe('TAR');
  });
});

describe('taskKey', () => {
  it('junta o prefixo e o número', () => {
    expect(taskKey('APP', 12)).toBe('APP-12');
  });

  it('lê uma chave sem contar maiúsculas', () => {
    expect(parseTaskKey(' app-12 ')).toEqual({ identifier: 'APP', number: 12 });
    expect(parseTaskKey('APP 12')).toBeNull();
  });
});
