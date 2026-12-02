import { SourceColumn, SourceRow } from 'src/company-data/company-data.service';
import { LeadRecord, LeadRuleRecord, PrismaCompanyLeadRepository } from '../repositories/prisma/prisma-company-lead-repository';
import { compileRules } from './leadRules';
import { planLeadRules } from './planLeadRules';

/**
 * Corre as automações da secção nas leads dela, com os dados de agora (as linhas que passam os filtros e as das leads
 * que ainda contam, sem •••): cada lead, a primeira que se aplica. Atribuir vai dando as leads aos operadores da
 * lista, um de cada vez. Escolhe tudo em memória (`planLeadRules`) e grava cada automação de uma vez (um `updateMany`
 * condicionado — só as leads a que ainda não se aplicou — e os registos juntos). Devolve quantas se aplicaram e as
 * leads já com as mudanças (sem voltar a ler o quadro).
 */
export async function applyLeadRules(
  repository: PrismaCompanyLeadRepository,
  input: { leads: LeadRecord[]; rules: LeadRuleRecord[]; columns: SourceColumn[]; rows: SourceRow[]; now?: Date },
): Promise<{ applied: number; leads: LeadRecord[] }> {
  const rules = compileRules(input.rules, input.columns);
  if (!rules.length) return { applied: 0, leads: input.leads };
  const now = input.now ?? new Date();

  // A última posição de cada coluna para onde uma automação move
  const endOf = new Map<string, number>();
  for (const stageId of new Set(rules.filter((r) => r.action === 'move').map((r) => r.stageId!)))
    endOf.set(stageId, (await repository.lastPositionInStage(stageId)) ?? 0);

  const plan = planLeadRules({ leads: input.leads, rules, values: new Map(input.rows.map((row) => [row.ref, row.values])), endOf, now });
  const patches = new Map<string, Partial<LeadRecord>>();
  const patch = (id: string, ruleId: string, change: Partial<LeadRecord>) => patches.set(id, { ...change, updatedAt: now, appliedRuleIds: [ruleId] });

  for (const [ruleId, leadIds] of plan.archive) {
    for (const id of await repository.applyRuleToMany(ruleId, leadIds, { archivedAt: now }, { kind: 'archived', ruleId }))
      patch(id, ruleId, { archivedAt: now });
  }
  for (const [ruleId, { groups, cursor }] of plan.assign) {
    for (const [id, assignedToId] of await repository.applyAssignRuleToMany(ruleId, groups, cursor, now))
      patch(id, ruleId, { assignedToId, assignedAt: now });
  }
  for (const [ruleId, { stageId, moves }] of plan.move) {
    const position = new Map(moves.map((m) => [m.id, m.position]));
    for (const id of await repository.applyMoveRuleToMany(ruleId, stageId, moves, now))
      patch(id, ruleId, { stageId, position: position.get(id)!, movedByRuleId: ruleId, stageEnteredAt: now });
  }

  if (!patches.size) return { applied: 0, leads: input.leads };
  const leads = input.leads.map((lead) => {
    const change = patches.get(lead.id);
    return change ? { ...lead, ...change, appliedRuleIds: [...lead.appliedRuleIds, ...change.appliedRuleIds!] } : lead;
  });
  return { applied: patches.size, leads };
}
