import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAlert } from "../../../../Contexts/Alert_Context";
import { getErrorMessage } from "../../../../Hooks/useAsyncRequest";
import {
  GITHUB_ISSUE_STATUSES,
  githubApi,
  useSoftwareIssues,
  type Github_Issue,
  type Github_Issue_Status,
  type Software_Issue_Column,
  type Software_Issue_Filters,
  type Software_Issues as Software_Issues_Data,
} from "../../../../Hooks/Companies/useSoftware";
import Global_Dropdown from "../../../../Components/Inputs/Global_Dropdown/Global_Dropdown";
import Global_Input from "../../../../Components/Inputs/Global_Input/Global_Input";
import Simple_Button from "../../../../Components/Buttons/Simple_Button/Simple_Button";
import { localeOf } from "../../../../utils/locale";
import { ISSUE_STATUS_TONE } from "./softwareFormat";

interface Software_Issues_Props {
  companyId: string;
  softwareSlug: string;
  canEdit: boolean;
  // Sem repositórios: o botão de ligar um
  onConnect: (() => void) | null;
}

const ALL = "";
// A pesquisa só vai ao servidor depois de parar de escrever
const SEARCH_DELAY_MS = 300;

/**
 * As issues e os PRs do software num quadro pelo estado do IntriStock (Backlog → Cancelada), com
 * os filtros (issue/PR, etiqueta, autor, aberta/fechada no GitHub, pesquisa — feitos no
 * servidor), as primeiras de cada coluna e o «Carregar mais», e o «Atualizar» (lê já no
 * GitHub). Mudar o estado é logo no ecrã e volta atrás se falhar; para Concluída ou Cancelada
 * fecha a issue no GitHub e de volta reabre-a, só com uma chave que pode escrever. Uma issue
 * que o GitHub já não tem sai do quadro.
 */
const Software_Issues = ({
  companyId,
  softwareSlug,
  canEdit,
  onConnect,
}: Software_Issues_Props) => {
  const { t, i18n } = useTranslation();
  const { setAlert } = useAlert();
  const locale = localeOf(i18n.language);
  const [syncing, setSyncing] = useState(false);
  const [kind, setKind] = useState(ALL);
  const [state, setState] = useState(ALL);
  const [label, setLabel] = useState(ALL);
  const [author, setAuthor] = useState(ALL);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [loadingMore, setLoadingMore] = useState<Github_Issue_Status | null>(
    null,
  );

  useEffect(() => {
    const timer = window.setTimeout(
      () => setQuery(search.trim()),
      SEARCH_DELAY_MS,
    );
    return () => window.clearTimeout(timer);
  }, [search]);

  const filters: Software_Issue_Filters = {
    ...(kind ? { kind: kind as "issue" | "pull" } : {}),
    ...(state ? { state: state as "open" | "closed" } : {}),
    ...(label ? { label } : {}),
    ...(author ? { author } : {}),
    ...(query ? { search: query } : {}),
  };
  const { data, error, reload } = useSoftwareIssues(
    companyId,
    softwareSlug,
    filters,
  );
  // As colunas como estão no ecrã (as mudanças de estado e o «Carregar mais»), da resposta `source`
  const [local, setLocal] = useState<{
    source: Software_Issues_Data;
    columns: Software_Issue_Column[];
  } | null>(null);
  const columns = data
    ? local && local.source === data
      ? local.columns
      : data.columns
    : [];
  const setColumns = (
    update: (current: Software_Issue_Column[]) => Software_Issue_Column[],
  ) => {
    if (!data) return;
    setLocal((previous) => ({
      source: data,
      columns: update(
        previous && previous.source === data ? previous.columns : data.columns,
      ),
    }));
  };

  const shown = columns.reduce((sum, column) => sum + column.total, 0);
  const labels = data?.labels ?? [];
  const authors = data?.authors ?? [];
  const filtered = Boolean(kind || state || label || author || search.trim());

  if (!data) {
    return (
      <span className={`Earnings_Message${error ? " Bad" : ""}`}>
        {error ?? t("common.loading")}
      </span>
    );
  }

  const repositories = data.repositories;
  const repoName = new Map(
    repositories.map((repo) => [repo.id, repo.fullName]),
  );
  const readOnly = repositories.filter(
    (repo) => !repo.connection.canWriteIssues,
  );
  const lastSync = repositories
    .map((repo) => repo.issuesSyncedAt)
    .filter((value): value is string => Boolean(value))
    .sort()
    .at(-1);

  if (repositories.length === 0) {
    return (
      <div className="Card">
        <div className="Empty_State">
          <span className="Empty_State_Title">
            {t("software.issuesNoRepo")}
          </span>
          <span className="Empty_State_Text">
            {t("software.issuesNoRepoText")}
          </span>
          {onConnect && (
            <Simple_Button
              text={t("software.connectRepo")}
              onClick={onConnect}
              auto
            />
          )}
        </div>
      </div>
    );
  }

  const sync = async () => {
    setSyncing(true);
    try {
      const results = await githubApi.syncIssues(companyId, softwareSlug);
      const failed = results.find((result) => result.error);
      setAlert(
        failed
          ? { open: true, message: failed.error!, type: "error" }
          : {
              open: true,
              message: t("software.issuesSynced", {
                count: results.reduce(
                  (sum, result) => sum + (result.count ?? 0),
                  0,
                ),
              }),
              type: "success",
            },
      );
      setLocal(null);
      reload();
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: "error" });
    } finally {
      setSyncing(false);
    }
  };

  // Tira a issue da coluna dela e (com `into`) põe-na no topo de outra, com os totais
  const place = (
    current: Software_Issue_Column[],
    issue: Github_Issue,
    into: Github_Issue | null,
  ) =>
    current.map((column) => {
      let issues = column.issues;
      let total = column.total;
      if (issues.some((item) => item.id === issue.id)) {
        issues = issues.filter((item) => item.id !== issue.id);
        total -= 1;
      }
      if (into && column.status === into.status) {
        issues = [into, ...issues];
        total += 1;
      }
      return { ...column, issues, total };
    });

  const move = async (issue: Github_Issue, status: Github_Issue_Status) => {
    if (issue.status === status) return;
    const before = columns;
    setColumns((current) => place(current, issue, { ...issue, status }));
    try {
      const result = await githubApi.updateIssue(companyId, issue.id, status);
      if (result.github === "missing" || !result.issue) {
        setColumns((current) => place(current, issue, null));
        setAlert({
          open: true,
          message: t("software.issueMissing"),
          type: "info",
        });
        return;
      }
      const saved = result.issue;
      setColumns((current) => place(current, issue, saved));
      if (result.github === "failed")
        setAlert({
          open: true,
          message: t("software.issueGithubFailed", {
            error: result.message ?? "",
          }),
          type: "error",
        });
      else if (result.github === "local" && issue.kind === "issue")
        setAlert({
          open: true,
          message: t("software.issueLocalOnly"),
          type: "info",
        });
    } catch (reason) {
      setColumns(() => before);
      setAlert({ open: true, message: getErrorMessage(reason), type: "error" });
    }
  };

  const loadMore = async (column: Software_Issue_Column) => {
    setLoadingMore(column.status);
    try {
      const next = await githubApi.moreIssues(
        companyId,
        softwareSlug,
        column.status,
        column.issues.length,
        filters,
      );
      setColumns((current) =>
        current.map((item) => {
          if (item.status !== column.status) return item;
          const seen = new Set(item.issues.map((issue) => issue.id));
          return {
            ...item,
            total: next.total,
            issues: [
              ...item.issues,
              ...next.issues.filter((issue) => !seen.has(issue.id)),
            ],
          };
        }),
      );
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: "error" });
    } finally {
      setLoadingMore(null);
    }
  };

  const when = (value: string) =>
    new Date(value).toLocaleDateString(locale, {
      day: "2-digit",
      month: "short",
    });
  const statusOptions = GITHUB_ISSUE_STATUSES.map((value) => ({
    value,
    label: t(`software.issue_${value}`),
  }));

  return (
    <>
      <div className="Card Earnings_Toolbar">
        <div className="Earnings_Filter Inline">
          <span className="Eyebrow">{t("software.issuesTitle")}</span>
          <span className="Software_Sub">
            {t("software.issuesTotal", { count: shown })}
            {" · "}
            {lastSync
              ? t("software.issuesLastSync", {
                  date: new Date(lastSync).toLocaleString(locale, {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
                })
              : t("software.issuesNeverSynced")}
          </span>
        </div>
        <div className="Earnings_Register">
          <Simple_Button
            text={
              syncing ? t("software.issuesSyncing") : t("software.issuesSync")
            }
            onClick={() => void sync()}
            disabled={syncing}
            variant="Ghost"
            auto
          />
        </div>
      </div>

      {readOnly.length > 0 && (
        <div className="Card Software_Issues_Note">
          <span className="Software_Strong">
            {t("software.issuesReadOnlyTitle")}
          </span>
          <span className="Software_Sub">
            {t("software.issuesReadOnlyText", {
              repos: readOnly.map((repo) => repo.fullName).join(", "),
            })}
          </span>
        </div>
      )}

      <div className="Card Earnings_Filter_Card">
        <div className="Earnings_Filters">
          <div className="Earnings_Filter">
            <span className="Eyebrow">{t("software.filterKind")}</span>
            <Global_Dropdown
              value={kind}
              onChange={(value) => setKind(String(value))}
              options={[
                { value: ALL, label: t("software.filterAll") },
                { value: "issue", label: t("software.kindIssue") },
                { value: "pull", label: t("software.kindPull") },
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow">{t("software.filterState")}</span>
            <Global_Dropdown
              value={state}
              onChange={(value) => setState(String(value))}
              options={[
                { value: ALL, label: t("software.filterAll") },
                { value: "open", label: t("software.stateOpen") },
                { value: "closed", label: t("software.stateClosed") },
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow">{t("software.filterLabel")}</span>
            <Global_Dropdown
              value={label}
              searchable
              onChange={(value) => setLabel(String(value))}
              options={[
                { value: ALL, label: t("software.filterAll") },
                ...labels.map((name) => ({ value: name, label: name })),
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow">{t("software.filterAuthor")}</span>
            <Global_Dropdown
              value={author}
              searchable
              onChange={(value) => setAuthor(String(value))}
              options={[
                { value: ALL, label: t("software.filterAll") },
                ...authors.map((name) => ({ value: name, label: name })),
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="software-issues-search">
              {t("software.filterSearch")}
            </label>
            <Global_Input
              id="software-issues-search"
              value={search}
              maxLength={100}
              placeholder={t("software.filterSearchPlaceholder")}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="Earnings_Clear"
            disabled={!filtered}
            onClick={() => {
              setKind(ALL);
              setState(ALL);
              setLabel(ALL);
              setAuthor(ALL);
              setSearch("");
            }}
          >
            {t("software.filterClear")}
          </button>
        </div>
      </div>

      <div className="Software_Board">
        {GITHUB_ISSUE_STATUSES.map((status) => {
          const column = columns.find((item) => item.status === status) ?? {
            status,
            total: 0,
            issues: [],
          };
          return (
            <section
              key={status}
              className="Card Software_Board_Column"
              aria-label={t(`software.issue_${status}`)}
            >
              <div className="Software_Board_Head">
                <span className={`Pill ${ISSUE_STATUS_TONE[status]}`}>
                  <span className="Dot" />
                  {t(`software.issue_${status}`)}
                </span>
                <span className="Num Software_Sub">{column.total}</span>
              </div>
              <div className="Software_Board_List">
                {column.issues.length === 0 ? (
                  <span className="Software_Board_Empty">
                    {t("software.issuesColumnEmpty")}
                  </span>
                ) : (
                  column.issues.map((issue) => (
                    <article key={issue.id} className="Software_Issue">
                      <div className="Software_Issue_Top">
                        <span
                          className={`Software_Issue_Kind ${issue.state === "closed" ? "Closed" : ""}`}
                        >
                          {issue.kind === "pull"
                            ? issue.mergedAt
                              ? t("software.prMerged")
                              : issue.draft
                                ? t("software.prDraft")
                                : t("software.kindPull")
                            : t("software.kindIssue")}
                          {issue.state === "closed" && !issue.mergedAt
                            ? ` · ${t("software.stateClosed")}`
                            : ""}
                        </span>
                        <span className="Num Software_Sub">
                          #{issue.number}
                        </span>
                      </div>
                      <a
                        className="Software_Issue_Title"
                        href={issue.url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {issue.title}
                      </a>
                      {issue.labels.length > 0 && (
                        <div className="Software_Tags">
                          {issue.labels.map((name) => (
                            <span key={name} className="Software_Chip">
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                      <span className="Software_Sub">
                        {[
                          repositories.length > 1
                            ? repoName.get(issue.repositoryId)
                            : null,
                          issue.author ? `@${issue.author}` : null,
                          when(issue.updatedAtGithub),
                          issue.comments
                            ? t("software.issueComments", {
                                count: issue.comments,
                              })
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {issue.statusChangedBy && issue.statusChangedAt && (
                        <span className="Software_Sub">
                          {t("software.issueMovedBy", {
                            name: issue.statusChangedBy.fullName,
                            date: when(issue.statusChangedAt),
                          })}
                        </span>
                      )}
                      {canEdit && (
                        <Global_Dropdown
                          id={`software-issue-${issue.id}`}
                          value={issue.status}
                          onChange={(value) =>
                            void move(issue, value as Github_Issue_Status)
                          }
                          options={statusOptions}
                        />
                      )}
                    </article>
                  ))
                )}
                {column.issues.length < column.total && (
                  <Simple_Button
                    text={
                      loadingMore === status
                        ? t("common.loading")
                        : t("software.issuesLoadMore", {
                            count: column.total - column.issues.length,
                          })
                    }
                    onClick={() => void loadMore(column)}
                    disabled={loadingMore !== null}
                    variant="Ghost"
                    small
                  />
                )}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
};

export default Software_Issues;
