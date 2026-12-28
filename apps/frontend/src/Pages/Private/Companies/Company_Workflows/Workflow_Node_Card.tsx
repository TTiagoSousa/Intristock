import type { PointerEvent as React_Pointer_Event } from 'react';
import { useTranslation } from 'react-i18next';
import { ERROR_PORT, type Node_Type, type Workflow_Node } from '../../../../Hooks/Workflows/workflowTypes';
import type { Node_Status } from './Workflow_Canvas';
import Node_Icon from './Node_Icon';
import { NODE_WIDTH, isTrigger, nodeHeight, typeKey } from './workflowFormat';

interface Workflow_Node_Card_Props {
  node: Workflow_Node;
  type: Node_Type | undefined;
  ports: string[];
  subtitle: string;
  selected: boolean;
  status?: Node_Status;
  simulated: boolean;
  problems: string[];
  warnings: string[];
  readOnly: boolean;
  // Está a desenhar-se uma ligação e este nó pode recebê-la
  connecting: boolean;
  onPointerDown: (event: React_Pointer_Event) => void;
  onPortPointerDown: (event: React_Pointer_Event, port: string) => void;
}

/**
 * Um nó no quadro: o ícone, o nome, o que faz, o estado numa execução ou numa
 * simulação, os problemas e os avisos (com o texto ao passar) e as portas — as de
 * saída à direita (uma por caso ou categoria), a de erro em baixo.
 */
const Workflow_Node_Card = ({
  node,
  type,
  ports,
  subtitle,
  selected,
  status,
  simulated,
  problems,
  warnings,
  readOnly,
  connecting,
  onPointerDown,
  onPortPointerDown,
}: Workflow_Node_Card_Props) => {
  const { t } = useTranslation();
  const trigger = isTrigger(node.type);
  const key = typeKey(node.type);
  const typeLabel = t(`workflows.nodes.${key}.title`, { defaultValue: node.type });
  const portLabel = (port: string) => t(`workflows.ports.${port}`, { defaultValue: port });

  return (
    <div
      className={[
        'Workflow_Node',
        `Category_${type?.category ?? 'flow'}`,
        selected ? 'Selected' : '',
        status ? `Status_${status}` : '',
        simulated ? 'Simulated' : '',
        problems.length ? 'Has_Problem' : '',
        connecting ? 'Can_Receive' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ left: node.x, top: node.y, width: NODE_WIDTH, height: nodeHeight(ports.length) }}
      data-node-id={node.id}
      onPointerDown={onPointerDown}
    >
      {!trigger && <span className="Workflow_Port Input" aria-hidden="true" />}
      <Node_Icon type={node.type} definition={type} />
      <span className="Workflow_Node_Text">
        <span className="Workflow_Node_Name">{node.name || typeLabel}</span>
        <span className="Workflow_Node_Type">{subtitle || typeLabel}</span>
      </span>
      {(problems.length > 0 || warnings.length > 0) && (
        <span className="Workflow_Node_Badges">
          {problems.length > 0 && (
            <span
              className="Workflow_Node_Badge"
              role="img"
              aria-label={t('workflows.editor.problem')}
              title={`${t('workflows.editor.problem')}:\n${problems.join('\n')}`}
            >
              !
            </span>
          )}
          {warnings.length > 0 && (
            <span
              className="Workflow_Node_Badge Warning"
              role="img"
              aria-label={t('workflows.editor.warning')}
              title={`${t('workflows.editor.warning')}:\n${warnings.join('\n')}`}
            >
              ?
            </span>
          )}
        </span>
      )}
      {status && status !== 'pending' && (
        <span
          className="Workflow_Node_Status"
          role="img"
          aria-label={t(`workflows.stepStatus.${status}`)}
          title={
            simulated
              ? `${t(`workflows.stepStatus.${status}`)} · ${t('workflows.simulate.simulated')}`
              : t(`workflows.stepStatus.${status}`)
          }
        />
      )}
      {ports.map((port, index) => (
        <span
          key={port}
          className={`Workflow_Port Output Port_${['out', 'yes', 'no', 'true', 'false'].includes(port) ? port : 'case'}${
            readOnly ? '' : ' Connectable'
          }`}
          style={{ top: `${((index + 1) / (ports.length + 1)) * 100}%` }}
          title={portLabel(port)}
          onPointerDown={(event) => onPortPointerDown(event, port)}
        >
          {port !== 'out' && <span className="Workflow_Port_Label">{portLabel(port)}</span>}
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
