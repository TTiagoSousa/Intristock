import { CSV_MAX_ROWS, csvCell, toCsv } from './toCsv';

describe('toCsv', () => {
  it('starts with the BOM, separates with ; and ends rows with CRLF', () => {
    const csv = toCsv(
      [
        { header: 'a', value: (r: { a: string }) => r.a },
        { header: 'b', value: () => 1 },
      ],
      [{ a: 'x' }],
    );
    expect(csv).toBe('\uFEFFa;b\r\nx;1\r\n');
  });

  it('quotes cells with ;, quotes and newlines', () => {
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('diz "olá"')).toBe('"diz ""olá"""');
    expect(csvCell('linha\nnova')).toBe('"linha\nnova"');
    expect(csvCell('simples')).toBe('simples');
  });

  it('writes numbers with a dot and dates as ISO', () => {
    expect(csvCell(1234.5)).toBe('1234.5');
    expect(csvCell({ toFixed: () => '', toString: () => '12.3400' })).toBe(
      '12.3400',
    );
    const date = new Date('2026-03-04T10:20:30.000Z');
    expect(csvCell(date)).toBe('2026-03-04T10:20:30.000Z');
    expect(csvCell(date, 'date')).toBe('2026-03-04');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(Number.NaN)).toBe('');
    expect(csvCell(true)).toBe('true');
  });

  it('caps the rows', () => {
    const rows = Array.from({ length: CSV_MAX_ROWS + 5 }, (_, i) => i);
    const csv = toCsv([{ header: 'n', value: (n: number) => n }], rows);
    expect(csv.split('\r\n').length - 2).toBe(CSV_MAX_ROWS);
  });
});
