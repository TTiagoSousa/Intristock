import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { ERROR_PORT, type Node_Type, type Workflow_Node } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import type { Node_Status } from './Workflow_Canvas';
import Node_Icon from './Node_Icon';
import { isTrigger, typeKey } from './workflowFormat';

export interface Workflow_Node_Data extends Record<string, unknown> {
  node: Workflow_Node;
  type: Node_Type | undefined;
  ports: string[];
  subtitle: string;
  status?: Node_Status;
  simulated: boolean;
  problems: string[];
  warnings: string[];
  readOnly: boolean;
}

export type Workflow_Flow_Node = Node<Workflow_Node_Data, 'step'>;

const KNOWN_PORTS = ['out', 'yes', 'no', 'true', 'false'];

/**
 * Um passo no quadro, como no MyHomeLab: o ícone, o nome, o que faz, o lápis nos que
 * escrevem, o «!» dos problemas e o «?» dos avisos (o texto ao passar), o estado numa
 * execução ou numa simulação e as bolinhas — a entrada à esquerda, as saídas à direita
 * (uma por caso ou categoria, com o nome) e a de erro em baixo.
 */
const Workflow_Node_Card = ({ data, selected }: NodeProps<Workflow_Flow_Node>) => {
  const { t } = useTranslation();
  const { node, type, ports, subtitle, status, simulated, problems, warnings, readOnly } = data;
  const trigger = isTrigger(node.type);
  const typeLabel = t(`workflows.nodes.${typeKey(node.type)}.title`, { defaultValue: node.type });
  const portLabel = (port: string) => t(`workflows.ports.${port}`, { defaultValue: port });
  const writes = Boolean(type?.sideEffects);
  const many = ports.length > 2;

  return (
    <div
      className={[
        'Workflow_Node',
        `Category_${type?.category ?? 'flow'}`,
        selected ? 'Selected' : '',
        status ? `Status_${status}` : '',
        simulated ? 'Simulated' : '',
        problems.length ? 'Has_Problem' : '',
        many ? 'Many_Ports' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={many ? ({ '--ports': ports.length } as CSSProperties) : undefined}
    >
      {!trigger && <Handle type="target" position={Position.Left} id="in" isConnectable={!readOnly} />}
      <Node_Icon type={node.type} definition={type} />
      <span className="Workflow_Node_Text">
        {/* O gatilho com o nome de antes («Gatilho»/«Trigger») mostra o tipo, como no MyHomeLab */}
        <span className="Workflow_Node_Name">
          {!node.name || (type?.category === 'trigger' && /^(gatilho|trigger)$/i.test(node.name.trim()))
            ? typeLabel
            : node.name}
        </span>
        <span className="Workflow_Node_Type">{subtitle || typeLabel}</span>
      </span>
      {(writes || problems.length > 0 || warnings.length > 0) && (
        <span className="Workflow_Node_Badges">
          {writes && (
            <span
              className="Workflow_Node_Badge Writes"
              role="img"
              aria-label={t('workflows.editor.writes')}
              title={t('workflows.editor.writes')}
            >
              <Icon.Edit />
            </span>
          )}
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
        <Handle
          key={port}
          type="source"
          position={Position.Right}
          id={port}
          style={{ top: `${((index + 1) / (ports.length + 1)) * 100}%` }}
          isConnectable={!readOnly}
          className={`Port_${KNOWN_PORTS.includes(port) ? port : 'case'}`}
          title={portLabel(port)}
        >
          {port !== 'out' && <span className="Workflow_Port_Label">{portLabel(port)}</span>}
        </Handle>
      ))}
      {type?.errorPort && (
        <Handle
          type="source"
          position={Position.Bottom}
          id={ERROR_PORT}
          isConnectable={!readOnly}
          className={`Port_${ERROR_PORT}`}
          title={t('workflows.ports.error')}
        />
      )}
    </div>
  );
};

export default Workflow_Node_Card;
