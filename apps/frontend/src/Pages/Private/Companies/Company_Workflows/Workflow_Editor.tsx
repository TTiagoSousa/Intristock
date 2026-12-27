import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import type {
  Node_Type,
  Workflow_Detail,
  Workflow_Edge,
  Workflow_Node,
  Workflow_Options,
} from '../../../../Hooks/Workflows/workflowTypes';
import Workflow_Canvas from './Workflow_Canvas';
import Node_Palette from './Node_Palette';
import Node_Config_Panel from './Node_Config_Panel';
import { NODE_HEIGHT, defaultConfig, isTrigger, newNodeId, typeKey } from './workflowFormat';

interface Workflow_Editor_Props {
  workflow: Workflow_Detail;
  types: Node_Type[];
  options: Workflow_Options;
  onSave: (nodes: Workflow_Node[], edges: Workflow_Edge[]) => Promise<unknown>;
}

interface Draft {
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
}

/**
 * O editor: a paleta à esquerda, o quadro ao centro e o painel do nó escolhido à
 * direita. As mudanças ficam no rascunho até «Guardar» (que grava uma versão);
 * «Descartar» volta ao que está guardado. Sem o papel de editor só se vê.
 */
const Workflow_Editor = ({ workflow, types, options, onSave }: Workflow_Editor_Props) => {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fitKey, setFitKey] = useState(1);
  const readOnly = !workflow.can.edit;

  const nodes = draft?.nodes ?? workflow.nodes;
  const edges = draft?.edges ?? workflow.edges;
  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);
  const trigger = nodes.find((node) => isTrigger(node.type));
  const selected = nodes.find((node) => node.id === selectedId) ?? null;

  // Os problemas guardados só valem para o desenho guardado
  const problems = useMemo(() => (draft ? [] : workflow.problems), [draft, workflow.problems]);
  const problemNodes = useMemo(() => new Set(problems.map((problem) => problem.nodeId)), [problems]);

  const change = (nextNodes: Workflow_Node[], nextEdges: Workflow_Edge[]) => {
    if (readOnly) return;
    setDraft({ nodes: nextNodes, edges: nextEdges });
  };

  const add = (type: Node_Type) => {
    const id = newNodeId(nodes);
    const anchor = selected ?? nodes[nodes.length - 1];
    const node: Workflow_Node = {
      id,
      type: type.type,
      name: t(`workflows.nodes.${typeKey(type.type)}.label`),
      config: defaultConfig(type),
      x: (anchor?.x ?? 0) + 280,
      y: (anchor?.y ?? 0) + (anchor ? 0 : NODE_HEIGHT),
    };
    // Liga sozinho ao nó escolhido (pela primeira porta dele) quando isso vale
    const fromPort = anchor ? (typeMap.get(anchor.type)?.ports[0] ?? 'out') : null;
    const linked = anchor && fromPort && !edges.some((edge) => edge.from === anchor.id && edge.port === fromPort);
    change(
      [...nodes, node],
      linked ? [...edges, { id: `${anchor.id}-${fromPort}-${id}`, from: anchor.id, port: fromPort, to: id }] : edges,
    );
    setSelectedId(id);
  };

  const save = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      await onSave(draft.nodes, draft.edges);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="Workflow_Editor">
      {!readOnly && <Node_Palette types={types} onAdd={add} />}

      <div className="Card Workflow_Editor_Main">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('workflows.editor.canvas')}</span>
            <span className="Card_Subtitle">
              {readOnly ? t('workflows.editor.readOnly') : t('workflows.editor.help')}
            </span>
          </div>
          {!readOnly && (
            <div className="Workflow_Editor_Actions">
              {draft && <span className="Pill Warn">{t('workflows.editor.unsaved')}</span>}
              <Simple_Button
                text={t('workflows.editor.discard')}
                variant="Ghost"
                small
                auto
                disabled={!draft || saving}
                onClick={() => {
                  setDraft(null);
                  setSelectedId(null);
                  setFitKey((key) => key + 1);
                }}
              />
              <Simple_Button
                text={t('workflows.editor.save')}
                small
                auto
                disabled={!draft || saving}
                onClick={() => void save()}
              />
            </div>
          )}
        </div>
        <Workflow_Canvas
          nodes={nodes}
          edges={edges}
          types={typeMap}
          readOnly={readOnly}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onChange={change}
          problems={problemNodes}
          fitKey={fitKey}
        />
      </div>

      {selected && (
        <Node_Config_Panel
          key={selected.id}
          node={selected}
          types={types}
          options={options}
          triggerType={trigger?.type}
          readOnly={readOnly}
          problems={problems.filter((problem) => problem.nodeId === selected.id).map((problem) => problem.field)}
          onChange={(node) =>
            change(
              nodes.map((item) => (item.id === node.id ? node : item)),
              edges,
            )
          }
          onRemove={() => {
            change(
              nodes.filter((item) => item.id !== selected.id),
              edges.filter((edge) => edge.from !== selected.id && edge.to !== selected.id),
            );
            setSelectedId(null);
          }}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
};

export default Workflow_Editor;
