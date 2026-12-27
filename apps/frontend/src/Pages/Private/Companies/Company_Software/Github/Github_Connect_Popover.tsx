import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../../Components/Popover_Shell/Popover_Shell';
import Global_Input from '../../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Dropdown from '../../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import { getErrorMessage } from '../../../../../Hooks/useAsyncRequest';
import { GITHUB_POLL_MINUTES, githubApi, type Github_Check } from '../../../../../Hooks/Companies/useSoftware';
import './Github_Connections.scss';

interface Github_Connect_Popover_Props {
  companyId: string;
  // O software a que o repositório fica ligado; sem ele (das Apps ligadas) escolhe-se na lista
  softwareId?: string;
  softwareName?: string;
  softwareOptions?: { value: string; label: string }[];
  onClose: () => void;
  onConnected: () => void;
}

/**
 * Ligar um repositório ao software: o token (fine-grained, de um repositório; validado no GitHub
 * sem nada se gravar nem escrever), o repositório (se o token vê vários, escolhe-se um) e o
 * intervalo. O token fica no servidor, cifrado; o browser nunca o volta a ver.
 */
const Github_Connect_Popover = ({
  companyId,
  softwareId,
  softwareName,
  softwareOptions,
  onClose,
  onConnected,
}: Github_Connect_Popover_Props) => {
  const { t } = useTranslation();
  const groupId = useId();
  const [token, setToken] = useState('');
  const [checked, setChecked] = useState<Github_Check | null>(null);
  const [githubId, setGithubId] = useState<number | null>(null);
  const [pickedSoftware, setPickedSoftware] = useState('');
  const [pollMinutes, setPollMinutes] = useState<number>(5);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const check = async () => {
    if (!token.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await githubApi.check(companyId, token.trim());
      setChecked(result);
      setGithubId(result.repositories.length === 1 ? result.repositories[0].githubId : null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    if (busy || githubId === null) return;
    setBusy(true);
    setError(null);
    try {
      await githubApi.connect(companyId, {
        token: token.trim(),
        githubId,
        softwareId: softwareId ?? (pickedSoftware || null),
        pollMinutes,
      });
      onConnected();
    } catch (reason) {
      setError(getErrorMessage(reason));
      setBusy(false);
    }
  };

  const chosen = checked?.repositories.find((repo) => repo.githubId === githubId) ?? null;

  return (
    <Popover_Shell onClose={onClose} className="Narrow" confirmDiscard={Boolean(token.trim())}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('software.githubConnectTitle')}</span>
          {softwareName && <span className="Popover_Subtitle">{softwareName}</span>}
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        {!checked ? (
          <div
            className="Form_Field"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void check();
              }
            }}
          >
            <label htmlFor="github-connect-token">{t('software.githubToken')}</label>
            <Global_Input
              id="github-connect-token"
              type="password"
              value={token}
              maxLength={400}
              autoComplete="off"
              placeholder="github_pat_…"
              onChange={(event) => setToken(event.target.value)}
            />
            <span className="Field_Hint">{t('software.githubTokenHint')}</span>
          </div>
        ) : (
          <>
            <div className="Github_Account">
              {checked.account.avatarUrl && (
                <img className="Github_Avatar" src={checked.account.avatarUrl} alt="" width={32} height={32} />
              )}
              <div className="Github_Account_Text">
                <span className="Software_Strong">{t('software.githubAccount', { login: checked.account.login })}</span>
                <span className="Software_Sub">
                  {t('software.githubReposFound', { count: checked.repositories.length })}
                </span>
              </div>
            </div>

            {checked.repositories.length === 0 ? (
              <span className="Field_Hint Software_Error">{t('software.githubNoRepos')}</span>
            ) : (
              <div className="Form_Field">
                <label id={`${groupId}-repo`}>{t('software.githubRepository')}</label>
                {checked.repositories.length > 1 && <span className="Field_Hint">{t('software.githubPickOne')}</span>}
                <div className="Github_Repo_Choices" role="radiogroup" aria-labelledby={`${groupId}-repo`}>
                  {checked.repositories.map((repo) => (
                    <label key={repo.githubId} className="Github_Repo_Choice">
                      <input
                        type="radio"
                        name={`${groupId}-repo`}
                        checked={githubId === repo.githubId}
                        onChange={() => setGithubId(repo.githubId)}
                      />
                      <span className="Github_Repo_Choice_Text">
                        <span className="Software_Strong">{repo.fullName}</span>
                        {repo.description && <span className="Software_Sub">{repo.description}</span>}
                      </span>
                      {repo.private && <span className="Pill">{t('software.private')}</span>}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {chosen && (
              <span className={`Github_Write_Note ${chosen.canWriteIssues ? 'Ok' : ''}`}>
                {chosen.canWriteIssues === null
                  ? t('software.githubWriteLater')
                  : chosen.canWriteIssues
                    ? t('software.githubCanWrite')
                    : t('software.githubReadOnly')}
              </span>
            )}

            {!softwareId && softwareOptions && (
              <div className="Form_Field">
                <label htmlFor="github-connect-software">{t('software.factSoftware')}</label>
                <Global_Dropdown
                  id="github-connect-software"
                  value={pickedSoftware}
                  searchable
                  onChange={(value) => setPickedSoftware(String(value))}
                  options={softwareOptions}
                />
              </div>
            )}

            <div className="Form_Field">
              <label id={`${groupId}-poll`}>{t('software.githubPollMinutes')}</label>
              <div className="Tabs" role="group" aria-labelledby={`${groupId}-poll`}>
                {GITHUB_POLL_MINUTES.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    className={pollMinutes === minutes ? 'Active' : ''}
                    aria-pressed={pollMinutes === minutes}
                    onClick={() => setPollMinutes(minutes)}
                  >
                    {t(`software.every_${minutes}`)}
                  </button>
                ))}
              </div>
              <span className="Field_Hint">{t('software.githubPollHint')}</span>
            </div>
          </>
        )}
        {error && <span className="Field_Hint Software_Error">{error}</span>}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button
            text={checked ? t('software.back') : t('common.cancel')}
            onClick={checked ? () => setChecked(null) : onClose}
            variant="Ghost"
          />
        </div>
        <div className="Form_Action">
          {checked ? (
            <Simple_Button
              text={t('software.githubSave')}
              onClick={() => void connect()}
              disabled={busy || githubId === null}
            />
          ) : (
            <Simple_Button
              text={t('software.githubCheck')}
              onClick={() => void check()}
              disabled={busy || !token.trim()}
            />
          )}
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Github_Connect_Popover;
