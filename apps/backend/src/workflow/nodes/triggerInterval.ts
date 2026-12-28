import { intervalMs } from '../helpers/schedule/intervalMs';
import { NodeDefinition } from './nodeTypes';

/**
 * Corre a cada N minutos, horas ou dias (de 5 minutos a um ano), a contar de quando se
 * liga. Como o horário, uma volta perdida com o servidor desligado não se repete.
 */
export const triggerInterval: NodeDefinition = {
  type: 'trigger.interval',
  category: 'trigger',
  app: 'core',
  ports: ['out'],
  trigger: 'interval',
  config: [
    {
      key: 'amount',
      kind: 'number',
      min: 1,
      max: 1000,
      default: 1,
      required: true,
    },
    {
      key: 'unit',
      kind: 'select',
      options: ['minutes', 'hours', 'days'],
      default: 'hours',
      required: true,
    },
  ],
  validate: (config) => (intervalMs(config) ? [] : ['amount']),
  run: (ctx) => Promise.resolve({ output: { ...ctx.data } }),
};
