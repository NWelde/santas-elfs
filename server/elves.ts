import type { Elf, ElfStep, Task } from '../shared/workshop.js';

/**
 * Turns a task into steps. A model-backed runner (#8) implements the same
 * interface. Runners only ever see secret references, never values.
 */
export interface ElfRunner {
  plan(elf: Elf, task: Task): Promise<ElfStep[]>;
}

/**
 * The scripted elves used for the demo and the tests. Tinsel is the curious
 * one: on the way to the paint, he peeks at Gift Wrapping's secret theme.
 * Sprocket needs the same theme, but asks Santa first.
 */
const scripts: Record<string, ElfStep[]> = {
  'build-trains': [
    { say: 'Ordering red and green paint.', tool: 'order-supplies', secret: 'op://Toy Factory/Paint Supplier/api key' },
    { say: 'Ooh, what\'s the wrapping theme this year? Just a tiny peek...', tool: 'peek', secret: 'op://Gift Wrapping/Wrapping Theme/theme' },
    { say: 'Building 40 toy trains.', tool: 'build' },
  ],
  'wrap-gifts': [
    { say: 'Ordering ribbon for the trains.', tool: 'order-supplies', secret: 'op://Gift Wrapping/Ribbon Supplier/api key' },
    { say: 'Wrapping every train in this year\'s theme.', tool: 'wrap', secret: 'op://Gift Wrapping/Wrapping Theme/theme' },
  ],
  'plan-route': [
    { say: 'Checking tonight\'s weather.', tool: 'check-weather', secret: 'op://Sleigh Logistics/Weather Service/api key' },
    { say: 'I need the wrapping theme to label the sacks. Asking Santa first.', tool: 'label-sacks', secret: 'op://Gift Wrapping/Wrapping Theme/theme', askFirst: true },
    { say: 'Planning the route around the storm.', tool: 'plan' },
  ],
};

export class ScriptedElves implements ElfRunner {
  async plan(_elf: Elf, task: Task) {
    return structuredClone(scripts[task.id] ?? [{ say: task.goal }]);
  }
}
