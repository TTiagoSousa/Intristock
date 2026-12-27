import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type {
  KeyboardEvent as React_Keyboard_Event,
  PointerEvent as React_Pointer_Event,
  WheelEvent as React_Wheel_Event,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ERROR_PORT,
  type Node_Type,
  type Workflow_Edge,
  type Workflow_Node,
} from '../../../../Hooks/Workflows/workflowTypes';
import Workflow_Node_Card from './Workflow_Node_Card';
import { NODE_HEIGHT, NODE_WIDTH, canConnect, edgePath, inputPoint, isTrigger, portPoint } from './workflowFormat';

export type Node_Status = 'running' | 'succeeded' | 'failed' | 'skipped' | 'interrupted' | 'pending';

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
  problems?: Set<string>;
  // Sobe para voltar a enquadrar o desenho (abrir, mudar de versão)
  fitKey?: number;
}

interface View {
  x: number;
  y: number;
  zoom: number;
}

type Drag =
  | { kind: 'pan'; startX: number; startY: number; view: View }
  | { kind: 'node'; id: string; startX: number; startY: number; nodeX: number; nodeY: number; moved: boolean }
  | { kind: 'connect'; from: string; port: string };

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 1.6;
const FIT_PADDING = 60;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * O quadro do editor: os nós em cartões, as ligações em curvas e o fundo com pontos.
 * Arrasta-se o fundo para andar, a roda faz zoom, arrasta-se um nó para o mudar de
 * sítio e de uma porta (à direita, ou a de erro em baixo) até outro nó para ligar.
 * Uma ligação escolhida (clique) apaga-se com o × ou o Delete; o nó escolhido também
 * (menos o gatilho). Só de leitura (as execuções, sem o papel de editor) só se anda e
 * escolhe.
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
  fitKey = 0,
}: Workflow_Canvas_Props) => {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 40, y: 40, zoom: 1 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);

  const placed = nodes.map((node) => (positions[node.id] ? { ...node, ...positions[node.id] } : node));
  const nodeById = new Map(placed.map((node) => [node.id, node]));

  // Do ecrã para o quadro (antes do zoom)
  const toBoard = useCallback(
    (clientX: number, clientY: number) => {
      const rect = root.current?.getBoundingClientRect();
      return {
        x: (clientX - (rect?.left ?? 0) - view.x) / view.zoom,
        y: (clientY - (rect?.top ?? 0) - view.y) / view.zoom,
      };
    },
    [view],
  );

  // O enquadrar lê sempre os nós de agora (o botão), mas só corre sozinho com o `fitKey`
  const latestNodes = useRef(nodes);
  useLayoutEffect(() => {
    latestNodes.current = nodes;
  }, [nodes]);

  const fit = useCallback(() => {
    const element = root.current;
    const shown = latestNodes.current;
    if (!element || !shown.length) return;
    const minX = Math.min(...shown.map((node) => node.x));
    const minY = Math.min(...shown.map((node) => node.y));
    const maxX = Math.max(...shown.map((node) => node.x + NODE_WIDTH));
    const maxY = Math.max(...shown.map((node) => node.y + NODE_HEIGHT));
    const width = element.clientWidth || 800;
    const height = element.clientHeight || 500;
    const zoom = clamp(
      Math.min((width - FIT_PADDING * 2) / (maxX - minX), (height - FIT_PADDING * 2) / (maxY - minY)),
      MIN_ZOOM,
      1,
    );
    setView({
      zoom,
      x: (width - (maxX - minX) * zoom) / 2 - minX * zoom,
      y: (height - (maxY - minY) * zoom) / 2 - minY * zoom,
    });
  }, []);

  useLayoutEffect(() => {
    fit();
  }, [fit, fitKey]);

  // Uma ligação que deixou de existir deixa de estar escolhida
  const activeEdge = selectedEdge && edges.some((edge) => edge.id === selectedEdge) ? selectedEdge : null;

  const removeEdge = (id: string) => {
    if (readOnly || !onChange) return;
    onChange(
      nodes,
      edges.filter((edge) => edge.id !== id),
    );
    setSelectedEdge(null);
  };

  const removeNode = (id: string) => {
    const node = nodes.find((item) => item.id === id);
    if (readOnly || !onChange || !node || isTrigger(node.type)) return;
    onChange(
      nodes.filter((item) => item.id !== id),
      edges.filter((edge) => edge.from !== id && edge.to !== id),
    );
    onSelect(null);
  };

  const onKeyDown = (event: React_Keyboard_Event<HTMLDivElement>) => {
    if (readOnly || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
    if ((event.target as HTMLElement) !== root.current) return;
    event.preventDefault();
    if (activeEdge) removeEdge(activeEdge);
    else if (selectedId) removeNode(selectedId);
  };

  const onWheel = (event: React_Wheel_Event<HTMLDivElement>) => {
    const rect = root.current?.getBoundingClientRect();
    if (!rect) return;
    const zoom = clamp(view.zoom * (event.deltaY > 0 ? 0.9 : 1.1), MIN_ZOOM, MAX_ZOOM);
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    setView({ zoom, x: px - ((px - view.x) / view.zoom) * zoom, y: py - ((py - view.y) / view.zoom) * zoom });
  };

  const startPan = (event: React_Pointer_Event<HTMLDivElement>) => {
    if (event.button !== 0) return;
    root.current?.focus();
    setSelectedEdge(null);
    onSelect(null);
    setDrag({ kind: 'pan', startX: event.clientX, startY: event.clientY, view });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const startNode = (event: React_Pointer_Event, node: Workflow_Node) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    root.current?.focus();
    setSelectedEdge(null);
    onSelect(node.id);
    if (readOnly) return;
    setDrag({
      kind: 'node',
      id: node.id,
      startX: event.clientX,
      startY: event.clientY,
      nodeX: node.x,
      nodeY: node.y,
      moved: false,
    });
    root.current?.setPointerCapture(event.pointerId);
  };

  const startConnect = (event: React_Pointer_Event, node: Workflow_Node, port: string) => {
    if (readOnly || event.button !== 0) return;
    event.stopPropagation();
    setDrag({ kind: 'connect', from: node.id, port });
    setPointer(toBoard(event.clientX, event.clientY));
    root.current?.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React_Pointer_Event<HTMLDivElement>) => {
    if (!drag) return;
    if (drag.kind === 'pan') {
      setView({
        ...drag.view,
        x: drag.view.x + event.clientX - drag.startX,
        y: drag.view.y + event.clientY - drag.startY,
      });
    } else if (drag.kind === 'node') {
      const dx = (event.clientX - drag.startX) / view.zoom;
      const dy = (event.clientY - drag.startY) / view.zoom;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      if (!drag.moved) setDrag({ ...drag, moved: true });
      setPositions((current) => ({
        ...current,
        [drag.id]: { x: Math.round(drag.nodeX + dx), y: Math.round(drag.nodeY + dy) },
      }));
    } else {
      setPointer(toBoard(event.clientX, event.clientY));
    }
  };

  const onPointerUp = (event: React_Pointer_Event<HTMLDivElement>) => {
    if (drag?.kind === 'node' && drag.moved && onChange) {
      const position = positions[drag.id];
      if (position)
        onChange(
          nodes.map((node) => (node.id === drag.id ? { ...node, ...position } : node)),
          edges,
        );
    }
    if (drag?.kind === 'connect' && onChange) {
      // O nó por baixo do ponteiro (o cartão inteiro serve de entrada)
      const target = document
        .elementsFromPoint(event.clientX, event.clientY)
        .map((element) => (element as HTMLElement).closest<HTMLElement>('[data-node-id]'))
        .find(Boolean)?.dataset.nodeId;
      if (target && canConnect(nodes, edges, drag.from, drag.port, target)) {
        onChange(nodes, [
          ...edges,
          { id: `${drag.from}-${drag.port}-${target}`, from: drag.from, port: drag.port, to: target },
        ]);
      }
    }
    setDrag(null);
    setPointer(null);
    setPositions({});
  };

  const connecting = drag?.kind === 'connect' ? drag : null;
  const connectFrom = connecting ? nodeById.get(connecting.from) : undefined;

  return (
    <div
      ref={root}
      className={`Workflow_Canvas${readOnly ? ' Read_Only' : ''}${drag?.kind === 'pan' ? ' Panning' : ''}`}
      tabIndex={0}
      role="application"
      aria-label={t('workflows.editor.canvas')}
      onKeyDown={onKeyDown}
      onWheel={onWheel}
      onPointerDown={startPan}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{
        backgroundPosition: `${view.x}px ${view.y}px`,
        backgroundSize: `${22 * view.zoom}px ${22 * view.zoom}px`,
      }}
    >
      <div
        className="Workflow_Canvas_Board"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
      >
        <svg className="Workflow_Canvas_Edges" width="1" height="1" aria-hidden="true">
          {edges.map((edge) => {
            const from = nodeById.get(edge.from);
            const to = nodeById.get(edge.to);
            if (!from || !to) return null;
            const start = portPoint(from, types.get(from.type), edge.port);
            const end = inputPoint(to);
            const path = edgePath(start, end, edge.port === ERROR_PORT);
            const status = walked && walked[edge.from] === edge.port && statuses?.[edge.to] ? ' Walked' : '';
            return (
              <g
                key={edge.id}
                className={`Workflow_Edge Port_${edge.port}${edge.id === activeEdge ? ' Selected' : ''}${status}`}
              >
                <path
                  className="Workflow_Edge_Hit"
                  d={path}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    root.current?.focus();
                    onSelect(null);
                    setSelectedEdge(readOnly ? null : edge.id);
                  }}
                />
                <path className="Workflow_Edge_Line" d={path} />
              </g>
            );
          })}
          {connecting && connectFrom && pointer && (
            <path
              className={`Workflow_Edge_Draft Port_${connecting.port}`}
              d={edgePath(
                portPoint(connectFrom, types.get(connectFrom.type), connecting.port),
                pointer,
                connecting.port === ERROR_PORT,
              )}
            />
          )}
        </svg>

        {activeEdge &&
          !readOnly &&
          (() => {
            const edge = edges.find((item) => item.id === activeEdge);
            const from = edge && nodeById.get(edge.from);
            const to = edge && nodeById.get(edge.to);
            if (!edge || !from || !to) return null;
            const start = portPoint(from, types.get(from.type), edge.port);
            const end = inputPoint(to);
            return (
              <button
                type="button"
                className="Workflow_Edge_Remove"
                style={{ left: (start.x + end.x) / 2, top: (start.y + end.y) / 2 }}
                aria-label={t('workflows.editor.removeEdge')}
                title={t('workflows.editor.removeEdge')}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => removeEdge(edge.id)}
              >
                ×
              </button>
            );
          })()}

        {placed.map((node) => (
          <Workflow_Node_Card
            key={node.id}
            node={node}
            type={types.get(node.type)}
            selected={node.id === selectedId}
            status={statuses?.[node.id]}
            problem={problems?.has(node.id) ?? false}
            readOnly={readOnly}
            connecting={Boolean(connecting) && connecting?.from !== node.id && !isTrigger(node.type)}
            onPointerDown={(event) => startNode(event, node)}
            onPortPointerDown={(event, port) => startConnect(event, node, port)}
          />
        ))}
      </div>

      <div className="Workflow_Canvas_Controls" onPointerDown={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="Icon_Button Tiny"
          aria-label={t('workflows.editor.zoomIn')}
          title={t('workflows.editor.zoomIn')}
          onClick={() => setView((current) => ({ ...current, zoom: clamp(current.zoom * 1.2, MIN_ZOOM, MAX_ZOOM) }))}
        >
          +
        </button>
        <button
          type="button"
          className="Icon_Button Tiny"
          aria-label={t('workflows.editor.zoomOut')}
          title={t('workflows.editor.zoomOut')}
          onClick={() => setView((current) => ({ ...current, zoom: clamp(current.zoom / 1.2, MIN_ZOOM, MAX_ZOOM) }))}
        >
          −
        </button>
        <button
          type="button"
          className="Icon_Button Tiny"
          aria-label={t('workflows.editor.fit')}
          title={t('workflows.editor.fit')}
          onClick={fit}
        >
          ⤢
        </button>
      </div>
    </div>
  );
};

export default Workflow_Canvas;
