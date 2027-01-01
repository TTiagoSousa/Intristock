import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePersonalBankAccounts, type PersonalBankAccount } from '../../../../Hooks/Finances/usePersonalBankAccounts';
import { usePlatforms } from '../../../../Hooks/usePlatforms';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { localeOf } from '../../../../utils/locale';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
// Os mesmos formulários das contas da empresa (a mesma tabela, sem empresa)
import Bank_Account_Form_Popover from '../../Companies/Company_Suppliers/Bank_Account_Form_Popover';
import Bank_Account_Edit_Popover from '../../Companies/Company_Settings/Bank_Account_Edit_Popover';
import * as Icon from '../../../../Imports/icons';
import './Bank_Accounts.scss';

// As contas da pessoa: as que os ganhos, as despesas, as dívidas e os portefólios escolhem
const Bank_Accounts = () => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { bankAccounts, loading, saving, createBankAccount, updateBankAccount, deleteBankAccount } =
    usePersonalBankAccounts();
  const { platforms } = usePlatforms();
  const { currencies } = useCurrency();

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [toEdit, setToEdit] = useState<PersonalBankAccount | null>(null);
  const [toDelete, setToDelete] = useState<PersonalBankAccount | null>(null);

  const platformName = (id: string) => platforms.find((platform) => platform.id === id)?.name ?? '—';
  const currencyCode = (id: string) => currencies.find((currency) => currency.id === id)?.shortCode ?? '';
  const money = (value: string | number, currencyId: string) =>
    `${Number(value).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currencyCode(currencyId)}`;

  return (
    <div className="Bank_Accounts">
      <div className="Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('bankAccounts.title')}</span>
            <span className="Card_Subtitle">{t('bankAccounts.personalHint')}</span>
          </div>
          <div className="Card_Header_Action">
            <Simple_Button text={t('bankAccounts.addAccount')} onClick={() => setIsNewOpen(true)} />
          </div>
        </div>

        <div className="Bank_Accounts_Body">
          {loading && bankAccounts.length === 0 ? (
            <span className="Bank_Accounts_Message">{t('common.loading')}</span>
          ) : bankAccounts.length === 0 ? (
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('bankAccounts.personalEmpty')}</span>
              <span className="Empty_State_Text">{t('bankAccounts.personalEmptyHint')}</span>
              <Simple_Button text={t('bankAccounts.addAccount')} onClick={() => setIsNewOpen(true)} auto />
            </div>
          ) : (
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('bankAccounts.name')}</th>
                    <th>{t('bankAccounts.iban')}</th>
                    <th>{t('bankAccounts.platform')}</th>
                    <th className="Right">{t('bankAccounts.initialBalance')}</th>
                    <th>{t('bankAccounts.status')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {bankAccounts.map((account) => (
                    <tr key={account.id}>
                      <td>{account.name}</td>
                      <td className="Num Bank_Accounts_Iban">{account.iban || '—'}</td>
                      <td>{platformName(account.platformId)}</td>
                      <td className="Num Right">{money(account.initialBalance, account.currencyId)}</td>
                      <td>
                        <span className={`Pill ${account.status === 'active' ? 'Ok' : ''}`}>
                          <span className="Dot" />
                          {t(`bankAccounts.status${account.status === 'active' ? 'Active' : 'Inactive'}`)}
                        </span>
                      </td>
                      <td className="Right">
                        <div className="Row_Actions">
                          <button
                            type="button"
                            className="Row_Action"
                            onClick={() => setToEdit(account)}
                            title={t('common.edit')}
                            aria-label={t('common.edit')}
                          >
                            <Icon.Edit />
                          </button>
                          <button
                            type="button"
                            className="Row_Action Danger"
                            onClick={() => setToDelete(account)}
                            disabled={saving}
                            title={t('common.delete')}
                            aria-label={t('common.delete')}
                          >
                            <Icon.Trash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {isNewOpen && (
        <Bank_Account_Form_Popover
          companyName={t('bankAccounts.personalSubtitle')}
          onCreate={createBankAccount}
          onClose={() => setIsNewOpen(false)}
          onCreated={() => setIsNewOpen(false)}
        />
      )}

      {toEdit && (
        <Bank_Account_Edit_Popover
          account={toEdit}
          saving={saving}
          onClose={() => setToEdit(null)}
          onSubmit={(payload) => updateBankAccount(toEdit.id, payload)}
        />
      )}

      {toDelete && (
        <Confirm_Popover
          title={t('bankAccounts.deleteTitle')}
          subtitle={toDelete.name}
          message={t('bankAccounts.personalDeleteMessage', { name: toDelete.name })}
          confirmText={t('common.delete')}
          busy={saving}
          onClose={() => setToDelete(null)}
          onConfirm={async () => {
            if (await deleteBankAccount(toDelete.id)) setToDelete(null);
          }}
        />
      )}
    </div>
  );
};

export default Bank_Accounts;
