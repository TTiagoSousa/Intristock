import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import type {
  Node_Test_Result,
  Node_Type,
  Workflow_Detail,
  Workflow_Node,
  Workflow_Options,
  Workflow_Transfer,
} from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import Workflow_Canvas from './Workflow_Canvas';
import Node_Picker from './Node_Picker';
import Node_Editor from './Node_Editor';
import Workflow_Versions from './Workflow_Versions';
import type { Workflow_Draft } from './useWorkflowDraft';
import { NEW_NODE_GAP, autoLayout, freeSpot, keepValidEdges, nodePorts, tailNode } from './workflowGraph';
import { buildExport, downloadJson, exportFileName, parseWorkflowImport } from './workflowTransfer';
import { defaultConfig, isTrigger, newNodeId, typeKey } from './workflowFormat';
import { useNodeSummaries } from './useNodeSummaries';

interface Workflow_Editor_Props {
  workflow: Workflow_Detail;
  types: Node_Type[];
  options: Workflow_Options;
  draft: Workflow_Draft;
  versionsUrl: string;
  canSimulate: boolean;
  simulating: boolean;
  // Simula o desenho do editor (com `nodeId` só até esse passo)
  onSimulate: (nodeId?: string) => void;
  // Abre os dados da simulação (o «Simular com dados»)
  onSimulateWithData: () => void;
  // «Testar passo»: só esse passo, com o que os de trás deram (`inputs`)
  onTestNode: (nodeId: string, inputs: Record<string, unknown>, dryRun: boolean) => Promise<Node_Test_Result>;
  // O que cada passo deu da última vez (as fichas de exemplo)
  loadSamples: () => Promise<Record<string, unknown>>;
  onRestoreVersion: (versionId: string) => Promise<unknown>;
}

const PASTE_OFFSET = 40;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * O editor (como o do MyHomeLab): o quadro ocupa tudo; em cima à esquerda as
 * ferramentas — Acrescentar passo, Desfazer, Refazer, Arrumar, Simular tudo, Simular
 * com dados, Versões, Exportar e Importar —; à direita os painéis (os passos para
 * acrescentar, as versões) e, por cima, o passo aberto. As mudanças ficam no
 * rascunho até «Guardar» (no cabeçalho da página). Atalhos: Ctrl+Z, Ctrl+Shift+Z ou
 * Ctrl+Y, Ctrl+D (duplicar), Ctrl+C/Ctrl+V e o Esc (fora dos campos).
 */
const Workflow_Editor = ({
  workflow,
  types,
  options,
  draft,
  versionsUrl,
  canSimulate,
  simulating,
  onSimulate,
  onTestNode,
  loadSamples,
  onSimulateWithData,
  onRestoreVersion,
}: Workflow_Editor_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const readOnly = !workflow.can.edit;
  const { nodes, edges, simulation } = draft;
  const [tests, setTests] = useState<Record<string, Node_Test_Result>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [testError, setTestError] = useState<Record<string, string>>({});
  const [samples, setSamples] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (!canSimulate) return;
    let alive = true;
    loadSamples()
      .then((result) => alive && setSamples(result))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // só ao abrir o workflow
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflow.id, canSimulate]);

  // O que cada passo deu: a simulação, depois o teste dele e, sem nada, a última execução
  const outputsOf = () => {
    const outputs: Record<string, unknown> = { ...samples };
    for (const [id, test] of Object.entries(tests)) if (test.status === 'succeeded') outputs[id] = test.output;
    for (const step of simulation?.steps ?? []) if (step.status === 'succeeded') outputs[step.nodeId] = step.output;
    return outputs;
  };

  const testNode = async (nodeId: string, dryRun: boolean) => {
    setTesting(nodeId);
    setTestError((current) => ({ ...current, [nodeId]: '' }));
    try {
      const result = await onTestNode(nodeId, outputsOf(), dryRun);
      setTests((current) => ({ ...current, [nodeId]: result }));
    } catch (reason) {
      setTestError((current) => ({ ...current, [nodeId]: getErrorMessage(reason) }));
    } finally {
      setTesting(null);
    }
  };
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<'picker' | 'versions' | null>(null);
  const [pickerFrom, setPickerFrom] = useState<string | null>(null);
  const [fitKey, setFitKey] = useState(1);
  const [clipboard, setClipboard] = useState<Workflow_Node | null>(null);
  const [importing, setImporting] = useState<Workflow_Transfer | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const typeMap = useMemo(() => new Map(types.map((type) => [type.type, type])), [types]);
  const selected = nodes.find((node) => node.id === selectedId) ?? null;
  const { subtitle, problemsByNode, warningsByNode, generalWarnings, problemFieldsOf } = useNodeSummaries({
    workflow,
    nodes,
    types: typeMap,
    options,
    dirty: draft.dirty,
    simulation,
  });

  const statuses = useMemo(
    () =>
      simulation
        ? Object.fromEntries(
            nodes.map((node) => [
              node.id,
              simulation.steps.find((step) => step.nodeId === node.id)?.status ?? ('skipped' as const),
            ]),
          )
        : undefined,
    [simulation, nodes],
  );
  const walked = useMemo(
    () =>
      simulation ? Object.fromEntries(simulation.steps.map((step) => [step.nodeId, step.port ?? 'out'])) : undefined,
    [simulation],
  );
  const simulatedNodes = useMemo(
    () => new Set(simulation?.steps.filter((step) => step.simulated).map((step) => step.nodeId) ?? []),
    [simulation],
  );

  const change = draft.change;

  const selectNode = (id: string | null) => {
    setSelectedId(id);
    if (id) setDrawer(null);
  };

  const toggleDrawer = (kind: 'picker' | 'versions') => {
    setPickerFrom(selectedId);
    setSelectedId(null);
    setDrawer((current) => (current === kind ? null : kind));
  };

  const updateNode = (node: Workflow_Node) => {
    const ports = nodePorts(node, typeMap.get(node.type));
    change(
      nodes.map((item) => (item.id === node.id ? node : item)),
      keepValidEdges(node, ports, edges),
      `node:${node.id}`,
    );
  };

  const deleteNode = (id: string) => {
    change(
      nodes.filter((node) => node.id !== id),
      edges.filter((edge) => edge.from !== id && edge.to !== id),
    );
    setSelectedId(null);
  };

  const insertCopy = (source: Workflow_Node, name: string) => {
    if (isTrigger(source.type) || readOnly) return;
    const copy: Workflow_Node = {
      ...source,
      id: newNodeId(nodes),
      name,
      config: structuredClone(source.config),
      ...freeSpot(source.x + PASTE_OFFSET, source.y + PASTE_OFFSET, nodes),
    };
    change([...nodes, copy], edges);
    selectNode(copy.id);
  };

  const duplicateNode = (id: string) => {
    const source = nodes.find((node) => node.id === id);
    if (source) insertCopy(source, t('workflows.editor.copyName', { name: source.name }));
  };

  const addNode = (type: Node_Type) => {
    const from = nodes.find((node) => node.id === pickerFrom) ?? tailNode(nodes, edges);
    const id = newNodeId(nodes);
    const node: Workflow_Node = {
      id,
      type: type.type,
      name: t(`workflows.nodes.${typeKey(type.type)}.title`, { defaultValue: type.type }),
      config: defaultConfig(type),
      ...freeSpot((from?.x ?? 0) + (from ? NEW_NODE_GAP : 0), from?.y ?? 0, nodes),
    };
    // Liga sozinho à primeira porta livre do passo de onde se acrescenta (um gatilho não recebe)
    const fromPorts = from && !isTrigger(type.type) ? nodePorts(from, typeMap.get(from.type)) : [];
    const port = fromPorts.find((item) => !edges.some((edge) => edge.from === from?.id && edge.port === item));
    change(
      [...nodes, node],
      from && port ? [...edges, { id: `${from.id}-${port}-${id}`, from: from.id, port, to: id }] : edges,
    );
    setDrawer(null);
    setPickerFrom(null);
    setSelectedId(id);
  };

  const arrange = () => {
    change(autoLayout(nodes, edges), edges);
    setFitKey((value) => value + 1);
  };

  const exportCurrent = () => {
    const exported = buildExport(workflow.name, nodes, edges, workflow.settings);
    downloadJson(exportFileName(workflow.name), exported);
  };

  const readImport = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseWorkflowImport(await file.text());
    if (!parsed) {
      setAlert({ open: true, type: 'error', message: t('workflows.transfer.invalid') });
      return;
    }
    setImporting(parsed);
  };

  // Os atalhos do teclado (fora dos campos de texto)
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (document.querySelector('.Popover_Backdrop') || isTyping(event.target)) return;
        if (selectedId) setSelectedId(null);
        else if (drawer) setDrawer(null);
        return;
      }
      const command = event.ctrlKey || event.metaKey;
      if (readOnly || !command || event.altKey || isTyping(event.target)) return;
      if (document.querySelector('.Popover_Backdrop')) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        draft.undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        draft.redo();
      } else if (key === 'd' && selectedId) {
        event.preventDefault();
        duplicateNode(selectedId);
      } else if (key === 'c' && selectedId && !window.getSelection()?.toString()) {
        const node = nodes.find((item) => item.id === selectedId);
        if (node && !isTrigger(node.type)) setClipboard(node);
      } else if (key === 'v' && clipboard) {
        event.preventDefault();
        insertCopy(clipboard, clipboard.name);
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

  // Um passo que desapareceu (desfazer, voltar a uma versão) deixa de estar aberto
  if (selectedId && !selected) setSelectedId(null);

  const simulationFailed = simulation?.steps.some((step) => step.status === 'failed');
  // Os avisos todos numa lista (os de um passo abrem-no)
  const warningList = [
    ...Object.entries(warningsByNode).flatMap(([nodeId, texts]) =>
      texts.map((text) => ({ nodeId, text: `${nodes.find((node) => node.id === nodeId)?.name ?? nodeId}: ${text}` })),
    ),
    ...generalWarnings.map((text) => ({ nodeId: null as string | null, text })),
  ];

  return (
    <section className="Workflow_Stage">
      <Workflow_Canvas
        nodes={nodes}
        edges={edges}
        types={typeMap}
        readOnly={readOnly}
        selectedId={selectedId}
        onSelect={selectNode}
        onChange={readOnly ? undefined : change}
        statuses={statuses}
        walked={walked}
        problems={problemsByNode}
        warnings={warningsByNode}
        simulated={simulatedNodes}
        subtitle={subtitle}
        fitKey={fitKey}
        showMiniMap
        hint={readOnly ? t('workflows.editor.readOnly') : t('workflows.editor.help')}
        deleteEnabled={!selected && !drawer}
      />

      <div className="Workflow_Stage_Tools">
        {!readOnly && (
          <button type="button" className="Workflow_Tool_Primary" onClick={() => toggleDrawer('picker')}>
            <Icon.Plus />
            {t('workflows.toolbar.add')}
          </button>
        )}
        {!readOnly && (
          <div className="Workflow_Tool_Group" role="group" aria-label={t('workflows.toolbar.edit')}>
            <button
              type="button"
              onClick={draft.undo}
              disabled={!draft.canUndo}
              title={t('workflows.toolbar.undoHint')}
            >
              {t('workflows.toolbar.undo')}
            </button>
            <button
              type="button"
              onClick={draft.redo}
              disabled={!draft.canRedo}
              title={t('workflows.toolbar.redoHint')}
            >
              {t('workflows.toolbar.redo')}
            </button>
            <button type="button" onClick={arrange} disabled={!nodes.length} title={t('workflows.toolbar.layoutHint')}>
              {t('workflows.toolbar.layout')}
            </button>
          </div>
        )}
        <div className="Workflow_Tool_Group" role="group" aria-label={t('workflows.toolbar.more')}>
          {canSimulate && (
            <>
              <button
                type="button"
                onClick={() => {
                  setSelectedId(null);
                  onSimulate();
                }}
                disabled={simulating}
                title={t('workflows.simulate.hint')}
              >
                {t('workflows.simulate.all')}
              </button>
              <button
                type="button"
                onClick={onSimulateWithData}
                disabled={simulating}
                title={t('workflows.simulate.withDataHint')}
              >
                {t('workflows.simulate.withData')}
              </button>
            </>
          )}
          <button
            type="button"
            aria-pressed={drawer === 'versions'}
            className={drawer === 'versions' ? 'Active' : ''}
            onClick={() => toggleDrawer('versions')}
          >
            {t('workflows.versions.title')}
          </button>
          <button type="button" onClick={exportCurrent} title={t('workflows.transfer.exportHint')}>
            {t('workflows.transfer.export')}
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={() => importInput.current?.click()}
              title={t('workflows.transfer.importHint')}
            >
              {t('workflows.transfer.import')}
            </button>
          )}
        </div>
        <input
          ref={importInput}
          className="Workflow_File_Input"
          type="file"
          accept="application/json,.json"
          aria-label={t('workflows.transfer.import')}
          tabIndex={-1}
          onChange={(event) => {
            void readImport(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      {(simulating || simulation) && (
        <div className={`Workflow_Sim_Bar${simulationFailed ? ' Failed' : ''}`} role="status">
          <span>
            {simulating
              ? t('workflows.simulate.running')
              : simulationFailed
                ? t('workflows.simulate.failed', { count: simulation?.steps.length ?? 0 })
                : t('workflows.simulate.done', { count: simulation?.steps.length ?? 0 })}
          </span>
          {!simulating && (
            <button type="button" className="Workflow_Link" onClick={() => draft.setSimulation(null)}>
              {t('workflows.simulate.clear')}
            </button>
          )}
        </div>
      )}

      {warningList.length > 0 && !drawer && !selected && (
        <details className="Workflow_Warnings_Box">
          <summary>{t('workflows.editor.warningsCount', { count: warningList.length })}</summary>
          <ul>
            {warningList.map((item) => (
              <li key={`${item.nodeId ?? ''}:${item.text}`}>
                {item.nodeId ? (
                  <button type="button" className="Workflow_Link" onClick={() => selectNode(item.nodeId)}>
                    {item.text}
                  </button>
                ) : (
                  item.text
                )}
              </li>
            ))}
          </ul>
        </details>
      )}

      {drawer === 'picker' && (
        <Node_Picker
          types={types}
          hasTrigger={nodes.some((node) => isTrigger(node.type))}
          onPick={addNode}
          onClose={() => setDrawer(null)}
        />
      )}

      {drawer === 'versions' && (
        <Workflow_Versions
          url={versionsUrl}
          types={types}
          canRestore={!readOnly}
          dirty={draft.dirty}
          onRestore={async (versionId) => {
            await onRestoreVersion(versionId);
            setDrawer(null);
            setFitKey((value) => value + 1);
          }}
          onClose={() => setDrawer(null)}
        />
      )}

      {selected && (
        <Node_Editor
          key={selected.id}
          node={selected}
          types={types}
          nodes={nodes}
          edges={edges}
          options={options}
          workflowId={workflow.id}
          readOnly={readOnly}
          problemFields={problemFieldsOf(selected.id)}
          warnings={warningsByNode[selected.id] ?? []}
          simulation={simulation}
          samples={samples}
          test={tests[selected.id]}
          testError={testError[selected.id] ?? ''}
          testing={testing === selected.id}
          onTest={(dryRun) => void testNode(selected.id, dryRun)}
          simulating={simulating}
          canSimulate={canSimulate}
          onSimulate={() => onSimulate(selected.id)}
          onChange={updateNode}
          onDuplicate={() => duplicateNode(selected.id)}
          onDelete={() => deleteNode(selected.id)}
          onClose={() => setSelectedId(null)}
        />
      )}

      {importing && (
        <Confirm_Popover
          title={t('workflows.transfer.replaceTitle')}
          message={t('workflows.transfer.replaceConfirm', {
            name: importing.name,
            count: importing.graph.nodes.length,
          })}
          confirmText={t('workflows.transfer.replace')}
          onClose={() => setImporting(null)}
          onConfirm={() => {
            change(importing.graph.nodes, importing.graph.edges);
            setImporting(null);
            setSelectedId(null);
            setFitKey((value) => value + 1);
            setAlert({ open: true, type: 'success', message: t('workflows.transfer.replaced') });
          }}
        />
      )}
    </section>
  );
};

export default Workflow_Editor;
