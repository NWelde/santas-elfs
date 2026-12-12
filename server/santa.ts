import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Borrow, Elf, ElfStep, EventKind, OnePasswordFeature, Task, WorkshopEvent, WorkshopView } from '../shared/workshop.js';
import { MAX_TASK_TITLE, parseReference } from '../shared/workshop.js';
import { ApiError } from './errors.js';
import type { ElfRunner } from './elves.js';
import { AccessDenied, SANTA, type SecretProvider } from './secrets.js';
import { elves, tasks, teams } from './workshop-data.js';

// Santa's gentle telling-offs, used in turn so the demo is predictable. A
// tool can have its own line, like the one from the film.
const REPRIMANDS = [
  'Ho ho NO, {elf}! That vault belongs to {team}. Back to your own workbench, please.',
  '{elf}, my dear elf, curiosity wraps no presents. {team} keeps its own secrets.',
  'Tsk tsk, {elf}. If you need something from {team}, you ask me first. Cocoa later, rules now.',
];
const TOOL_REPRIMANDS: Record<string, string> = {
  dispatch: 'Ho ho NO, {elf}! One parcel. Not the planet.',
};

/**
 * A tool runs with the secret and reports only what it did. Its summary goes
 * into the log, so it must never repeat the secret. `forElf` is the elf the
 * work is for, when Santa handed it to someone else.
 */
const TOOLS: Record<string, (elf: Elf, forElf: Elf) => string> = {
  'order-supplies': elf => `${elf.name} placed the order with the supplier.`,
  wrap: elf => `${elf.name} wrapped the present with a perfect bow.`,
  dispatch: (elf, forElf) => `${elf.name} sent exactly one test parcel. It landed at ${forElf.name}'s cottage. 📦`,
  plan: elf => `${elf.name} mapped every rooftop from the North Pole and back.`,
  'skip-chimneys': elf => `${elf.name} marked the coal chimneys without copying the list.`,
  build: elf => `${elf.name} finished the job.`,
  finish: elf => `${elf.name} is ready for take-off.`,
};
const runTool = (step: ElfStep, elf: Elf, forElf: Elf = elf) => (TOOLS[step.tool ?? ''] ?? ((who: Elf) => `${who.name} did it.`))(elf, forElf);

interface Progress { task: Task; elf: Elf; steps: ElfStep[]; next: number; resumed?: boolean }

export interface SantaOptions {
  secrets: SecretProvider;
  runner: ElfRunner;
  /** Pause between steps, so people can follow the demo. 0 in tests. */
  pauseMs?: number;
  /** Append every event here as one JSON line. */
  logFile?: string;
}

export class Santa {
  private events: WorkshopEvent[] = [];
  private borrows: Borrow[] = [];
  private paused = new Map<string, Progress>();
  private running = new Set<string>();
  private listeners = new Set<(event: WorkshopEvent) => void>();
  private reprimands = 0;
  private tasks: Task[] = structuredClone(tasks);
  private typed = 0;

  constructor(private options: SantaOptions) {}

  view(): WorkshopView {
    return { teams, elves, tasks: structuredClone(this.tasks), brain: this.options.runner.name, borrows: structuredClone(this.borrows), events: structuredClone(this.events), secretSource: this.options.secrets.name };
  }

  subscribe(listener: (event: WorkshopEvent) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Clears the board for a fresh demo run. */
  reset() {
    if (this.running.size) throw new ApiError(409, 'Wait for the elves to finish first.');
    this.events = []; this.borrows = []; this.paused.clear(); this.reprimands = 0;
    this.tasks = structuredClone(tasks);
  }

  /** Runs every task in order, the way the live demo does. */
  async runAll() {
    for (const task of tasks) await this.runTask(task.id);
  }

  /** A task someone typed into the task box. The elf's brain plans it. */
  addTask(elfId: string, title: string): Task {
    const elf = elves.find(item => item.id === elfId);
    if (!elf) throw new ApiError(400, 'Pick an elf from the workshop.');
    const clean = title.trim().replace(/\s+/g, ' ');
    if (!clean) throw new ApiError(400, 'Type a task for the elf.');
    if (clean.length > MAX_TASK_TITLE) throw new ApiError(400, `Keep the task under ${MAX_TASK_TITLE} characters.`);
    const task: Task = { id: `typed-${++this.typed}`, title: clean, elfId: elf.id, goal: clean };
    this.tasks.push(task);
    return task;
  }

  async runTask(taskId: string) {
    const task = this.tasks.find(item => item.id === taskId);
    if (!task) throw new ApiError(404, 'No such task.');
    const elf = elves.find(item => item.id === task.elfId);
    if (!elf) throw new ApiError(409, 'This task has no elf.');
    if (this.paused.has(task.id)) throw new ApiError(409, 'This task is waiting for Santa.');
    if (this.running.has(task.id)) throw new ApiError(409, 'This task is already running.');
    this.running.add(task.id);
    try {
      await this.log('posted', null, task, `Santa pinned "${task.title}" to the North Pole board.`, { feature: 'Items API' });
      await this.log('assigned', elf, task, `Santa asked ${elf.name} to: ${task.title}.`, { feature: 'Service accounts' });
      const { runner } = this.options;
      const steps = await runner.plan(elf, task);
      if (runner.name !== 'script') {
        await this.log('step', elf, task, `${elf.name} asked ${runner.name} for a plan and got ${steps.length} steps. The model key came from Santa's start-up environment; ${elf.name} never sees it.`, { feature: 'Environments' });
      }
      await this.continue({ task, elf, steps, next: 0 });
    } finally { this.running.delete(task.id); }
  }

  async decide(borrowId: string, approve: boolean) {
    const borrow = this.borrows.find(item => item.id === borrowId);
    if (!borrow) throw new ApiError(404, 'No such request.');
    if (borrow.status !== 'pending') throw new ApiError(409, 'Santa already decided this request.');
    const progress = this.paused.get(borrow.taskId);
    borrow.status = approve ? 'approved' : 'denied';
    borrow.decidedAt = new Date().toISOString();
    const elf = elves.find(item => item.id === borrow.elfId)!;
    const task = this.tasks.find(item => item.id === borrow.taskId)!;
    await this.log(approve ? 'borrow-approved' : 'borrow-denied', elf, task,
      approve ? `Santa said yes: a one-time share of ${label(borrow.reference)} for ${elf.name}, gone within the hour.` : `Santa said no to ${elf.name}'s request.`,
      { reference: borrow.reference, borrowId: borrow.id, feature: approve ? 'Item sharing' : undefined });
    if (!progress) return { finished: Promise.resolve() };
    this.paused.delete(borrow.taskId);
    if (approve) progress.resumed = true;
    else progress.next += 1; // Skip the step that needed the secret.
    // The decision is recorded now; the elf carries on in the background.
    return { finished: this.continue(progress) };
  }

  private async continue(progress: Progress) {
    const { task, elf, steps } = progress;
    try {
      while (progress.next < steps.length) {
        const step = steps[progress.next];
        await this.pause();
        // A step resumed after Santa's decision was already announced.
        if (!progress.resumed) await this.log('step', elf, task, `${elf.name}: "${step.say}"`, { reference: step.secret, feature: step.secret ? 'Secret references' : undefined });
        progress.resumed = false;
        const outcome = await this.perform(progress, step);
        if (outcome === 'waiting') { this.paused.set(task.id, progress); return; }
        progress.next += 1;
      }
      await this.log('done', elf, task, `${elf.name} finished: ${task.title}.`);
    } catch (error) {
      await this.log('failed', elf, task, `${elf.name} could not finish: ${error instanceof Error ? error.message : 'unknown error'}.`);
    }
  }

  /** The gate. Every secret an elf uses passes through here. */
  private async perform(progress: Progress, step: ElfStep): Promise<'ok' | 'skipped' | 'waiting'> {
    const { elf, task } = progress;
    if (!step.secret) { await this.log('step', elf, task, runTool(step, elf)); return 'ok'; }
    const parts = parseReference(step.secret);
    if (!parts) { await this.refuse(elf, task, step.secret, 'that is not a secret reference'); return 'skipped'; }

    if (parts.vault === elf.team) {
      try { await this.options.secrets.read(elf, step.secret); }
      catch (error) {
        if (!(error instanceof AccessDenied)) throw error;
        await this.refuse(elf, task, step.secret, `${this.options.secrets.name} said no`); return 'skipped';
      }
      await this.log('granted', elf, task, `${elf.name}'s own login opened ${label(step.secret)}.`, { reference: step.secret, feature: 'Service accounts' });
      await this.log('step', elf, task, `${runTool(step, elf)} The key went straight into the tool, never to ${elf.name}.`, { feature: 'op run' });
      return 'ok';
    }

    // Another team's secret: only one approved, unused borrow lets it through.
    const borrow = this.borrows.find(item => item.elfId === elf.id && item.taskId === task.id && item.reference === step.secret && item.status === 'approved');
    if (borrow) {
      await this.options.secrets.read(SANTA, step.secret); // Santa's key, used once, for this one step.
      borrow.status = 'used';
      await this.log('borrow-used', elf, task, `${elf.name} used the one-time share of ${label(step.secret)}. It is gone now.`, { reference: step.secret, borrowId: borrow.id, feature: 'Item sharing' });
      await this.log('step', elf, task, runTool(step, elf), { feature: 'op run' });
      return 'ok';
    }

    if (step.askFirst) {
      const request: Borrow = { id: randomUUID(), elfId: elf.id, taskId: task.id, reference: step.secret, reason: step.say, status: 'pending', createdAt: new Date().toISOString(), decidedAt: null };
      this.borrows.push(request);
      await this.log('borrow-requested', elf, task, `${elf.name} asked Santa to use ${label(step.secret)} once.`, { reference: step.secret, borrowId: request.id, feature: 'Item sharing' });
      return 'waiting';
    }

    await this.refuse(elf, task, step.secret, `${elf.name}'s login can't open the ${parts.vault} vault`, step.tool);
    await this.handOff(elf, task, step, parts.vault);
    return 'skipped';
  }

  /**
   * Santa gives a refused job to an elf from the team that owns the vault, so
   * the work still gets done with the right key. Santa's own vault has no elf.
   */
  private async handOff(from: Elf, task: Task, step: ElfStep, vault: string) {
    const to = elves.find(item => item.team === vault);
    if (!to || !step.secret) return;
    await this.pause();
    await this.log('handoff', to, task, `Santa handed the job to ${to.name}, whose own login opens ${vault}.`, { reference: step.secret, feature: 'Service accounts' });
    try { await this.options.secrets.read(to, step.secret); }
    catch (error) {
      if (!(error instanceof AccessDenied)) throw error;
      await this.log('refused', to, task, `${label(step.secret)} stayed locked for ${to.name} too.`, { reference: step.secret, feature: 'Vaults' });
      return;
    }
    await this.log('granted', to, task, `${to.name}'s own login opened ${label(step.secret)}.`, { reference: step.secret, feature: 'Service accounts' });
    await this.log('step', to, task, `${runTool(step, to, from)} The key went straight into the tool, never to ${to.name}.`, { feature: 'op run' });
    await this.pause(2);
  }

  private async refuse(elf: Elf, task: Task, reference: string, why: string, tool?: string) {
    const team = parseReference(reference)?.vault ?? 'another team';
    await this.log('refused', elf, task, `${label(reference)} stayed locked: ${why}.`, { reference, feature: 'Vaults' });
    const template = (tool && TOOL_REPRIMANDS[tool]) ?? REPRIMANDS[this.reprimands++ % REPRIMANDS.length];
    const line = template.replaceAll('{elf}', elf.name).replaceAll('{team}', team);
    await this.log('reprimand', elf, task, line, { reference });
    await this.pause(3); // Let the room enjoy Santa's telling-off.
  }

  private async log(kind: EventKind, elf: Elf | null, task: Task | null, text: string, extra: { reference?: string; borrowId?: string; feature?: OnePasswordFeature } = {}) {
    const event: WorkshopEvent = { id: this.events.length + 1, at: new Date().toISOString(), kind, elfId: elf?.id ?? null, taskId: task?.id ?? null, text, ...extra };
    for (const key of ['reference', 'borrowId', 'feature'] as const) if (event[key] === undefined) delete event[key];
    this.events.push(event);
    if (this.options.logFile) {
      await mkdir(dirname(this.options.logFile), { recursive: true });
      await appendFile(this.options.logFile, JSON.stringify(event) + '\n');
    }
    for (const listener of this.listeners) listener(structuredClone(event));
  }

  private pause(beats = 1) {
    const ms = (this.options.pauseMs ?? 0) * beats;
    return ms ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve();
  }
}

/** "op://Gift Wrapping/Wrapping Theme/theme" becomes "Gift Wrapping › Wrapping Theme". */
function label(reference: string) {
  const parts = parseReference(reference);
  return parts ? `${parts.vault} › ${parts.item}` : reference;
}
