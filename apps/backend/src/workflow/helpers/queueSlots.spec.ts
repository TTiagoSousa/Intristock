import { queueSlots } from './queueSlots';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 27, 10, minute));

describe('queueSlots', () => {
  it('cada workflow até ao seu máximo, e os workflows não esperam uns pelos outros', () => {
    const slots = queueSlots(
      [
        { workflowId: 'A', maxParallel: 1, oldest: at(0) },
        { workflowId: 'B', maxParallel: 2, oldest: at(1) },
        { workflowId: 'C', maxParallel: 1, oldest: at(2) },
      ],
      new Map(),
      200,
    );
    expect(slots).toEqual([
      { workflowId: 'A', take: 1 },
      { workflowId: 'B', take: 2 },
      { workflowId: 'C', take: 1 },
    ]);
  });

  it('um workflow cheio (centenas em fila, maxParallel 1) não tapa os outros', () => {
    const slots = queueSlots(
      [
        { workflowId: 'busy', maxParallel: 1, oldest: at(0) },
        { workflowId: 'other', maxParallel: 1, oldest: at(30) },
      ],
      new Map([['busy', 1]]),
      200,
    );
    expect(slots).toEqual([{ workflowId: 'other', take: 1 }]);
  });

  it('conta as que já correm e respeita o máximo ao todo', () => {
    const slots = queueSlots(
      [
        { workflowId: 'A', maxParallel: 10, oldest: at(0) },
        { workflowId: 'B', maxParallel: 10, oldest: at(1) },
      ],
      new Map([['A', 4]]),
      8,
    );
    expect(slots).toEqual([
      { workflowId: 'A', take: 6 },
      { workflowId: 'B', take: 2 },
    ]);
  });

  it('pela ordem da mais antiga em fila, e um máximo de 0 conta como 1', () => {
    const slots = queueSlots(
      [
        { workflowId: 'late', maxParallel: 0, oldest: at(9) },
        { workflowId: 'early', maxParallel: 0, oldest: at(1) },
      ],
      new Map(),
      1,
    );
    expect(slots).toEqual([{ workflowId: 'early', take: 1 }]);
  });
});
