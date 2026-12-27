import { assetLockDates } from './assetAudit';

const asset = { acquisitionDate: new Date('2026-01-10'), disposedAt: null };

describe('assetLockDates', () => {
  it('o nome e as notas não tocam datas', () => {
    expect(assetLockDates(asset, { name: 'X', notes: 'y' })).toEqual([]);
  });

  it('mexer na aquisição toca a data de antes e a de depois', () => {
    expect(assetLockDates(asset, { acquisitionDate: new Date('2026-08-01') })).toEqual([
      new Date('2026-01-10'),
      new Date('2026-08-01'),
    ]);
    expect(assetLockDates(asset, { acquisitionValue: 100 })).toEqual([new Date('2026-01-10')]);
  });

  it('abater toca a data do abate (e a antiga, se havia)', () => {
    expect(assetLockDates(asset, { status: 'abatido', disposedAt: new Date('2026-09-01') })).toEqual([
      new Date('2026-09-01'),
    ]);
    const disposed = { ...asset, disposedAt: new Date('2026-03-01') };
    expect(assetLockDates(disposed, { status: 'em_uso' })).toEqual([new Date('2026-03-01')]);
  });
});
