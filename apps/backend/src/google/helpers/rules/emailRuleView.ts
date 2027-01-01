import { EmailRuleWithPaths } from '../../repositories/google-repository';

/** Uma regra como vai para o browser. */
export function emailRuleView(rule: EmailRuleWithPaths) {
  const { labelPaths, ...fields } = rule;
  return {
    ...fields,
    labelPaths: labelPaths.map((entry) => ({
      path: entry.path,
      labelMode: entry.labelMode,
    })),
  };
}
