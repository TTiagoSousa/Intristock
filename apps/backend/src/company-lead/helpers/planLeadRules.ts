import { CellValue } from 'src/company-data/helpers/dataTypes';
import { CompiledRule, LeadState, pickRule } from './leadRules';

/** O que as automações fazem numa volta, agrupado por automação (cada grupo grava-se de uma vez). */
export interface LeadRulePlan {
  /// Arquivar: as leads de cada automação
  archive: Map<string, string[]>;
  /// Mover: para que coluna e cada lead com a posição no fim dela (pela ordem em que se escolheram)
  move: Map<string, { stageId: string; moves: { id: string; position: number; fromStageId: string }[] }>;
  /// Atribuir: as leads de cada pessoa (à vez, pela lista da automação) e a vez em que fica
  assign: Map<string, { groups: Map<string, string[]>; cursor: number }>;
}

/**
 * Escolhe, em memória, a automação de cada lead (a primeira que bate, `pickRule`) e o que ela faz: as posições no fim
 * da coluna para onde vai (a partir de `endOf`, a última de cada coluna) e a pessoa de cada uma ao atribuir (à vez, a
 * partir do `assignCursor`). Não grava nada: quem chama grava cada grupo de uma vez.
 */
export function planLeadRules(input: {
  leads: (LeadState & { id: string; rowKey: string })[];
  rules: CompiledRule[];
  values: Map<string, Record<string, CellValue>>;
  endOf: Map<string, number>;
  now: Date;
}): LeadRulePlan {
  const plan: LeadRulePlan = { archive: new Map(), move: new Map(), assign: new Map() };
  const endOf = new Map(input.endOf);
  const cursorOf = new Map(input.rules.map((r) => [r.id, r.assignCursor ?? 0]));

  for (const lead of input.leads) {
    const row = input.values.get(lead.rowKey);
    if (!row) continue;
    const rule = pickRule(lead, row, input.rules, input.now);
    if (!rule) continue;

    if (rule.action === 'archive') {
      plan.archive.set(rule.id, [...(plan.archive.get(rule.id) ?? []), lead.id]);
      continue;
    }
    if (rule.action === 'assign') {
      const people = rule.assigneeIds ?? [];
      if (!people.length) continue;
      const cursor = cursorOf.get(rule.id)! % people.length;
      const entry = plan.assign.get(rule.id) ?? { groups: new Map<string, string[]>(), cursor };
      const person = people[cursor];
      entry.groups.set(person, [...(entry.groups.get(person) ?? []), lead.id]);
      entry.cursor = (cursor + 1) % people.length;
      cursorOf.set(rule.id, entry.cursor);
      plan.assign.set(rule.id, entry);
      continue;
    }
    // No fim da coluna para onde vai
    const stageId = rule.stageId!;
    const position = (endOf.get(stageId) ?? 0) + 1;
    endOf.set(stageId, position);
    const entry = plan.move.get(rule.id) ?? { stageId, moves: [] };
    entry.moves.push({ id: lead.id, position, fromStageId: lead.stageId });
    plan.move.set(rule.id, entry);
  }
  return plan;
}
