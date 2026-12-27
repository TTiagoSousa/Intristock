import { describe, expect, it, vi } from 'vitest';
import type { Software_Component } from '../../../../Hooks/Companies/useSoftware';
import { draftOf, emptyPart, saveParts } from './softwareParts';

const component = (id: string, position: number, name = id): Software_Component => ({
  id,
  softwareId: 's',
  name,
  kind: 'web',
  status: 'live',
  url: null,
  storeUrl: null,
  version: null,
  notes: '',
  position,
});

const api = () => {
  let counter = 0;
  return {
    create: vi.fn(() => Promise.resolve({ id: `new-${++counter}` })),
    update: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    reorder: vi.fn(() => Promise.resolve()),
  };
};

describe('saveParts', () => {
  it('sem mudanças não pede nada', async () => {
    const original = [component('a', 0), component('b', 1)];
    const calls = api();
    await saveParts(original, original.map(draftOf), calls);
    expect(calls.create).not.toHaveBeenCalled();
    expect(calls.update).not.toHaveBeenCalled();
    expect(calls.remove).not.toHaveBeenCalled();
    expect(calls.reorder).not.toHaveBeenCalled();
  });

  it('apaga as que saíram, corrige as mudadas e cria as novas no fim sem reordenar', async () => {
    const original = [component('a', 0), component('b', 1)];
    const calls = api();
    const parts = [
      { ...draftOf(original[0]), name: 'Site' },
      { ...emptyPart(), name: 'App' },
    ];
    await saveParts(original, parts, calls);
    expect(calls.remove).toHaveBeenCalledWith('b');
    expect(calls.update).toHaveBeenCalledWith('a', expect.objectContaining({ name: 'Site' }));
    expect(calls.create).toHaveBeenCalledTimes(1);
    expect(calls.reorder).not.toHaveBeenCalled();
  });

  it('reordena quando a ordem do ecrã não é a do servidor', async () => {
    const original = [component('a', 0), component('b', 1)];
    const calls = api();
    await saveParts(original, [{ ...emptyPart(), name: 'Novo' }, draftOf(original[1]), draftOf(original[0])], calls);
    expect(calls.reorder).toHaveBeenCalledWith(['new-1', 'b', 'a']);
  });
});
