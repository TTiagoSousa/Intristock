import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/**
 * Os dados de exemplo do editor (editor), como no MyHomeLab: o que cada passo deu da
 * última vez que correu bem numa execução deste workflow. As fichas da coluna Entrada
 * e o «Testar passo» partem daqui quando ainda não se simulou.
 */
export async function findWorkflowSamples(
  userId: string,
  companyId: string,
  workflowId: string,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const rows = await deps.workflowRepository.findLatestStepOutputs(workflowId);
  const samples: Record<string, unknown> = {};
  for (const row of rows)
    if (!(row.nodeId in samples)) samples[row.nodeId] = row.output;
  return samples;
}
