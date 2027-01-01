import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  googleApi,
  useGoogleConnections,
  type Email_Rule,
  type Google_Connection,
} from '../../../../Hooks/Companies/useGoogle';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import * as Icon from '../../../../Imports/icons';
import Apps_Shell, { type Apps_Company } from './Apps_Shell';
import Email_Rule_Popover from './Email_Rule_Popover';
import Gmail_Run_Buttons from './Gmail_Run_Buttons';

const FIELDS = ['all', 'name', 'labels', 'from', 'subject', 'keywords'] as const;
const STATES = ['all', 'active', 'inactive', 'bulk'] as const;

const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const haystack = (rule: Email_Rule, field: (typeof FIELDS)[number]) => {
  const parts = {
    name: [rule.name],
    labels: rule.labelPaths.map((entry) => entry.path),
    from: rule.fromContains,
    subject: rule.subjectContains,
    keywords: [...rule.keywords, ...rule.excludeKeywords],
  };
  return plain((field === 'all' ? Object.values(parts).flat() : parts[field]).join(' '));
};

/** As regras de todas as contas Gmail da empresa (uma a uma, pela ordem). */
const useAllRules = (companyId: string, accounts: Google_Connection[] | null) => {
  const [state, setState] = useState<{ key: string; rules: Email_Rule[] | null; error: string | null }>({
    key: '',
    rules: null,
    error: null,
  });
  const [version, setVersion] = useState(0);
  const key = `${accounts?.map((account) => account.id).join(',') ?? ''}#${version}`;
  useEffect(() => {
    if (!accounts) return;
    let cancelled = false;
    Promise.all(
      accounts.map((account) =>
        http
          .get<Email_Rule[]>(End_Points.Google_Endpoint(companyId, `connections/${account.id}/rules`))
          .then((response) => response.data),
      ),
    )
      .then((lists) => !cancelled && setState({ key, rules: lists.flat(), error: null }))
      .catch((reason) => !cancelled && setState({ key, rules: null, error: getErrorMessage(reason) }));
    return () => {
      cancelled = true;
    };
  }, [companyId, accounts, key]);
  return {
    rules: state.key === key ? state.rules : null,
    error: state.key === key ? state.error : null,
    reload: () => setVersion((value) => value + 1),
  };
};

const Rules_Body = ({ company }: { company: Apps_Company }) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const canEdit = can('apps.connect');
  const [params, setParams] = useSearchParams();
  const accountId = params.get('account');
  const accounts = useGoogleConnections(company.id, 'gmail');
  const all = useAllRules(company.id, accounts.data);
  const [search, setSearch] = useState('');
  const [field, setField] = useState<(typeof FIELDS)[number]>('all');
  const [stateFilter, setStateFilter] = useState<(typeof STATES)[number]>('all');
  const [editing, setEditing] = useState<{ rule: Email_Rule | null; connectionId: string } | null>(null);
  const [deleting, setDeleting] = useState<Email_Rule | null>(null);
  const [busy, setBusy] = useState(false);

  const account = accounts.data?.find((item) => item.id === accountId) ?? null;
  const accountsById = useMemo(() => new Map(accounts.data?.map((item) => [item.id, item])), [accounts.data]);
  const query = plain(search.trim());
  const rows = (all.rules ?? [])
    .filter((rule) => !account || rule.connectionId === account.id)
    .filter((rule) => !query || haystack(rule, field).includes(query))
    .filter((rule) =>
      stateFilter === 'active'
        ? rule.isActive
        : stateFilter === 'inactive'
          ? !rule.isActive
          : stateFilter === 'bulk'
            ? rule.mailKind === 'bulk'
            : true,
    );
  const runIds = (account ? [account] : (accounts.data ?? []))
    .filter((item) => item.status === 'active')
    .map((item) => item.id);

  const pickAccount = (id: string | null) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (id) next.set('account', id);
        else next.delete('account');
        return next;
      },
      { replace: true },
    );

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      all.reload();
      accounts.reload();
      return true;
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const move = (rule: Email_Rule, by: -1 | 1) => {
    const own = (all.rules ?? []).filter((item) => item.connectionId === rule.connectionId);
    const index = own.findIndex((item) => item.id === rule.id);
    const target = index + by;
    if (target < 0 || target >= own.length) return;
    const ids = own.map((item) => item.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void act(() =>
      http.put(End_Points.Google_Endpoint(company.id, `connections/${rule.connectionId}/rules/order`), { ids }),
    );
  };

  const newConnectionId = account?.id ?? (accounts.data?.length === 1 ? accounts.data[0].id : null);

  return (
    <>
      <div className="Page_Toolbar">
        <div className="Connected_Apps_Actions">
          {canEdit && <Gmail_Run_Buttons companyId={company.id} connectionIds={runIds} onDone={accounts.reload} />}
          {canEdit && (
            <Simple_Button
              text={t('connectedApps.rules.new')}
              onClick={() => newConnectionId && setEditing({ rule: null, connectionId: newConnectionId })}
              disabled={!newConnectionId}
              auto
            />
          )}
        </div>
      </div>
      {canEdit && !newConnectionId && (accounts.data?.length ?? 0) > 1 && (
        <span className="Connected_Apps_Message">{t('connectedApps.rules.pickAccount')}</span>
      )}

      {accounts.data && accounts.data.length > 1 && (
        <div className="Rule_Chips" role="group" aria-label={t('connectedApps.rules.accounts')}>
          <button
            type="button"
            className={!account ? 'Active' : ''}
            aria-pressed={!account}
            onClick={() => pickAccount(null)}
          >
            {t('connectedApps.rules.allAccounts')}
          </button>
          {accounts.data.map((item) => (
            <button
              key={item.id}
              type="button"
              className={account?.id === item.id ? 'Active' : ''}
              aria-pressed={account?.id === item.id}
              onClick={() => pickAccount(item.id)}
            >
              {item.email}
            </button>
          ))}
        </div>
      )}

      <div className="Card Rule_Filters">
        <Global_Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('connectedApps.rules.search')}
          icon={Icon.Search}
        />
        <div className="Rule_Filters_Row">
          <div className="Rule_Chips Small" role="group" aria-label={t('connectedApps.rules.searchIn')}>
            {FIELDS.map((value) => (
              <button
                key={value}
                type="button"
                className={field === value ? 'Active' : ''}
                aria-pressed={field === value}
                onClick={() => setField(value)}
              >
                {t(`connectedApps.rules.field_${value}`)}
              </button>
            ))}
          </div>
          <div className="Rule_Chips Small" role="group" aria-label={t('connectedApps.rules.show')}>
            {STATES.map((value) => (
              <button
                key={value}
                type="button"
                className={stateFilter === value ? 'Active' : ''}
                aria-pressed={stateFilter === value}
                onClick={() => setStateFilter(value)}
              >
                {t(`connectedApps.rules.state_${value}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {(accounts.error || all.error) && (
        <span className="Connected_Apps_Message Bad">{accounts.error ?? all.error}</span>
      )}

      {!all.rules ? (
        <span className="Connected_Apps_Message">
          {accounts.data?.length === 0 ? t('connectedApps.rules.noAccounts') : t('common.loading')}
        </span>
      ) : rows.length === 0 ? (
        <div className="Card">
          <div className="Empty_State">
            <span className="Empty_State_Title">
              {all.rules.length ? t('connectedApps.noResults') : t('connectedApps.rules.empty')}
            </span>
            {!all.rules.length && <span className="Empty_State_Text">{t('connectedApps.rules.emptyText')}</span>}
          </div>
        </div>
      ) : (
        <div className="Card Apps_List">
          {rows.map((rule) => (
            <div key={rule.id} className={`Rule_Row${rule.isActive ? '' : ' Off'}`}>
              <button
                type="button"
                role="switch"
                aria-checked={rule.isActive}
                aria-label={t('connectedApps.rules.active')}
                className={`Switch${rule.isActive ? ' On' : ''}`}
                disabled={!canEdit || busy}
                onClick={() =>
                  void act(() =>
                    googleApi.updateRule(company.id, rule.connectionId, rule.id, { isActive: !rule.isActive }),
                  )
                }
              />
              <div className="Rule_Row_Text">
                <span className="Rule_Row_Name">{rule.name}</span>
                <span className="Rule_Row_Meta">
                  {rule.labelPaths.map((entry) => (
                    <span key={entry.path} className="Rule_Label">
                      {entry.path}
                    </span>
                  ))}
                  {rule.mailKind !== 'any' && (
                    <span className="Pill">{t(`connectedApps.rules.mailKind_${rule.mailKind}`)}</span>
                  )}
                  {rule.stopProcessing && <span className="Pill">{t('connectedApps.rules.stopShort')}</span>}
                  {!account && accounts.data && accounts.data.length > 1 && (
                    <span className="Rule_Row_Account">{accountsById.get(rule.connectionId)?.email}</span>
                  )}
                </span>
              </div>
              {canEdit && (
                <div className="App_Row_Actions">
                  <button
                    type="button"
                    className="Rule_Icon"
                    aria-label={t('connectedApps.rules.moveUp')}
                    disabled={busy}
                    onClick={() => move(rule, -1)}
                  >
                    <Icon.Arrow_Up />
                  </button>
                  <button
                    type="button"
                    className="Rule_Icon Down"
                    aria-label={t('connectedApps.rules.moveDown')}
                    disabled={busy}
                    onClick={() => move(rule, 1)}
                  >
                    <Icon.Arrow_Up />
                  </button>
                  <button
                    type="button"
                    className="Rule_Icon"
                    aria-label={t('common.edit')}
                    onClick={() => setEditing({ rule, connectionId: rule.connectionId })}
                  >
                    <Icon.Edit />
                  </button>
                  <button
                    type="button"
                    className="Rule_Icon"
                    aria-label={t('common.delete')}
                    onClick={() => setDeleting(rule)}
                  >
                    <Icon.Trash />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {editing && (
        <Email_Rule_Popover
          companyId={company.id}
          connectionId={editing.connectionId}
          rule={editing.rule}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setAlert({ open: true, message: t('connectedApps.rules.saved'), type: 'success' });
            all.reload();
            accounts.reload();
          }}
        />
      )}

      {deleting && (
        <Confirm_Popover
          title={t('connectedApps.rules.deleteTitle')}
          subtitle={deleting.name}
          message={t('connectedApps.rules.deleteConfirm')}
          confirmText={t('common.delete')}
          busy={busy}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await act(() => googleApi.deleteRule(company.id, deleting.connectionId, deleting.id)))
              setDeleting(null);
          }}
        />
      )}
    </>
  );
};

/** As regras de email das contas Gmail da empresa (todas ou de uma, `?account=`), como no MyHomeLab. */
const Gmail_Rules = () => <Apps_Shell>{(company) => <Rules_Body company={company} />}</Apps_Shell>;

export default Gmail_Rules;
