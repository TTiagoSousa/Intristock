import { useCallback, useRef, useState } from 'react';
import type {
  Simulation_Result,
  Workflow_Detail,
  Workflow_Edge,
  Workflow_Node,
} from '../../../../Hooks/Workflows/workflowTypes';
import { EMPTY_HISTORY, pushHistory, redoHistory, undoHistory, type Graph, type History } from './workflowGraph';

// Duas mudanças seguidas no mesmo sítio (escrever num campo) contam como uma só no desfazer
const MERGE_MS = 1000;

/**
 * O rascunho do editor: o desenho por guardar, o desfazer e o refazer e a última
 * simulação. Enquanto não há mudanças segue o workflow guardado (depois de guardar,
 * de voltar a uma versão ou das definições mudarem); com mudanças, fica com elas.
 */
export const useWorkflowDraft = (workflow: Workflow_Detail | null) => {
  const [graph, setGraph] = useState<Graph>(() => ({ nodes: workflow?.nodes ?? [], edges: workflow?.edges ?? [] }));
  const [dirty, setDirty] = useState(false);
  const [history, setHistory] = useState<History>(EMPTY_HISTORY);
  const [simulation, setSimulation] = useState<Simulation_Result | null>(null);
  const [syncedKey, setSyncedKey] = useState(workflow ? `${workflow.id}:${workflow.updatedAt}` : '');
  const changeCount = useRef(0);
  const lastMerge = useRef({ key: '', at: 0 });

  // O workflow guardado mudou: sem mudanças por guardar, o rascunho acompanha-o
  const key = workflow ? `${workflow.id}:${workflow.updatedAt}` : '';
  if (workflow && key !== syncedKey) {
    setSyncedKey(key);
    if (!dirty) setGraph({ nodes: workflow.nodes, edges: workflow.edges });
  }

  const change = useCallback(
    (nodes: Workflow_Node[], edges: Workflow_Edge[], mergeKey = '') => {
      const now = Date.now();
      const merge = Boolean(mergeKey) && lastMerge.current.key === mergeKey && now - lastMerge.current.at < MERGE_MS;
      lastMerge.current = { key: mergeKey, at: now };
      if (!merge) setHistory((current) => pushHistory(current, graph));
      setGraph({ nodes, edges });
      setSimulation(null);
      changeCount.current += 1;
      setDirty(true);
    },
    [graph],
  );

  const restoreGraph = (next: Graph) => {
    lastMerge.current = { key: '', at: 0 };
    setGraph(next);
    setSimulation(null);
    changeCount.current += 1;
    setDirty(true);
  };

  const undo = () => {
    const result = undoHistory(history, graph);
    if (!result) return false;
    setHistory(result.history);
    restoreGraph(result.graph);
    return true;
  };

  const redo = () => {
    const result = redoHistory(history, graph);
    if (!result) return false;
    setHistory(result.history);
    restoreGraph(result.graph);
    return true;
  };

  /** Volta ao que está guardado (descartar, voltar a uma versão): o histórico recomeça. */
  const reset = (saved: Workflow_Detail | null = workflow) => {
    changeCount.current += 1;
    lastMerge.current = { key: '', at: 0 };
    setGraph({ nodes: saved?.nodes ?? [], edges: saved?.edges ?? [] });
    setHistory(EMPTY_HISTORY);
    setSimulation(null);
    setDirty(false);
  };

  /** O número da última mudança (para saber, depois de guardar, se houve outras entretanto). */
  const mark = () => changeCount.current;

  /** Guardou-se o que estava no rascunho na mudança `count`: sem outras depois, fica limpo. */
  const markSaved = (count: number, saved: Workflow_Detail) => {
    if (changeCount.current !== count) return;
    setGraph({ nodes: saved.nodes, edges: saved.edges });
    setDirty(false);
  };

  return {
    nodes: graph.nodes,
    edges: graph.edges,
    dirty,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    simulation,
    setSimulation,
    change,
    undo,
    redo,
    reset,
    mark,
    markSaved,
  };
};

export type Workflow_Draft = ReturnType<typeof useWorkflowDraft>;
