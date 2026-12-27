import { documentPermission, isDocumentEntityType } from './documentPermission';

describe('documentPermission', () => {
  it('segue a área do registo', () => {
    expect(documentPermission('supplier', 'view')).toBe('suppliers.view');
    expect(documentPermission('asset', 'upload')).toEqual([
      'assets.create',
      'assets.edit',
    ]);
    expect(documentPermission('item', 'delete')).toBe('items.delete');
    expect(documentPermission('invoice', 'upload')).toEqual([
      'invoices.create',
      'invoices.edit',
    ]);
  });

  it('os da empresa são das definições', () => {
    expect(documentPermission('company', 'view')).toBe('settings.view');
    expect(documentPermission('company', 'upload')).toBe('settings.edit');
    expect(documentPermission('company', 'delete')).toBe('settings.edit');
  });

  it('só aceita os tipos conhecidos', () => {
    expect(isDocumentEntityType('supplier')).toBe(true);
    expect(isDocumentEntityType('payment')).toBe(false);
  });
});
