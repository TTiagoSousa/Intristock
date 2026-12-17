import { describe, expect, it } from 'vitest';
import { mergeEvents } from './useLiveTests';
import type { Live_Event } from './useLiveTests';

const event = (id: number, time = id): Live_Event => ({ id: String(id), time, kind: 'system', data: {} });

describe('mergeEvents', () => {
  it('junta os novos à frente sem repetir', () => {
    const { events, trimmed } = mergeEvents([event(4), event(3)], [event(3), event(2), event(1)]);
    expect(events.map((item) => item.id)).toEqual(['4', '3', '2', '1']);
    expect(trimmed).toBe(false);
  });

  it('ordena pelo tempo quando os novos não são os mais recentes', () => {
    const { events } = mergeEvents([event(1), event(5)], [event(4), event(2)]);
    expect(events.map((item) => item.id)).toEqual(['5', '4', '2', '1']);
  });

  it('fica só com os mais recentes até ao limite', () => {
    const { events, trimmed } = mergeEvents([event(5), event(4)], [event(3), event(2), event(1)], 3);
    expect(events.map((item) => item.id)).toEqual(['5', '4', '3']);
    expect(trimmed).toBe(true);
  });
});
