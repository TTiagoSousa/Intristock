import type { PointerEvent as React_Pointer_Event } from 'react';
import { useTranslation } from 'react-i18next';
import { ERROR_PORT, type Node_Type, type Workflow_Node } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import type { Node_Status } from './Workflow_Canvas';
import { NODE_HEIGHT, NODE_WIDTH, isTrigger, outputPorts, typeKey } from './workflowFormat';

interface Workflow_Node_Card_Props {
  node: Workflow_Node;
  type: Node_Type | undefined;
  selected: boolean;
  status?: Node_Status;
  problem: boolean;
  readOnly: boolean;
  // Está a desenhar-se uma ligação e este nó pode recebê-la
  connecting: boolean;
  onPointerDown: (event: React_Pointer_Event) => void;
  onPortPointerDown: (event: React_Pointer_Event, port: string) => void;
}

const APP_ICONS = { core: Icon.Workflow, github: Icon.Code, projects: Icon.Board };

/** Um nó no quadro: o ícone da app, o nome, o tipo, o estado numa execução e as portas. */
const Workflow_Node_Card = ({
  node,
  type,
  selected,
  status,
  problem,
  readOnly,
  connecting,
  onPointerDown,
  onPortPointerDown,
}: Workflow_Node_Card_Props) => {
  const { t } = useTranslation();
  const App_Icon = APP_ICONS[type?.app ?? 'core'];
  const ports = outputPorts(type);
  const trigger = isTrigger(node.type);
  const typeLabel = t(`workflows.nodes.${typeKey(node.type)}.label`, { defaultValue: node.type });

  return (
    <div
      className={[
        'Workflow_Node',
        `Category_${type?.category ?? 'logic'}`,
        selected ? 'Selected' : '',
        status ? `Status_${status}` : '',
        problem ? 'Has_Problem' : '',
        connecting ? 'Can_Receive' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: NODE_HEIGHT }}
      data-node-id={node.id}
      onPointerDown={onPointerDown}
    >
      {!trigger && <span className="Workflow_Port Input" aria-hidden="true" />}
      <span className="Workflow_Node_Icon" aria-hidden="true">
        <App_Icon />
      </span>
      <span className="Workflow_Node_Text">
        <span className="Workflow_Node_Name">{node.name || typeLabel}</span>
        <span className="Workflow_Node_Type">{typeLabel}</span>
      </span>
      {problem && (
        <span
          className="Workflow_Node_Badge"
          role="img"
          aria-label={t('workflows.editor.problem')}
          title={t('workflows.editor.problem')}
        >
          !
        </span>
      )}
      {status && status !== 'pending' && (
        <span
          className="Workflow_Node_Status"
          role="img"
          aria-label={t(`workflows.stepStatus.${status}`)}
          title={t(`workflows.stepStatus.${status}`)}
        />
      )}
      {ports.map((port, index) => (
        <span
          key={port}
          className={`Workflow_Port Output Port_${port}${readOnly ? '' : ' Connectable'}`}
          style={{ top: `${((index + 1) / (ports.length + 1)) * 100}%` }}
          title={t(`workflows.ports.${port}`)}
          onPointerDown={(event) => onPortPointerDown(event, port)}
        >
          {port !== 'out' && <span className="Workflow_Port_Label">{t(`workflows.ports.${port}`)}</span>}
        </span>
      ))}
      {type?.errorPort && (
        <span
          className={`Workflow_Port Error Port_${ERROR_PORT}${readOnly ? '' : ' Connectable'}`}
          title={t('workflows.ports.error')}
          onPointerDown={(event) => onPortPointerDown(event, ERROR_PORT)}
        />
      )}
    </div>
  );
};

export default Workflow_Node_Card;
