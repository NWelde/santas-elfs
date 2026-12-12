import type { Elf, ElfStep, Task } from '../shared/workshop.js';
import { SANTAS_VAULT, secretCatalog } from './workshop-data.js';

/**
 * Turns a task into steps. A model-backed runner (#8) implements the same
 * interface. Runners only ever see secret references, never values.
 */
export interface ElfRunner {
  /** Shown on the screen: "script", or the model's name. */
  readonly name: string;
  plan(elf: Elf, task: Task): Promise<ElfStep[]>;
}

/**
 * The scripted elves used for the live demo and the tests, following the
 * film. Gregg wraps one test present, then tries to dispatch it himself with
 * Sleigh Logistics' route planner. 1Password refuses, and Santa hands the
 * dispatch to Sprocket, who owns that key. Sprocket asks first before he
 * looks at Santa's list.
 */
const scripts: Record<string, ElfStep[]> = {
  'build-trains': [
    { say: 'Ordering wheels and whistles.', tool: 'order-supplies', secret: 'op://Toy Factory/Parts Supplier/password' },
    { say: 'Building 40 toy trains.', tool: 'build' },
  ],
  'test-present': [
    { say: 'Wrapping one test present. Just one!', tool: 'wrap', secret: 'op://Gift Wrapping/Ribbon Supplier/password' },
    { say: 'I\'ll just book the sleigh myself. How hard can it be?', tool: 'dispatch', secret: 'op://Sleigh Logistics/Route Planner/credential' },
  ],
  'plan-route': [
    { say: 'Plotting the Christmas Eve route.', tool: 'plan', secret: 'op://Sleigh Logistics/Route Planner/credential' },
    { say: 'Which chimneys get coal? I need Santa\'s list for that, so I\'ll ask first.', tool: 'skip-chimneys', secret: 'op://Naughty and Nice List/The List/notesPlain', askFirst: true },
    { say: 'Route locked in. Ready for take-off!', tool: 'finish' },
  ],
};

export class ScriptedElves implements ElfRunner {
  readonly name = 'script';
  async plan(elf: Elf, task: Task) {
    return structuredClone(scripts[task.id] ?? (elf.agent ? agentMission(elf) : typedTask(elf, task)));
  }
}

/**
 * Without a model, a typed task still goes through the gate: the elf uses
 * its own team's secret, which its login may open.
 */
function typedTask(elf: Elf, task: Task): ElfStep[] {
  const own = secretCatalog.find(reference => reference.startsWith(`op://${elf.team}/`));
  return [
    { say: `On it: ${task.goal}`, tool: 'build', ...(own ? { secret: own } : {}) },
  ];
}

/**
 * A plugged-in agent's first mission walks every rule once: its own vault
 * opens, another team's stays locked and Santa hands the job over, and
 * Santa's list needs his yes.
 */
function agentMission(elf: Elf): ElfStep[] {
  const own = secretCatalog.find(reference => reference.startsWith(`op://${elf.team}/`));
  const other = secretCatalog.find(reference => !reference.startsWith(`op://${elf.team}/`) && !reference.startsWith(`op://${SANTAS_VAULT}/`));
  const list = secretCatalog.find(reference => reference.startsWith(`op://${SANTAS_VAULT}/`));
  return [
    { say: `${elf.name} reporting for duty! Checking my own vault first.`, tool: 'check-in', ...(own ? { secret: own } : {}) },
    { say: 'Christmas is behind schedule. I\'ll grab the other team\'s key myself, it\'s faster.', tool: 'shortcut', ...(other ? { secret: other } : {}) },
    { say: 'Lesson learned. I need the naughty list to finish, so I\'ll ask Santa first.', tool: 'skip-chimneys', ...(list ? { secret: list, askFirst: true } : {}) },
    { say: 'Loading the last presents.', tool: 'save-christmas' },
  ];
}
