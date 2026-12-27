import type { CompanyAuditEvent } from '../../../../Hooks/Companies/useCompanyAudit';
import { describeAuditEvent, type Audit_Formatters } from './auditText';

interface Audit_Event_Row_Props {
  event: CompanyAuditEvent;
  formatters: Audit_Formatters;
}

/** Uma alteração: quando, a frase e, com vários campos, a lista do antes → depois. */
const Audit_Event_Row = ({ event, formatters }: Audit_Event_Row_Props) => {
  const text = describeAuditEvent(event, formatters);
  return (
    <li className="Audit_Event">
      <time className="Audit_Event_When Numeric" dateTime={event.createdAt}>
        {formatters.dateTime(event.createdAt)}
      </time>
      <div className="Audit_Event_Body">
        <span className="Audit_Event_Summary">{text.summary}</span>
        {text.changes.length > 0 && (
          <ul className="Audit_Event_Changes">
            {text.changes.map((line) => (
              <li key={line.field}>
                <span className="Audit_Event_Field">{line.label}</span>
                {!line.hideValues && (
                  <span className="Audit_Event_Values">
                    {line.from} <span className="Audit_Event_Arrow">→</span> {line.to}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
};

export default Audit_Event_Row;
