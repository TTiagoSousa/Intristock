import { placeTask } from './placeTask';

const column = [
  { id: 'a', position: 1 },
  { id: 'b', position: 2 },
  { id: 'c', position: 3 },
];

describe('placeTask', () => {
  it('numa coluna vazia fica na 1', () => {
    expect(placeTask([], 'x', {})).toEqual({ position: 1 });
  });

  it('sem vizinho escolhido vai para o fim', () => {
    expect(placeTask(column, 'x', {})).toEqual({ position: 4 });
  });

  it('antes da primeira fica uma abaixo dela', () => {
    expect(placeTask(column, 'x', { beforeId: 'a' })).toEqual({ position: 0 });
  });

  it('entre duas fica a meio', () => {
    expect(placeTask(column, 'x', { beforeId: 'b' })).toEqual({
      position: 1.5,
    });
    expect(placeTask(column, 'x', { afterId: 'b' })).toEqual({ position: 2.5 });
  });

  it('arrastar dentro da coluna não conta com ela própria', () => {
    expect(placeTask(column, 'a', { afterId: 'c' })).toEqual({ position: 4 });
    expect(placeTask(column, 'c', { beforeId: 'b' })).toEqual({
      position: 1.5,
    });
  });

  it('vizinhos com a mesma posição pedem para renumerar', () => {
    const same = [
      { id: 'a', position: 1 },
      { id: 'b', position: 1 },
    ];
    expect(placeTask(same, 'x', { beforeId: 'b' })).toEqual({
      order: ['a', 'x', 'b'],
    });
  });
});
