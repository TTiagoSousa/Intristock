import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import { NODE_WIDTH, canConnect, edgePath, inputPoint, isTrigger, nodeHeight, portPoint } from './workflowFormat';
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

interface View {
  x: number;
  y: number;
  zoom: number;
}

type Drag =
  | { kind: 'pan'; startX: number; startY: number; view: View }
  | { kind: 'node'; id: string; startX: number; startY: number; nodeX: number; nodeY: number; moved: boolean }
  | { kind: 'connect'; from: string; port: string }
  | { kind: 'minimap' };

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 1.6;
const FIT_PADDING = 60;
const MINIMAP_WIDTH = 190;
const MINIMAP_HEIGHT = 120;
const MINIMAP_PADDING = 8;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * O quadro do editor: os nós em cartões, as ligações em curvas e o fundo com pontos.
 * Arrasta-se o fundo para andar, a roda faz zoom, arrasta-se um nó para o mudar de
 * sítio e de uma porta (à direita, ou a de erro em baixo) até outro nó para ligar.
 * Uma ligação escolhida (clique) apaga-se com o × ou o Delete; o nó escolhido também
 * (menos o gatilho). Em baixo, o zoom e, à direita, o mapa do desenho (clica-se ou
 * arrasta-se nele para andar). Só de leitura (as execuções, sem o papel de editor) só
 * se anda e escolhe.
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
  const root = useRef<HTMLDivElement>(null);
  const minimap = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 40, y: 40, zoom: 1 });
  const [size, setSize] = useState({ width: 800, height: 500 });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);

  const placed = nodes.map((node) => (positions[node.id] ? { ...node, ...positions[node.id] } : node));
  const nodeById = new Map(placed.map((node) => [node.id, node]));
  const portsOf = (node: Workflow_Node) => nodePorts(node, types.get(node.type));

  // O tamanho do quadro (o enquadrar e o retângulo do mapa)
  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.clientWidth || 800, height: element.clientHeight || 500 }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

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
  const latest = useRef({ nodes, types });
  useLayoutEffect(() => {
    latest.current = { nodes, types };
  }, [nodes, types]);

  const fit = useCallback(() => {
    const element = root.current;
    const shown = latest.current.nodes;
    if (!element || !shown.length) return;
    const heightOf = (node: Workflow_Node) => nodeHeight(nodePorts(node, latest.current.types.get(node.type)).length);
    const minX = Math.min(...shown.map((node) => node.x));
    const minY = Math.min(...shown.map((node) => node.y));
    const maxX = Math.max(...shown.map((node) => node.x + NODE_WIDTH));
    const maxY = Math.max(...shown.map((node) => node.y + heightOf(node)));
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
    if (readOnly || !deleteEnabled || (event.key !== 'Delete' && event.key !== 'Backspace')) return;
    if ((event.target as HTMLElement) !== root.current) return;
    event.preventDefault();
    if (activeEdge) removeEdge(activeEdge);
    else if (selectedId) removeNode(selectedId);
  };

  const zoomAt = (factor: number, px = size.width / 2, py = size.height / 2) =>
    setView((current) => {
      const zoom = clamp(current.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      return {
        zoom,
        x: px - ((px - current.x) / current.zoom) * zoom,
        y: py - ((py - current.y) / current.zoom) * zoom,
      };
    });

  const onWheel = (event: React_Wheel_Event<HTMLDivElement>) => {
    const rect = root.current?.getBoundingClientRect();
    if (!rect) return;
    zoomAt(event.deltaY > 0 ? 0.9 : 1.1, event.clientX - rect.left, event.clientY - rect.top);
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

  // --- o mapa ------------------------------------------------------------------

  const heightOf = (node: Workflow_Node) => nodeHeight(portsOf(node).length);
  const viewport = {
    x: -view.x / view.zoom,
    y: -view.y / view.zoom,
    width: size.width / view.zoom,
    height: size.height / view.zoom,
  };
  const world = placed.length
    ? {
        minX: Math.min(viewport.x, ...placed.map((node) => node.x)),
        minY: Math.min(viewport.y, ...placed.map((node) => node.y)),
        maxX: Math.max(viewport.x + viewport.width, ...placed.map((node) => node.x + NODE_WIDTH)),
        maxY: Math.max(viewport.y + viewport.height, ...placed.map((node) => node.y + heightOf(node))),
      }
    : null;
  const mapScale = world
    ? Math.min(
        (MINIMAP_WIDTH - MINIMAP_PADDING * 2) / Math.max(1, world.maxX - world.minX),
        (MINIMAP_HEIGHT - MINIMAP_PADDING * 2) / Math.max(1, world.maxY - world.minY),
      )
    : 1;
  const toMap = (x: number, y: number) => ({
    x: MINIMAP_PADDING + (x - (world?.minX ?? 0)) * mapScale,
    y: MINIMAP_PADDING + (y - (world?.minY ?? 0)) * mapScale,
  });

  // Um ponto do mapa passa a ser o centro do quadro
  const centerOnMap = (clientX: number, clientY: number) => {
    const rect = minimap.current?.getBoundingClientRect();
    if (!rect || !world) return;
    const boardX = world.minX + (clientX - rect.left - MINIMAP_PADDING) / mapScale;
    const boardY = world.minY + (clientY - rect.top - MINIMAP_PADDING) / mapScale;
    setView((current) => ({
      ...current,
      x: size.width / 2 - boardX * current.zoom,
      y: size.height / 2 - boardY * current.zoom,
    }));
  };

  const startMinimap = (event: React_Pointer_Event<SVGSVGElement>) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    centerOnMap(event.clientX, event.clientY);
    setDrag({ kind: 'minimap' });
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
    } else if (drag.kind === 'minimap') {
      centerOnMap(event.clientX, event.clientY);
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
  const edgeEnds = (edge: Workflow_Edge) => {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    if (!from || !to) return null;
    return { start: portPoint(from, portsOf(from), edge.port), end: inputPoint(to, portsOf(to)) };
  };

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
            const ends = edgeEnds(edge);
            if (!ends) return null;
            const path = edgePath(ends.start, ends.end, edge.port === ERROR_PORT);
            const status = walked && walked[edge.from] === edge.port && statuses?.[edge.to] ? ' Walked' : '';
            const known = ['out', 'yes', 'no', 'true', 'false', ERROR_PORT].includes(edge.port);
            return (
              <g
                key={edge.id}
                className={`Workflow_Edge Port_${known ? edge.port : 'case'}${edge.id === activeEdge ? ' Selected' : ''}${status}`}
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
                portPoint(connectFrom, portsOf(connectFrom), connecting.port),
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
            const ends = edge && edgeEnds(edge);
            if (!edge || !ends) return null;
            return (
              <button
                type="button"
                className="Workflow_Edge_Remove"
                style={{ left: (ends.start.x + ends.end.x) / 2, top: (ends.start.y + ends.end.y) / 2 }}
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
            ports={portsOf(node)}
            subtitle={subtitle?.(node) ?? ''}
            selected={node.id === selectedId}
            status={statuses?.[node.id]}
            simulated={simulated?.has(node.id) ?? false}
            problems={problems?.[node.id] ?? []}
            warnings={warnings?.[node.id] ?? []}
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
          onClick={() => zoomAt(1.2)}
        >
          +
        </button>
        <button
          type="button"
          className="Icon_Button Tiny"
          aria-label={t('workflows.editor.zoomOut')}
          title={t('workflows.editor.zoomOut')}
          onClick={() => zoomAt(1 / 1.2)}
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

      {hint && <p className="Workflow_Canvas_Hint">{hint}</p>}

      {showMiniMap && world && (
        <svg
          ref={minimap}
          className="Workflow_Minimap"
          width={MINIMAP_WIDTH}
          height={MINIMAP_HEIGHT}
          role="img"
          aria-label={t('workflows.editor.minimap')}
          onPointerDown={startMinimap}
        >
          {placed.map((node) => {
            const at = toMap(node.x, node.y);
            return (
              <rect
                key={node.id}
                className={`Workflow_Minimap_Node Category_${types.get(node.type)?.category ?? 'flow'}${
                  node.id === selectedId ? ' Selected' : ''
                }`}
                x={at.x}
                y={at.y}
                width={Math.max(2, NODE_WIDTH * mapScale)}
                height={Math.max(2, heightOf(node) * mapScale)}
                rx={2}
              />
            );
          })}
          {(() => {
            const at = toMap(viewport.x, viewport.y);
            return (
              <rect
                className="Workflow_Minimap_View"
                x={at.x}
                y={at.y}
                width={viewport.width * mapScale}
                height={viewport.height * mapScale}
                rx={3}
              />
            );
          })()}
        </svg>
      )}
    </div>
  );
};

export default Workflow_Canvas;
