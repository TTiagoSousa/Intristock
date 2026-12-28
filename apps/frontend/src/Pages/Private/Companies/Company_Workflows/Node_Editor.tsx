import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import type {
  Node_Type,
  Simulation_Result,
  Workflow_Edge,
  Workflow_Node,
  Workflow_Options,
} from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import Node_Icon from './Node_Icon';
import Node_Params, { type Data_Token } from './Node_Params';
import { fieldLabel } from './nodeParamsFormat';
import { ancestorsOf, outputKeys } from './workflowGraph';
import { defaultConfig, isTrigger, templateTokens, typeKey } from './workflowFormat';

interface Node_Editor_Props {
  node: Workflow_Node;
  types: Node_Type[];
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
  options: Workflow_Options;
  workflowId: string;
  readOnly: boolean;
  // Os campos por preencher ou inválidos (do servidor) e os avisos do passo, já em texto
  problemFields: string[];
  warnings: string[];
  simulation: Simulation_Result | null;
  simulating: boolean;
  canSimulate: boolean;
  onSimulate: () => void;
  onChange: (node: Workflow_Node) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}

const preview = (value: unknown) => {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return `[${value.length}]`;
  if (typeof value === 'object') return '{…}';
  return String(value).replace(/\s+/g, ' ').slice(0, 80);
};

const json = (value: unknown) => (value === undefined ? '' : JSON.stringify(value, null, 2));

/**
 * O passo aberto, por cima do quadro, em três colunas (como no MyHomeLab): à esquerda
 * a entrada — os passos de antes e os dados que dão (arrastam-se para um campo ou
 * escolhem-se no «Inserir dados») —, ao centro os parâmetros e à direita a saída da
 * última simulação, com o «Simular até aqui».
 */
const Node_Editor = ({
  node,
  types,
  nodes,
  edges,
  options,
  workflowId,
  readOnly,
  problemFields,
  warnings,
  simulation,
  simulating,
  canSimulate,
  onSimulate,
  onChange,
  onDuplicate,
  onDelete,
  onClose,
}: Node_Editor_Props) => {
  const { t } = useTranslation();
  const type = types.find((item) => item.type === node.type);
  const trigger = isTrigger(node.type);
  const key = typeKey(node.type);
  const ancestors = ancestorsOf(node.id, nodes, edges);
  const outputOf = (id: string) => simulation?.steps.find((step) => step.nodeId === id);
  const step = outputOf(node.id);
  const problems = problemFields.map((field) =>
    t('workflows.editor.fieldMissing', { field: fieldLabel(t, node.type, field) }),
  );

  // As fichas de cada passo de antes: o que a simulação deu e, no gatilho, o que ele traz
  const sources = ancestors.map((source) => {
    const sample = outputOf(source.id)?.output as Record<string, unknown> | undefined;
    const keys = outputKeys(sample);
    const tokens: (Data_Token & { sample?: unknown })[] = keys.length
      ? keys.map((field) => ({
          token: `{{${source.id}.${field}}}`,
          label: `${source.name} · ${field}`,
          sample: sample?.[field],
        }))
      : [{ token: `{{${source.id}}}`, label: source.name }];
    if (isTrigger(source.type))
      for (const path of templateTokens(source.type))
        if (path !== 'run.id' && !tokens.some((item) => item.token === `{{${path}}}`))
          tokens.push({ token: `{{${path}}}`, label: path });
    return { node: source, tokens, sampled: keys.length > 0 };
  });
  const tokens = sources.flatMap((source) => source.tokens.map(({ token, label }) => ({ token, label })));

  return (
    <div className="Node_Editor" role="dialog" aria-label={node.name}>
      <header className="Node_Editor_Head">
        <Node_Icon type={node.type} definition={type} />
        <div className="Global_Input Node_Editor_Name">
          <input
            value={node.name}
            maxLength={80}
            disabled={readOnly}
            aria-label={t('workflows.fields.name')}
            onChange={(event) => onChange({ ...node, name: event.target.value })}
          />
        </div>
        <span className="Node_Editor_Type">{t(`workflows.nodes.${key}.title`, { defaultValue: node.type })}</span>
        <span className="Node_Editor_Id Num">{node.id}</span>
        <span className="Node_Editor_Grow" />
        {!trigger && !readOnly && (
          <>
            <Simple_Button
              text={t('workflows.editor.duplicateNode')}
              variant="Ghost"
              small
              auto
              onClick={onDuplicate}
            />
            <Simple_Button text={t('workflows.editor.removeNode')} variant="Danger" small auto onClick={onDelete} />
          </>
        )}
        <button type="button" className="Icon_Button Tiny" onClick={onClose} aria-label={t('common.close')}>
          <Icon.Close />
        </button>
      </header>

      {(problems.length > 0 || warnings.length > 0) && (
        <div className="Node_Editor_Notes">
          {problems.length > 0 && (
            <div className="Workflow_Notice">
              <b>{t('workflows.editor.problemsTitle')}</b>
              <ul>
                {problems.map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          )}
          {warnings.length > 0 && (
            <div className="Workflow_Notice Info">
              <b>{t('workflows.editor.warningsTitle')}</b>
              <ul>
                {warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="Node_Editor_Body">
        <section className="Node_Editor_Column Input">
          <span className="Node_Editor_Label">{t('workflows.ndv.input')}</span>
          {sources.length === 0 ? (
            <p className="Muted Node_Editor_Note">
              {t(trigger ? 'workflows.ndv.triggerInput' : 'workflows.ndv.noInput')}
            </p>
          ) : (
            <>
              <p className="Dim Node_Editor_Note">{t('workflows.ndv.dragHint')}</p>
              {sources.map((source) => (
                <div key={source.node.id} className="Node_Editor_Source">
                  <span className="Node_Editor_Source_Name">
                    <Node_Icon
                      type={source.node.type}
                      definition={types.find((item) => item.type === source.node.type)}
                    />
                    {source.node.name}
                  </span>
                  <ul>
                    {source.tokens.map((item) => (
                      <li key={item.token}>
                        <span
                          className="Workflow_Token"
                          draggable
                          title={item.token}
                          onDragStart={(event) => event.dataTransfer.setData('text/plain', item.token)}
                        >
                          {item.token.replace(/^\{\{|\}\}$/g, '')}
                        </span>
                        {'sample' in item && <span className="Node_Editor_Value">{preview(item.sample)}</span>}
                      </li>
                    ))}
                  </ul>
                  {!source.sampled && <span className="Dim Node_Editor_Note">{t('workflows.ndv.noSample')}</span>}
                </div>
              ))}
            </>
          )}
        </section>

        <section className="Node_Editor_Column Params">
          <span className="Node_Editor_Label">{t('workflows.ndv.params')}</span>
          {t(`workflows.nodes.${key}.description`, { defaultValue: '' }) && (
            <p className="Dim Node_Editor_Note">{t(`workflows.nodes.${key}.description`)}</p>
          )}
          {trigger && (
            <div className="Workflow_Field">
              <label htmlFor={`workflow-trigger-${node.id}`}>{t('workflows.fields.trigger')}</label>
              <Global_Dropdown
                id={`workflow-trigger-${node.id}`}
                value={node.type}
                disabled={readOnly}
                onChange={(next) => {
                  const nextType = types.find((item) => item.type === next);
                  onChange({
                    ...node,
                    type: String(next),
                    name: t(`workflows.nodes.${typeKey(String(next))}.title`, { defaultValue: String(next) }),
                    config: defaultConfig(nextType),
                  });
                }}
                options={types
                  .filter((item) => item.category === 'trigger')
                  .map((item) => ({
                    value: item.type,
                    label: t(`workflows.nodes.${typeKey(item.type)}.title`, { defaultValue: item.type }),
                  }))}
              />
            </div>
          )}
          <Node_Params
            key={`${node.id}:${node.type}`}
            node={node}
            type={type}
            options={options}
            workflowId={workflowId}
            readOnly={readOnly}
            problems={problemFields}
            tokens={tokens}
            onChange={onChange}
          />
        </section>

        <section className="Node_Editor_Column Output">
          <div className="Node_Editor_Output_Head">
            <span className="Node_Editor_Label">{t('workflows.ndv.output')}</span>
            {canSimulate && (
              <Simple_Button
                text={t('workflows.ndv.simulateHere')}
                small
                auto
                disabled={simulating}
                onClick={onSimulate}
              />
            )}
          </div>
          <p className="Dim Node_Editor_Note">{t('workflows.ndv.simulateHint')}</p>
          {step ? (
            <>
              <div className="Node_Editor_Result">
                <span className={`Workflow_Step_Badge Status_${step.status}`}>
                  {t(`workflows.stepStatus.${step.status}`)}
                </span>
                {step.port && step.port !== 'out' && (
                  <span className="Pill">
                    {t('workflows.ndv.goes', { port: t(`workflows.ports.${step.port}`, { defaultValue: step.port }) })}
                  </span>
                )}
                {step.simulated && <span className="Pill Info">{t('workflows.simulate.simulated')}</span>}
              </div>
              {step.error && <div className="Workflow_Step_Error">{step.error}</div>}
              <pre className={`Workflow_Json${step.simulated ? ' Simulated' : ''}`}>{json(step.output) || '—'}</pre>
            </>
          ) : (
            <p className="Muted Node_Editor_Note">
              {simulation ? t('workflows.ndv.notReached') : t('workflows.ndv.noOutput')}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};

export default Node_Editor;
