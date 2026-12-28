import { nextScheduleRun } from '../helpers/schedule/nextScheduleRun';
import { parseCron } from '../helpers/schedule/parseCron';
import { parseTimes } from '../helpers/schedule/parseTimes';
import { NodeDefinition } from './nodeTypes';

/**
 * Corre a horas certas, à hora de Lisboa: nos dias da semana escolhidos (nenhum = todos)
 * às horas escolhidas, ou por uma expressão cron. O `WorkflowSchedulerService` vê o
 * `nextRunAt` do workflow; uma volta perdida com o servidor desligado não se repete.
 */
export const triggerSchedule: NodeDefinition = {
  type: 'trigger.schedule',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'schedule',
  config: [
    {
      key: 'mode',
      kind: 'select',
      options: ['weekly', 'cron'],
      default: 'weekly',
      required: true,
    },
    {
      key: 'days',
      kind: 'days',
      default: [],
      showIf: { key: 'mode', equals: ['weekly'] },
    },
    {
      key: 'times',
      kind: 'times',
      default: ['09:00'],
      showIf: { key: 'mode', equals: ['weekly'] },
    },
    {
      key: 'cron',
      kind: 'cron',
      maxLength: 120,
      showIf: { key: 'mode', equals: ['cron'] },
    },
  ],
  validate: (config) => {
    if (config.mode === 'cron') return parseCron(config.cron) ? [] : ['cron'];
    if (!parseTimes(config.times).length) return ['times'];
    return nextScheduleRun(config, new Date()) ? [] : ['days'];
  },
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
