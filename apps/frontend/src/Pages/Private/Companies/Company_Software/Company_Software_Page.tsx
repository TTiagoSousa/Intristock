import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useCompany } from "../../../../Contexts/Company_Context";
import { useAlert } from "../../../../Contexts/Alert_Context";
import { useBreadcrumbSegmentLabel } from "../../../../Contexts/Breadcrumb_Context";
import { useCurrencyFormat } from "../../../../Hooks/useCurrencyFormat";
import { getErrorMessage } from "../../../../Hooks/useAsyncRequest";
import {
  notifySoftwareChanged,
  softwareApi,
  useSoftwareDetail,
  useSoftwarePayments,
} from "../../../../Hooks/Companies/useSoftware";
import Global_Pagination from "../../../../Components/Pagination/Global_Pagination/Global_Pagination";
import Simple_Button from "../../../../Components/Buttons/Simple_Button/Simple_Button";
import Confirm_Popover from "../../../../Components/Confirm_Popover/Confirm_Popover";
import { formatDateOnly } from "../../../../utils/dates";
import { localeOf } from "../../../../utils/locale";
import Software_Shell from "./Software_Shell";
import Software_Form_Popover from "./Software_Form_Popover";
import Software_Chart from "./Software_Chart";
import Software_Label_Chip from "./Software_Label_Chip";
import { STATUS_TONE } from "./softwareFormat";

type Company = {
  id: string;
  name: string;
  slug: string;
  currency: Parameters<ReturnType<typeof useCurrencyFormat>["formatIn"]>[1];
};

const Page_Body = ({ company }: { company: Company }) => {
  const { softwareSlug } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const [months, setMonths] = useState(12);
  const { data, error, reload } = useSoftwareDetail(
    company.id,
    softwareSlug,
    months,
  );
  const [paymentsPage, setPaymentsPage] = useState(1);
  const payments = useSoftwarePayments(company.id, softwareSlug, paymentsPage);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  useBreadcrumbSegmentLabel(softwareSlug, data?.software.name);

  if (!data) {
    return (
      <span className={`Earnings_Message${error ? " Bad" : ""}`}>
        {error ?? t("common.loading")}
      </span>
    );
  }

  const { software, totals } = data;
  const currency = data.currency ?? company.currency;
  // O sinal fica antes do símbolo: "-€17,87" e não "€-17,87"
  const money = (value: number) =>
    `${value < 0 ? "-" : ""}${formatIn(Math.abs(value), currency)}`;
  const date = (value: string) =>
    formatDateOnly(value, locale, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  const categoryLabel = (category: string | null) =>
    t(`software.category_${category ?? "none"}`);
  const canEdit = can("software.edit");
  const topCategory = Math.max(
    1,
    ...data.byCategory.map((row) => Math.max(row.costs, row.income)),
  );
  const remove = async () => {
    setBusy(true);
    try {
      await softwareApi.delete(company.id, software.id);
      notifySoftwareChanged();
      setAlert({ open: true, message: t("software.deleted"), type: "success" });
      navigate(`/Companies/${company.slug}/software/todos`);
    } catch (reason) {
      setAlert({ open: true, message: getErrorMessage(reason), type: "error" });
      setBusy(false);
    }
  };

  return (
    <>
      <div className="Page_Head">
        <div>
          <div className={`Software_Hero_Line Software_Mark_${software.color}`}>
            <span className="Software_Dot" />
            <h1>{software.name}</h1>
          </div>
          {software.tagline && (
            <p className="Software_Tagline">{software.tagline}</p>
          )}
          <div className="Page_Head_Sub Software_Head_Sub">
            <span className={`Pill ${STATUS_TONE[software.status]}`}>
              <span className="Dot" />
              {t(`software.status_${software.status}`)}
            </span>
            <span>{t(`software.kind_${software.kind}`)}</span>
            <span>·</span>
            <span>
              {software.pricingModel
                ? t(`software.pricing_${software.pricingModel}`)
                : t("software.pricingNone")}
            </span>
            {software.currentVersion && (
              <>
                <span>·</span>
                <span className="Num">
                  v{software.currentVersion.replace(/^v/i, "")}
                </span>
              </>
            )}
            {software.labels.map((label) => (
              <Software_Label_Chip key={label.id} label={label} />
            ))}
          </div>
        </div>
        <div className="Page_Head_Actions">
          {can("software.delete") && (
            <Simple_Button
              text={t("software.delete")}
              onClick={() => setDeleting(true)}
              variant="Quiet"
              auto
            />
          )}
          {canEdit && (
            <Simple_Button
              text={t("software.edit")}
              onClick={() => setEditing(true)}
              auto
            />
          )}
        </div>
      </div>

          {software.description && (
            <p className="Software_Description">{software.description}</p>
          )}

          <div className="Grid Auto_190">
            <div className="Card Tile Wave_Tile Down">
              <span className="Eyebrow">{t("software.cardCosts")}</span>
              <span className="Tile_Value">{money(totals.costs)}</span>
              <div className="Tile_Foot">
                {t("software.cardPayments", { count: totals.count })}
              </div>
            </div>
            <div className="Card Tile Wave_Tile Up">
              <span className="Eyebrow">{t("software.cardIncome")}</span>
              <span className="Tile_Value">{money(totals.income)}</span>
              <div className="Tile_Foot">
                {t("software.months", { count: months })}
              </div>
            </div>
            <div
              className={`Card Tile Wave_Tile ${totals.net < 0 ? "Down" : "Accent"} Big`}
            >
              <span className="Eyebrow">{t("software.cardNet")}</span>
              <span
                className={`Tile_Value ${totals.net < 0 ? "Software_Negative" : "Software_Positive"}`}
              >
                {money(totals.net)}
              </span>
              <div className="Tile_Foot">
                {software.launchedAt
                  ? t("software.cardLaunched", {
                      date: date(software.launchedAt),
                    })
                  : t("software.cardNotLaunched")}
              </div>
            </div>
          </div>

          <div className="Earnings_Panels">
            <div className="Card Earnings_Card">
              <div className="Card_Header">
                <div className="Card_Header_Text">
                  <span className="Card_Title">{t("software.aboutTitle")}</span>
                </div>
              </div>
              <div className="Software_Facts">
                <div className="Software_Fact">
                  <span className="Software_Fact_Label">
                    {t("software.owner")}
                  </span>
                  <span className="Software_Fact_Value">
                    {software.owner?.fullName ?? t("software.ownerNone")}
                  </span>
                </div>
                <div className="Software_Fact">
                  <span className="Software_Fact_Label">
                    {t("software.license")}
                  </span>
                  <span className="Software_Fact_Value">
                    {software.license ?? "—"}
                  </span>
                </div>
                <div className="Software_Fact">
                  <span className="Software_Fact_Label">
                    {t("software.startedAt")}
                  </span>
                  <span className="Software_Fact_Value">
                    {software.startedAt ? date(software.startedAt) : "—"}
                  </span>
                </div>
                <div className="Software_Fact">
                  <span className="Software_Fact_Label">
                    {t("software.launchedAt")}
                  </span>
                  <span className="Software_Fact_Value">
                    {software.launchedAt ? date(software.launchedAt) : "—"}
                  </span>
                </div>
                {software.audience && (
                  <div className="Software_Fact Full_Width">
                    <span className="Software_Fact_Label">
                      {t("software.audience")}
                    </span>
                    <span className="Software_Fact_Value">
                      {software.audience}
                    </span>
                  </div>
                )}
              </div>
              {software.techStack.length > 0 && (
                <div className="Software_Card_Tags">
                  <span className="Software_Fact_Label">
                    {t("software.techStack")}
                  </span>
                  <div className="Software_Tags">
                    {software.techStack.map((item) => (
                      <span key={item} className="Software_Chip">
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="Card Earnings_Card">
              <div className="Card_Header">
                <div className="Card_Header_Text">
                  <span className="Card_Title">{t("software.linksTitle")}</span>
                </div>
              </div>
              {!software.website &&
              !software.docsUrl &&
              !software.supportEmail ? (
                <div className="Earnings_Body">
                  <span className="Earnings_Message">
                    {t("software.linksEmpty")}
                  </span>
                </div>
              ) : (
                <div className="Software_Facts">
                  {software.website && (
                    <div className="Software_Fact">
                      <span className="Software_Fact_Label">
                        {t("software.website")}
                      </span>
                      <a
                        className="Software_Link"
                        href={software.website}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {software.website.replace(/^https?:\/\//, "")}
                      </a>
                    </div>
                  )}
                  {software.docsUrl && (
                    <div className="Software_Fact">
                      <span className="Software_Fact_Label">
                        {t("software.docsUrl")}
                      </span>
                      <a
                        className="Software_Link"
                        href={software.docsUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        {software.docsUrl.replace(/^https?:\/\//, "")}
                      </a>
                    </div>
                  )}
                  {software.supportEmail && (
                    <div className="Software_Fact">
                      <span className="Software_Fact_Label">
                        {t("software.supportEmail")}
                      </span>
                      <a
                        className="Software_Link"
                        href={`mailto:${software.supportEmail}`}
                      >
                        {software.supportEmail}
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="Card Earnings_Card">
            <div className="Card_Header">
              <div className="Card_Header_Text">
                <span className="Card_Title">{t("software.partsTitle")}</span>
                <span className="Card_Subtitle">
                  {t("software.partsSubtitle")}
                </span>
              </div>
            </div>
            {software.components.length === 0 ? (
              <div className="Earnings_Body">
                <span className="Earnings_Message">
                  {t("software.partsEmpty")}
                </span>
              </div>
            ) : (
              <ul className="Software_Repos">
                {software.components.map((part) => (
                  <li key={part.id} className="Software_Part_Row">
                    <div className="Software_Part_Line">
                      <span className="Software_Strong">{part.name}</span>
                      <span className="Software_Chip">
                        {t(`software.part_${part.kind}`)}
                      </span>
                      <span className={`Pill ${STATUS_TONE[part.status]}`}>
                        <span className="Dot" />
                        {t(`software.status_${part.status}`)}
                      </span>
                      {part.version && (
                        <span className="Software_Sub Num">
                          v{part.version.replace(/^v/i, "")}
                        </span>
                      )}
                    </div>
                    {(part.url || part.storeUrl) && (
                      <div className="Software_Part_Line">
                        {part.url && (
                          <a
                            className="Software_Link"
                            href={part.url}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            {part.url.replace(/^https?:\/\//, "")}
                          </a>
                        )}
                        {part.storeUrl && (
                          <a
                            className="Software_Link"
                            href={part.storeUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                          >
                            {t("software.partStore")}
                          </a>
                        )}
                      </div>
                    )}
                    {part.notes && (
                      <span className="Software_Sub">{part.notes}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Software_Chart
            byMonth={data.byMonth}
            months={months}
            onMonths={setMonths}
            format={money}
          />

          <div className="Earnings_Panels">
            <div className="Card Earnings_Card">
              <div className="Card_Header">
                <div className="Card_Header_Text">
                  <span className="Card_Title">
                    {t("software.byCategoryTitle")}
                  </span>
                  <span className="Card_Subtitle">
                    {t("software.byCategorySubtitle")}
                  </span>
                </div>
              </div>
              <div className="Earnings_Body">
                {data.byCategory.length === 0 ? (
                  <span className="Earnings_Message">
                    {t("software.noChartData")}
                  </span>
                ) : (
                  <div className="Earnings_Shares">
                    {data.byCategory.map((row) => (
                      <div key={row.category}>
                        <div className="Earnings_Share_Head">
                          <span>
                            {categoryLabel(
                              row.category === "none" ? null : row.category,
                            )}
                          </span>
                          <span
                            className={`Num ${row.net < 0 ? "Software_Negative" : ""}`}
                          >
                            {money(row.net)}
                          </span>
                        </div>
                        {row.costs > 0 && (
                          <div
                            className="Earnings_Share_Track"
                            title={`${t("software.cardCosts")} ${money(row.costs)}`}
                          >
                            <div
                              className="Earnings_Share_Fill Loss"
                              style={{
                                width: `${(row.costs / topCategory) * 100}%`,
                              }}
                            />
                          </div>
                        )}
                        {row.income > 0 && (
                          <div
                            className="Earnings_Share_Track Software_Share_Second"
                            title={`${t("software.cardIncome")} ${money(row.income)}`}
                          >
                            <div
                              className="Earnings_Share_Fill"
                              style={{
                                width: `${(row.income / topCategory) * 100}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>

          <div className="Card Earnings_Card">
            <div className="Card_Header">
              <div className="Card_Header_Text">
                <span className="Card_Title">
                  {t("software.paymentsTitle")}
                </span>
                <span className="Card_Subtitle">
                  {t("software.paymentsSubtitle")}
                </span>
              </div>
              {can("payments.view") && (
                <Link
                  className="Software_Link Software_Header_Link"
                  to={`/Companies/${company.slug}/compras/pagamentos`}
                >
                  {t("software.openPayments")}
                </Link>
              )}
            </div>
            {!payments.data ? (
              <div className="Earnings_Body">
                <span
                  className={`Earnings_Message${payments.error ? " Bad" : ""}`}
                >
                  {payments.error ?? t("common.loading")}
                </span>
              </div>
            ) : payments.data.total === 0 ? (
              <div className="Earnings_Body">
                <span className="Earnings_Message">
                  {t("software.noPayments")}
                </span>
              </div>
            ) : (
              <>
                <div className="Table_Wrap">
                  <table className="Table">
                    <thead>
                      <tr>
                        <th>{t("software.colDate")}</th>
                        <th>{t("software.colType")}</th>
                        <th>{t("software.colCategory")}</th>
                        <th>{t("software.colDescription")}</th>
                        <th className="Right">{t("software.colAmount")}</th>
                        <th className="Right">
                          {t("software.colCompanyAmount")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.data.items.map((payment) => (
                        <tr
                          key={payment.id}
                          className={
                            payment.status === "completed"
                              ? ""
                              : "Software_Muted_Row"
                          }
                        >
                          <td className="Num">{date(payment.paymentDate)}</td>
                          <td>
                            {t(`software.type_${payment.paymentType}`)}
                            {payment.status !== "completed" && (
                              <span className="Pill Software_Pill">
                                {t(`software.paymentStatus_${payment.status}`)}
                              </span>
                            )}
                          </td>
                          <td>{categoryLabel(payment.softwareCategory)}</td>
                          <td>
                            <div className="Software_Name_Cell">
                              <span>
                                {payment.description ||
                                  payment.reference ||
                                  "—"}
                              </span>
                              {payment.supplier && (
                                <span className="Software_Sub">
                                  {payment.supplier.name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="Right Num">
                            {formatIn(payment.amount, payment.currency)}
                          </td>
                          <td
                            className={`Right Num ${payment.paymentType === "pay" ? "Software_Negative" : payment.paymentType === "receive" ? "Software_Positive" : ""}`}
                          >
                            {money(
                              payment.paymentType === "pay"
                                ? -payment.companyAmount
                                : payment.companyAmount,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {payments.data.total > payments.data.pageSize && (
                  <Global_Pagination
                    page={payments.data.page}
                    totalPages={Math.ceil(
                      payments.data.total / payments.data.pageSize,
                    )}
                    onPageChange={setPaymentsPage}
                    totalItems={payments.data.total}
                    pageSize={payments.data.pageSize}
                  />
                )}
              </>
            )}
          </div>

      {editing && (
        <Software_Form_Popover
          companyId={company.id}
          companyName={company.name}
          software={software}
          onClose={() => setEditing(false)}
          onSaved={(saved, partsError) => {
            setEditing(false);
            setAlert(
              partsError
                ? {
                    open: true,
                    message: t("software.partsSaveFailed", {
                      error: partsError,
                    }),
                    type: "error",
                  }
                : { open: true, message: t("software.saved"), type: "success" },
            );
            // Outro nome dá outro slug: o endereço acompanha
            if (saved.slug !== softwareSlug)
              navigate(`/Companies/${company.slug}/software/${saved.slug}`, {
                replace: true,
              });
            else reload();
          }}
        />
      )}

      {deleting && (
        <Confirm_Popover
          title={t("software.deleteTitle")}
          subtitle={software.name}
          message={t("software.deleteConfirm")}
          confirmText={t("software.delete")}
          danger
          busy={busy}
          onClose={() => setDeleting(false)}
          onConfirm={() => void remove()}
        />
      )}
    </>
  );
};

/**
 * A página de um software: o nome, a frase e as etiquetas, os números (custos, receitas, líquido), o
 * que é (responsável, licença, datas, público, tecnologias), os links, as partes, os custos vs
 * receitas por mês, os pagamentos por categoria e a lista dos pagamentos.
 */
const Company_Software_Page = () => (
  <Software_Shell>
    {(company) => <Page_Body company={company} />}
  </Software_Shell>
);

export default Company_Software_Page;
