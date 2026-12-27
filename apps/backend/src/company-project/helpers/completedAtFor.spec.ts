import { cleanLabels } from './cleanLabels';
import { completedAtFor } from './completedAtFor';
import { readProjectSettings } from './readProjectSettings';

const now = new Date('2026-12-27T10:00:00Z');
const before = new Date('2026-12-01T10:00:00Z');

describe('completedAtFor', () => {
  it('entrar numa fechada põe a data', () => {
    expect(completedAtFor('started', 'completed', null, now)).toBe(now);
  });

  it('de uma fechada para outra fica a que tinha', () => {
    expect(completedAtFor('completed', 'cancelled', before, now)).toBe(before);
  });

  it('voltar a abrir tira-a', () => {
    expect(completedAtFor('completed', 'started', before, now)).toBeNull();
  });
});

describe('cleanLabels', () => {
  it('tira os espaços, as vazias e as repetidas', () => {
    expect(cleanLabels([' bug ', 'Bug', '', 'ui  fix'])).toEqual([
      'bug',
      'ui fix',
    ]);
  });
});

describe('readProjectSettings', () => {
  it('o que falta vem por omissão', () => {
    expect(readProjectSettings(null)).toEqual({
      defaultStateId: null,
      labels: [],
    });
  });

  it('lê as etiquetas e acerta as cores', () => {
    expect(
      readProjectSettings({
        defaultStateId: 's',
        labels: [{ name: 'bug', color: 9 }, { x: 1 }],
      }),
    ).toEqual({
      defaultStateId: 's',
      labels: [{ name: 'bug', color: 1 }],
    });
  });
});
