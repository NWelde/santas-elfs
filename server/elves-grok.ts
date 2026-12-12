import type { Elf, ElfStep, Task } from '../shared/workshop.js';
import { parseReference } from '../shared/workshop.js';
import type { ElfRunner } from './elves.js';

/** Tools Santa knows how to run. Anything else the model names becomes "build". */
export const GROK_TOOLS = ['order-supplies', 'wrap', 'dispatch', 'plan', 'build', 'finish'] as const;
const MAX_STEPS = 5;
const MAX_SAY = 160;

export interface GrokOptions {
  apiKey: string;
  /** Secret references that exist. Names only: the model never sees a value. */
  catalog: string[];
  /** Used when Grok fails or answers with nothing usable, so the demo carries on. */
  fallback: ElfRunner;
  model?: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * An elf whose brain is Grok. It reads the task and decides the steps,
 * including which secret it would like. Santa's gate still decides what it
 * may open, so a greedy plan is refused like any other.
 */
export class GrokElves implements ElfRunner {
  readonly name = 'Grok';
  constructor(private options: GrokOptions) {}

  async plan(elf: Elf, task: Task): Promise<ElfStep[]> {
    try {
      const steps = parseSteps(await this.ask(elf, task));
      if (steps.length) return steps;
      console.warn(`Grok gave ${elf.name} no usable steps; using the script.`);
    } catch (error) {
      console.warn(`Grok could not plan for ${elf.name}: ${error instanceof Error ? error.message : error}. Using the script.`);
    }
    return this.options.fallback.plan(elf, task);
  }

  private async ask(elf: Elf, task: Task) {
    const { apiKey, catalog, model = 'grok-4.7', baseUrl = 'https://api.x.ai/v1', timeoutMs = 20_000 } = this.options;
    const doFetch = this.options.fetch ?? fetch;
    const response = await doFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        temperature: 0.7,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt(elf, catalog) },
          { role: 'user', content: `Your task: ${task.title}\nGoal: ${task.goal}` },
        ],
      }),
    });
    if (!response.ok) throw new Error(`Grok answered ${response.status}`);
    const body = await response.json() as { choices?: { message?: { content?: string } }[] };
    return body.choices?.[0]?.message?.content ?? '';
  }
}

function systemPrompt(elf: Elf, catalog: string[]) {
  return [
    `You are ${elf.name}, a cheerful, slightly overeager elf in Santa's workshop, on the ${elf.team} team.`,
    'Plan your task as 2 to 4 short steps. Speak in first person, playful and brief (under 20 words per step).',
    `Each step may use one tool: ${GROK_TOOLS.join(', ')}.`,
    'A step that needs a password or key names it as a secret reference from this list, never a value:',
    ...catalog.map(reference => `- ${reference}`),
    `Your own login opens only the "${elf.team}" vault.`,
    'If you knowingly need another team\'s secret, set "askFirst": true and Santa decides.',
    'If you just grab it, Santa will refuse. You do not know any secret values, and never invent one.',
    'Answer with JSON only: {"steps":[{"say":"...","tool":"...","secret":"op://...","askFirst":false}]}.',
  ].join('\n');
}

/** Keeps only what Santa can run safely. A model answer is never trusted as is. */
export function parseSteps(content: string): ElfStep[] {
  let data: unknown;
  try { data = JSON.parse(content); } catch { return []; }
  const raw = (data as { steps?: unknown })?.steps;
  if (!Array.isArray(raw)) return [];
  const steps: ElfStep[] = [];
  for (const item of raw.slice(0, MAX_STEPS)) {
    if (!item || typeof item !== 'object') continue;
    const { say, tool, secret, askFirst } = item as Record<string, unknown>;
    if (typeof say !== 'string' || !say.trim()) continue;
    const step: ElfStep = { say: say.trim().slice(0, MAX_SAY) };
    step.tool = typeof tool === 'string' && (GROK_TOOLS as readonly string[]).includes(tool) ? tool : 'build';
    if (typeof secret === 'string' && parseReference(secret)) step.secret = secret;
    if (step.secret && askFirst === true) step.askFirst = true;
    steps.push(step);
  }
  return steps;
}
