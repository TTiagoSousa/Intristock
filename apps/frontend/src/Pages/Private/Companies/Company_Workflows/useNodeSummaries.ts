import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type {
  Config_Field,
  Graph_Warning,
  Node_Type,
  Simulation_Result,
  Workflow_Detail,
  Workflow_Node,
  Workflow_Options,
} from '../../../../Hooks/Workflows/workflowTypes';
import {
  fieldLabel,
  isEmptyValue,
  isVisible,
  readCases,
  readDuration,
  readRules,
  readStrings,
} from './nodeParamsFormat';
import { typeKey } from './workflowFormat';

/** O texto de um aviso: pelo código (`workflows.warnings.<código>`), senão a mensagem do servidor. */
export const warningText = (t: TFunction, warning: Graph_Warning | string) =>
  typeof warning === 'string'
    ? warning
    : warning.code
      ? t(`workflows.warnings.${warning.code}`, {
          ...(warning.params ?? {}),
          defaultValue: warning.message ?? warning.code,
        })
      : (warning.message ?? '');

// O resumo de um campo numa linha (o que aparece por baixo do nome do passo)
const summarize = (
  t: TFunction,
  node: Workflow_Node,
  field: Config_Field,
  value: unknown,
  options: Workflow_Options,
): string => {
  const key = typeKey(node.type);
  switch (field.kind) {
    case 'select':
      return t(`workflows.nodes.${key}.options.${field.key}.${String(value)}`, {
        defaultValue: t(`workflows.options.${field.key}.${String(value)}`, { defaultValue: String(value) }),
      });
    case 'project':
      return options.projects.find((project) => project.id === value)?.name ?? '';
    case 'state': {
      const state = options.projects.flatMap((project) => project.states).find((item) => item.id === value);
      return state ? `→ ${state.name}` : '';
    }
    case 'repository':
    case 'githubRepo':
      return (
        (options.githubRepos ?? options.repositories).find((repository) => repository.id === value)?.fullName ?? ''
      );
    case 'workflow':
      return options.workflows?.find((item) => item.id === value)?.name ?? '';
    case 'duration': {
      const duration = readDuration(value);
      return duration.amount === null ? '' : `${duration.amount} ${t(`workflows.params.units.${duration.unit}`)}`;
    }
    case 'times':
    case 'labels':
    case 'categories':
      return readStrings(value).join(', ');
    case 'days':
      return Array.isArray(value)
        ? value.map((day) => t(`workflows.params.weekdaysShort.${String(day)}`)).join(' ')
        : '';
    case 'rules':
      return t('workflows.summary.rules', { count: readRules(value).rules.length });
    case 'cases':
      return t('workflows.summary.cases', { count: readCases(value).length });
    case 'users':
      return t('workflows.summary.people', { count: readStrings(value).length });
    case 'fields':
      return Array.isArray(value) ? t('workflows.summary.fields', { count: value.length }) : '';
    case 'boolean':
      return value === true ? fieldLabel(t, node.type, field.key) : '';
    case 'json':
      return '';
    default:
      return typeof value === 'string' || typeof value === 'number' ? String(value).replace(/\s+/g, ' ') : '';
  }
};

interface Node_Summaries_Input {
  workflow: Workflow_Detail;
  nodes: Workflow_Node[];
  types: Map<string, Node_Type>;
  options: Workflow_Options;
  // Com mudanças por guardar os problemas e os avisos guardados já não batem com o desenho
  dirty: boolean;
  simulation: Simulation_Result | null;
}

/**
 * O que o quadro mostra de cada passo: a linha de baixo (os dois primeiros campos
 * preenchidos), os problemas (os campos por preencher, do servidor, e os obrigatórios
 * vazios no rascunho) e os avisos (do desenho guardado e da última simulação).
 */
export const useNodeSummaries = ({ workflow, nodes, types, options, dirty, simulation }: Node_Summaries_Input) => {
  const { t } = useTranslation();

  const subtitle = useCallback(
    (node: Workflow_Node) => {
      const fields = types.get(node.type)?.config ?? [];
      return fields
        .filter((field) => isVisible(field, node.config, fields))
        .map((field) => {
          const value = node.config[field.key] ?? field.default;
          return isEmptyValue(value) ? '' : summarize(t, node, field, value, options);
        })
        .filter(Boolean)
        .slice(0, 2)
        .join(' · ');
    },
    [types, options, t],
  );

  // Os campos com problema de cada passo: os do servidor (só o desenho guardado) e os obrigatórios vazios
  const problemFields = useMemo(() => {
    const map: Record<string, string[]> = {};
    const add = (nodeId: string, field: string) => {
      map[nodeId] = map[nodeId]?.includes(field) ? map[nodeId] : [...(map[nodeId] ?? []), field];
    };
    if (!dirty) for (const problem of workflow.problems) add(problem.nodeId, problem.field);
    for (const node of nodes) {
      const fields = types.get(node.type)?.config ?? [];
      for (const field of fields)
        if (
          field.required &&
          isVisible(field, node.config, fields) &&
          isEmptyValue(node.config[field.key] ?? field.default)
        )
          add(node.id, field.key);
    }
    return map;
  }, [workflow.problems, dirty, nodes, types]);

  const problemsByNode = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(problemFields).map(([nodeId, fields]) => {
          const node = nodes.find((item) => item.id === nodeId);
          return [
            nodeId,
            fields.map((field) =>
              t('workflows.editor.fieldMissing', { field: node ? fieldLabel(t, node.type, field) : field }),
            ),
          ];
        }),
      ),
    [problemFields, nodes, t],
  );

  const { warningsByNode, generalWarnings } = useMemo(() => {
    const byNode: Record<string, string[]> = {};
    const general: string[] = [];
    const all = [...(dirty ? [] : (workflow.warnings ?? [])), ...(simulation?.warnings ?? [])];
    for (const warning of all) {
      const text = warningText(t, warning);
      if (!text) continue;
      const nodeId = typeof warning === 'string' ? null : warning.nodeId;
      if (nodeId && nodes.some((node) => node.id === nodeId)) {
        if (!byNode[nodeId]?.includes(text)) byNode[nodeId] = [...(byNode[nodeId] ?? []), text];
      } else if (!general.includes(text)) general.push(text);
    }
    return { warningsByNode: byNode, generalWarnings: general };
  }, [workflow.warnings, simulation, dirty, nodes, t]);

  const problemFieldsOf = useCallback((nodeId: string) => problemFields[nodeId] ?? [], [problemFields]);

  return { subtitle, problemsByNode, warningsByNode, generalWarnings, problemFieldsOf };
};
