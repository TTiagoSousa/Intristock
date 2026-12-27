import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAlert } from '../../../../../Contexts/Alert_Context';
import { useCompany } from '../../../../../Contexts/Company_Context';
import { localeOf } from '../../../../../utils/locale';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import {
  GITHUB_POLL_MINUTES,
  githubApi,
  useGithubConnections,
  useSoftwareList,
  type Github_Connection,
  type Github_Repository,
} from '../../../../../Hooks/Companies/useSoftware';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Confirm_Popover from '../../../../../Components/Confirm_Popover/Confirm_Popover';
import Github_Connect_Popover from './Github_Connect_Popover';
import * as Icon from '../../../../../Imports/icons';
import './Github_Connections.scss';

/**
 * As ligações da empresa ao GitHub, em Definições → Apps ligadas: uma chave por repositório
 * (liga-se na página do software). Cada cartão é um repositório: o software, se a chave pode
 * escrever nas issues, a última leitura e o erro; trocar a chave, o intervalo, o software, o
 * «ver para os workflows», verificar, pausar e apagar. As chaves de antes, com vários
 * repositórios, pedem que se escolha o delas. Usa as classes dos cartões do solidtime (`Time_App`).
 */
const Github_Connections = ({ companyId }: { companyId: string }) => {
  const { t, i18n } = useTranslation();
  const groupId = useId();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const canManage = can('software.edit');
  const locale = localeOf(i18n.language);
  const { data, error, reload } = useGithubConnections(companyId);
  const { data: software } = useSoftwareList(companyId);
  const [keeping, setKeeping] = useState<{ connection: Github_Connection; repo: Github_Repository } | null>(null);
  const [deleting, setDeleting] = useState<Github_Connection | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [tokens, setTokens] = useState<Record<string, string>>({});
  // As mudanças a um repositório aparecem logo (e voltam atrás se o pedido falhar)
  const [repoDrafts, setRepoDrafts] = useState<Record<string, Partial<Github_Repository>>>({});

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const run = async (id: string, action: () => Promise<unknown>, message?: string) => {
    setBusy(id);
    try {
      await action();
      if (message) setAlert({ open: true, message, type: 'success' });
      reload();
      return true;
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const updateRepo = async (repo: Github_Repository, changes: { softwareId?: string | null; watched?: boolean }) => {
    const optimistic: Partial<Github_Repository> = {};
    if (changes.watched !== undefined) optimistic.watched = changes.watched;
    if (changes.softwareId !== undefined)
      optimistic.software = software?.find((item) => item.id === changes.softwareId) ?? null;
    setRepoDrafts((current) => ({ ...current, [repo.id]: { ...current[repo.id], ...optimistic } }));
    try {
      const saved = await githubApi.updateRepository(companyId, repo.id, changes);
      setRepoDrafts((current) => ({ ...current, [repo.id]: { watched: saved.watched, software: saved.software } }));
    } catch (reason) {
      setRepoDrafts((current) => {
        const next = { ...current };
        delete next[repo.id];
        return next;
      });
      setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });
    }
  };

  const statusOf = (connection: Github_Connection) =>
    connection.paused
      ? { tone: '', text: t('software.statusPaused') }
      : connection.needsChoice
        ? { tone: 'Warn', text: t('software.statusChoose') }
        : connection.lastError
          ? { tone: 'Bad', text: t('software.statusError') }
          : { tone: 'Ok', text: t('software.statusActive') };

  const when = (value: string | null) =>
    value ? new Date(value).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }) : t('software.never');

  const softwareOptions = [
    { value: '', label: t('software.repoNone') },
    ...(software ?? []).map((item) => ({ value: item.id, label: item.name })),
  ];

  return (
    <section className="Github_Connections" aria-labelledby={`${groupId}-title`}>
      <div className="Github_Head">
        <div>
          <h2 id={`${groupId}-title`}>{t('software.githubTitle')}</h2>
          <div className="Software_Sub">{t('software.githubSubtitle')}</div>
        </div>
        {canManage && <Simple_Button text={t('software.connectRepo')} onClick={() => setConnecting(true)} small auto />}
      </div>

      {error && <span className="Software_Message Bad">{error}</span>}

      {!data ? (
        !error && <span className="Software_Message">{t('common.loading')}</span>
      ) : data.length === 0 ? (
        <div className="Card">
          <div className="Empty_State">
            <span className="Time_App_Mark" aria-hidden="true">
              <span className="Github_Mark_Icon">
                <Icon.Code />
              </span>
            </span>
            <span className="Empty_State_Title">{t('software.githubNoConnection')}</span>
            <span className="Empty_State_Text">{t('software.githubConnectWhere')}</span>
          </div>
        </div>
      ) : (
        data.map((connection) => {
          const status = statusOf(connection);
          const open = expanded.has(connection.id);
          const bodyId = `github-app-${connection.id}`;
          const repos = connection.repositories.map((repo) => ({ ...repo, ...repoDrafts[repo.id] }));
          const only = connection.needsChoice ? null : (repos[0] ?? null);
          const facts = only
            ? [
                { label: t('software.factSoftware'), value: only.software?.name ?? t('software.repoNone') },
                {
                  label: t('software.factWrite'),
                  value: connection.canWriteIssues ? t('software.writeYes') : t('software.writeNo'),
                },
                { label: t('software.factIssuesSynced'), value: when(only.issuesSyncedAt) },
                { label: t('software.factSynced'), value: when(connection.syncedAt) },
              ]
            : [
                { label: t('software.factRepos'), value: String(repos.length) },
                { label: t('software.factLinked'), value: String(repos.filter((repo) => repo.software).length) },
                { label: t('software.factSynced'), value: when(connection.syncedAt) },
              ];
          const newToken = tokens[connection.id] ?? '';
          return (
            <div key={connection.id} className={`Card Time_App${open ? ' Open' : ''}`}>
              <button
                type="button"
                className="Time_App_Head"
                aria-expanded={open}
                aria-controls={bodyId}
                onClick={() => toggle(connection.id)}
              >
                <span className="Time_App_Mark" aria-hidden="true">
                  <span className="Github_Mark_Icon">
                    <Icon.Code />
                  </span>
                </span>
                <div className="Time_App_Title">
                  <span className="Time_App_Name">
                    {only?.fullName ?? connection.name}
                    {only?.software && <span className="Time_App_Org"> · {only.software.name}</span>}
                  </span>
                  <span className="Software_Sub">
                    GitHub · @{connection.accountLogin}
                    {only ? ` · ${connection.canWriteIssues ? t('software.writeYes') : t('software.writeNo')}` : ''}
                  </span>
                </div>
                <span className={`Pill ${status.tone}`}>
                  <span className="Dot" />
                  {status.text}
                </span>
                <span className="Time_App_Chevron" aria-hidden="true">
                  <Icon.Chevron_Down />
                </span>
              </button>

              {open && (
                <div id={bodyId}>
                  <dl className="Time_App_Facts Github_Facts">
                    {facts.map((fact) => (
                      <div key={fact.label} className="Time_App_Fact">
                        <dt>{fact.label}</dt>
                        <dd className="Num">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>

                  {connection.lastError && <span className="Time_App_Error">{connection.lastError}</span>}

                  {connection.needsChoice && (
                    <div className="Github_Choose">
                      <span className="Software_Strong">{t('software.chooseTitle')}</span>
                      <span className="Software_Sub">{t('software.chooseText')}</span>
                    </div>
                  )}

                  <div className="Time_App_Settings">
                    <div className="Time_App_Setting">
                      <div className="Time_App_Setting_Text">
                        <span className="Time_App_Label" id={`${groupId}-poll-${connection.id}`}>
                          {t('software.githubPollMinutes')}
                        </span>
                        <span className="Software_Sub">{t('software.githubPollHint')}</span>
                      </div>
                      <div className="Tabs" role="group" aria-labelledby={`${groupId}-poll-${connection.id}`}>
                        {GITHUB_POLL_MINUTES.map((minutes) => (
                          <button
                            key={minutes}
                            type="button"
                            className={connection.pollMinutes === minutes ? 'Active' : ''}
                            aria-pressed={connection.pollMinutes === minutes}
                            disabled={!canManage || busy !== null}
                            onClick={() =>
                              void run(connection.id, () =>
                                githubApi.updateConnection(companyId, connection.id, { pollMinutes: minutes }),
                              )
                            }
                          >
                            {t(`software.every_${minutes}`)}
                          </button>
                        ))}
                      </div>
                    </div>
                    {canManage && (
                      <div className="Time_App_Setting">
                        <div className="Time_App_Setting_Text">
                          <label className="Time_App_Label" htmlFor={`github-token-${connection.id}`}>
                            {t('software.newToken')}
                          </label>
                          <span className="Software_Sub">{t('software.newTokenHint')}</span>
                        </div>
                        <div className="Time_App_Inline">
                          <Global_Input
                            id={`github-token-${connection.id}`}
                            type="password"
                            value={newToken}
                            maxLength={400}
                            autoComplete="off"
                            onChange={(event) =>
                              setTokens((current) => ({ ...current, [connection.id]: event.target.value }))
                            }
                          />
                          {newToken.trim() && (
                            <Simple_Button
                              text={t('common.save')}
                              small
                              auto
                              disabled={busy !== null}
                              onClick={async () => {
                                const ok = await run(
                                  connection.id,
                                  () =>
                                    githubApi.updateConnection(companyId, connection.id, { token: newToken.trim() }),
                                  t('software.tokenChanged'),
                                );
                                if (ok) setTokens((current) => ({ ...current, [connection.id]: '' }));
                              }}
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {repos.length === 0 ? (
                    <span className="Software_Message">{t('software.noRepos')}</span>
                  ) : (
                    <ul className="Github_Repos">
                      {repos.map((repo) => (
                        <li key={repo.id} className="Github_Repo">
                          <div className="Github_Repo_Text">
                            <a
                              className="Software_Link Software_Strong"
                              href={repo.htmlUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                            >
                              {repo.fullName}
                            </a>
                            <span className="Software_Sub">
                              {repo.private ? t('software.private') : t('software.public')}
                              {repo.defaultBranch ? ` · ${repo.defaultBranch}` : ''}
                            </span>
                          </div>
                          <div className="Github_Repo_Pick">
                            <label className="Github_Visually_Hidden" htmlFor={`github-repo-software-${repo.id}`}>
                              {t('software.repoSoftware', { name: repo.fullName })}
                            </label>
                            <Global_Dropdown
                              id={`github-repo-software-${repo.id}`}
                              value={repo.software?.id ?? ''}
                              disabled={!canManage}
                              searchable
                              onChange={(value) => void updateRepo(repo, { softwareId: String(value) || null })}
                              options={softwareOptions}
                            />
                          </div>
                          {connection.needsChoice ? (
                            canManage && (
                              <Simple_Button
                                text={t('software.keepRepo')}
                                onClick={() => setKeeping({ connection, repo })}
                                disabled={busy !== null}
                                variant="Ghost"
                                small
                                auto
                              />
                            )
                          ) : (
                            <div className="Github_Repo_Watch">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={repo.watched}
                                aria-label={`${t('software.repoWatched')} · ${repo.fullName}`}
                                className={`Switch${repo.watched ? ' On' : ''}`}
                                disabled={!canManage}
                                onClick={() => void updateRepo(repo, { watched: !repo.watched })}
                              />
                              <span className="Software_Sub">{t('software.repoWatched')}</span>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}

                  {canManage && (
                    <div className="Time_App_Foot">
                      <Simple_Button
                        text={t('common.delete')}
                        onClick={() => setDeleting(connection)}
                        variant="Quiet"
                        small
                        auto
                      />
                      <div className="Time_App_Foot_Actions">
                        <Simple_Button
                          text={connection.paused ? t('software.resume') : t('software.pause')}
                          onClick={() =>
                            void run(connection.id, () =>
                              githubApi.updateConnection(companyId, connection.id, { paused: !connection.paused }),
                            )
                          }
                          disabled={busy !== null}
                          variant="Ghost"
                          small
                          auto
                        />
                        <Simple_Button
                          text={t('software.checkKey')}
                          onClick={() =>
                            void run(
                              connection.id,
                              () => githubApi.refreshConnection(companyId, connection.id),
                              t('software.keyChecked'),
                            )
                          }
                          disabled={busy !== null}
                          small
                          auto
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })
      )}

      {connecting && (
        <Github_Connect_Popover
          companyId={companyId}
          softwareOptions={softwareOptions}
          onClose={() => setConnecting(false)}
          onConnected={() => {
            setConnecting(false);
            reload();
          }}
        />
      )}

      {keeping && (
        <Confirm_Popover
          title={t('software.keepTitle')}
          subtitle={keeping.repo.fullName}
          message={t('software.keepConfirm')}
          confirmText={t('software.keepRepo')}
          danger={false}
          busy={busy === keeping.connection.id}
          onClose={() => setKeeping(null)}
          onConfirm={async () => {
            const { connection, repo } = keeping;
            if (
              await run(
                connection.id,
                () => githubApi.keepRepository(companyId, connection.id, repo.id),
                t('software.kept'),
              )
            )
              setKeeping(null);
          }}
        />
      )}

      {deleting && (
        <Confirm_Popover
          title={t('software.githubDeleteTitle')}
          subtitle={deleting.name}
          message={t('software.githubDeleteConfirm')}
          confirmText={t('common.delete')}
          danger
          busy={busy === deleting.id}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await run(deleting.id, () => githubApi.deleteConnection(companyId, deleting.id))) setDeleting(null);
          }}
        />
      )}
    </section>
  );
};

export default Github_Connections;
