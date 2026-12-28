import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/base.css';
import { ERROR_PORT, type Node_Type, type Workflow_Edge, type Workflow_Node } from '../../../../Hooks/Workflows/workflowTypes';
import Workflow_Node_Card, { type Workflow_Flow_Node } from './Workflow_Node_Card';
import { canConnect, isTrigger } from './workflowFormat';
import { nodePorts } from './workflowGraph';

export type Node_Status = 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped' | 'interrupted' | 'pending';

interface Workflow_Canvas_Props {
  nodes: Workflow_Node[];
  edges: Workflow_Edge[];
  types: Map<string, Node_Type>;
  readOnly?: boolean;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChange?: (nodes: Workflow_Node[], edges: Workflow_Edge[]) => void;
  statuses?: Record<string, Node_Status>;
  // A porta por onde cada nó saiu numa execução (as ligações percorridas ficam marcadas)
  walked?: Record<string, string | null>;
  // Os problemas (campos por preencher) e os avisos de cada nó, já em texto
  problems?: Record<string, string[]>;
  warnings?: Record<string, string[]>;
  // Os nós cujo resultado veio de uma simulação (as escritas não aconteceram)
  simulated?: Set<string>;
  // A linha de baixo de cada nó (o que faz, com a configuração dele)
  subtitle?: (node: Workflow_Node) => string;
  // Sobe para voltar a enquadrar o desenho (abrir, arrumar, mudar de versão)
  fitKey?: number;
  showMiniMap?: boolean;
  // A explicação por baixo do quadro (no editor)
  hint?: string;
  // O Delete só apaga com o quadro sozinho (sem um painel aberto por cima)
  deleteEnabled?: boolean;
}

const NODE_TYPES = { step: Workflow_Node_Card };
const FIT_OPTIONS = { padding: 0.25, maxZoom: 1 };
const FIT_DELAY_MS = 30;
const KNOWN_PORTS = ['out', 'yes', 'no', 'true', 'false', ERROR_PORT];

// O enquadrar quando o `fitKey` sobe (abrir, arrumar, mudar de versão)
const Fit_On_Change = ({ fitKey }: { fitKey: number }) => {
  const { fitView } = useReactFlow();

  useEffect(() => {
    if (!fitKey) return;
    const timer = setTimeout(() => void fitView({ ...FIT_OPTIONS, duration: 300 }), FIT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [fitKey, fitView]);

  return null;
};

/**
 * O quadro do editor, como no MyHomeLab (React Flow): os passos em cartões, as ligações
 * em curvas e o fundo com pontos. Arrasta-se o fundo para andar, a roda faz zoom,
 * arrasta-se um passo para o mudar de sítio e de uma bolinha (à direita, ou a de erro em
 * baixo) até outro passo para ligar. Uma ligação ou um passo escolhidos apagam-se com o
 * Delete (o gatilho não). Em baixo, o zoom e, à direita, o mapa do desenho. Só de
 * leitura (as execuções, sem o papel de editor) só se anda e escolhe.
 */
const Workflow_Canvas = ({
  nodes,
  edges,
  types,
  readOnly = false,
  selectedId,
  onSelect,
  onChange,
  statuses,
  walked,
  problems,
  warnings,
  simulated,
  subtitle,
  fitKey = 0,
  showMiniMap = false,
  hint,
  deleteEnabled = true,
}: Workflow_Canvas_Props) => {
  const { t } = useTranslation();
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);

  const toFlow = (current: Workflow_Flow_Node[]): Workflow_Flow_Node[] =>
    nodes.map((node) => {
      const previous = current.find((item) => item.id === node.id);
      return {
        ...previous,
        id: node.id,
        type: 'step',
        position: previous?.dragging ? previous.position : { x: node.x, y: node.y },
        selected: node.id === selectedId,
        deletable: !readOnly && !isTrigger(node.type),
        draggable: !readOnly,
        data: {
          node,
          type: types.get(node.type),
          ports: nodePorts(node, types.get(node.type)),
          subtitle: subtitle?.(node) ?? '',
          status: statuses?.[node.id],
          simulated: simulated?.has(node.id) ?? false,
          problems: problems?.[node.id] ?? [],
          warnings: warnings?.[node.id] ?? [],
          readOnly,
        },
      };
    });

  const [flowNodes, setFlowNodes] = useState<Workflow_Flow_Node[]>(() => toFlow([]));

  useEffect(() => {
    setFlowNodes((current) => toFlow(current));
    // toFlow lê as props de agora; corre quando elas mudam
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, types, selectedId, statuses, simulated, problems, warnings, readOnly, subtitle]);

  const flowEdges: Edge[] = edges.map((edge) => {
    const known = KNOWN_PORTS.includes(edge.port);
    const was = walked && walked[edge.from] === edge.port && statuses?.[edge.to];
    return {
      id: edge.id,
      source: edge.from,
      sourceHandle: edge.port,
      target: edge.to,
      targetHandle: 'in',
      label:
        edge.port !== 'out' && edge.port !== ERROR_PORT
          ? t(`workflows.ports.${edge.port}`, { defaultValue: edge.port })
          : undefined,
      className: [`Port_${known ? edge.port : 'case'}`, was ? 'Walked' : ''].join(' ').trim(),
      selected: edge.id === selectedEdge,
      deletable: !readOnly,
      animated: Boolean(was) && statuses?.[edge.to] === 'running',
    };
  });

  const handleNodesChange = (changes: NodeChange<Workflow_Flow_Node>[]) => {
    const allowed = changes.filter(
      (change) =>
        !(change.type === 'remove' && isTrigger(nodes.find((node) => node.id === change.id)?.type ?? '')),
    );
    setFlowNodes((current) => applyNodeChanges(allowed, current));
    if (!onChange) return;
    const removed = allowed.flatMap((change) => (change.type === 'remove' ? [change.id] : []));
    const moved = allowed.flatMap((change) =>
      change.type === 'position' && change.position && !change.dragging ? [change] : [],
    );
    if (!removed.length && !moved.length) return;
    const nextNodes = nodes
      .filter((node) => !removed.includes(node.id))
      .map((node) => {
        const move = moved.find((change) => change.id === node.id);
        return move?.position ? { ...node, x: Math.round(move.position.x), y: Math.round(move.position.y) } : node;
      });
    const nextEdges = edges.filter((edge) => !removed.includes(edge.from) && !removed.includes(edge.to));
    if (removed.includes(selectedId ?? '')) onSelect(null);
    onChange(nextNodes, nextEdges);
  };

  const handleEdgesChange = (changes: EdgeChange[]) => {
    const removed = changes.flatMap((change) => (change.type === 'remove' ? [change.id] : []));
    if (removed.length && onChange) onChange(nodes, edges.filter((edge) => !removed.includes(edge.id)));
  };

  const valid = (connection: Connection | Edge) => {
    const from = nodes.find((node) => node.id === connection.source);
    const to = nodes.find((node) => node.id === connection.target);
    return Boolean(from && to) && canConnect(nodes, edges, from!.id, connection.sourceHandle ?? 'out', to!.id);
  };

  const handleConnect = (connection: Connection) => {
    if (!onChange || !connection.source || !connection.target || !valid(connection)) return;
    const port = connection.sourceHandle ?? 'out';
    onChange(nodes, [
      ...edges,
      { id: `${connection.source}-${port}-${connection.target}`, from: connection.source, port, to: connection.target },
    ]);
  };

  return (
    <div className={`Workflow_Canvas${readOnly ? ' Read_Only' : ''}`} aria-label={t('workflows.editor.canvas')}>
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={NODE_TYPES}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={handleConnect}
        onNodeClick={(_, node) => {
          setSelectedEdge(null);
          onSelect(node.id);
        }}
        onEdgeClick={(_, edge) => setSelectedEdge(readOnly ? null : edge.id)}
        onPaneClick={() => {
          setSelectedEdge(null);
          onSelect(null);
        }}
        nodesConnectable={!readOnly}
        deleteKeyCode={readOnly || !deleteEnabled ? null : ['Backspace', 'Delete']}
        isValidConnection={valid}
        fitView
        fitViewOptions={FIT_OPTIONS}
        minZoom={0.3}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="var(--workflow-canvas-dot)" />
        <Controls showInteractive={false} />
        {showMiniMap && (
          <MiniMap
            pannable
            zoomable
            ariaLabel={t('workflows.editor.minimap')}
            nodeBorderRadius={6}
            nodeColor={(node) =>
              `var(--workflow-category-${(node as Workflow_Flow_Node).data.type?.category ?? 'flow'}, var(--workflow-minimap-node))`
            }
          />
        )}
        <Fit_On_Change fitKey={fitKey} />
      </ReactFlow>
      {hint && <p className="Workflow_Canvas_Hint">{hint}</p>}
    </div>
  );
};

export default Workflow_Canvas;
