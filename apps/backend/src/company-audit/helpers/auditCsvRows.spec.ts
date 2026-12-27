import { toCsv } from 'src/common/csv/toCsv';
import { AUDIT_CSV_COLUMNS, auditCsvRows } from './auditCsvRows';

const event = (changes: Record<string, [unknown, unknown]>) => ({
  id: 'e1',
  entity: 'payment',
  entityId: 'p1',
  action: 'update',
  label: 'FT 1',
  changes,
  createdAt: new Date('2026-12-27T10:00:00.000Z'),
  user: { id: 'u1', name: 'Ana' },
});

describe('auditCsvRows', () => {
  it('uma linha por campo mudado', () => {
    const rows = auditCsvRows([
      event({ amount: ['100', '120'], status: ['draft', 'completed'] }),
    ]);
    expect(rows.map((row) => [row.field, row.before, row.after])).toEqual([
      ['amount', '100', '120'],
      ['status', 'draft', 'completed'],
    ]);
  });

  it('uma linha sem campo quando não há campos', () => {
    expect(auditCsvRows([event({})])).toHaveLength(1);
  });

  it('no CSV, com a data em ISO', () => {
    const csv = toCsv(
      AUDIT_CSV_COLUMNS,
      auditCsvRows([event({ amount: [100, 120.5] })]),
    );
    expect(csv.split('\r\n')[1]).toBe(
      '2026-12-27T10:00:00.000Z;Ana;payment;p1;update;FT 1;amount;100;120.5',
    );
  });
});
