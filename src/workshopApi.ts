import type { WorkshopEvent, WorkshopView } from '../shared/workshop';

export interface AgentForm { name: string; agent: string; team: string }

/**
 * How the screen talks to Santa. Locally Santa is the server, with 1Password
 * and Grok. On the hosted site Santa runs in the visitor's browser, with the
 * fake vaults and the scripted elves, because the host keeps no server running.
 * Every action rejects with Santa's own words when he says no.
 */
export interface WorkshopApi {
  readonly hosted: boolean;
  view(): Promise<WorkshopView>;
  /** Returns a function that stops the feed. */
  subscribe(onEvent: (event: WorkshopEvent) => void, onError: (message: string | null) => void): () => void;
  startDemo(): Promise<void>;
  addTask(elfId: string, title: string): Promise<void>;
  decide(borrowId: string, approve: boolean): Promise<void>;
  addAgent(form: AgentForm): Promise<void>;
}

class ServerWorkshop implements WorkshopApi {
  readonly hosted = false;

  async view() {
    const response = await fetch('/api/v1/workshop');
    if (!response.ok) throw new Error('Santa is not answering. Start the workshop with npm run dev.');
    return response.json() as Promise<WorkshopView>;
  }

  subscribe(onEvent: (event: WorkshopEvent) => void, onError: (message: string | null) => void) {
    const feed = new EventSource('/api/v1/events');
    feed.onmessage = message => onEvent(JSON.parse(message.data));
    feed.onerror = () => onError('Lost the live feed. Retrying...');
    feed.onopen = () => onError(null);
    return () => feed.close();
  }

  startDemo() { return this.post('/api/v1/demo'); }
  addTask(elfId: string, title: string) { return this.post('/api/v1/tasks', { elfId, title }); }
  decide(borrowId: string, approve: boolean) { return this.post(`/api/v1/borrows/${borrowId}/${approve ? 'approve' : 'deny'}`); }
  addAgent(form: AgentForm) { return this.post('/api/v1/agents', form); }

  private async post(path: string, body?: unknown) {
    const response = await fetch(path, body === undefined ? { method: 'POST' } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error ?? 'Santa said no.');
  }
}

class BrowserWorkshop implements WorkshopApi {
  readonly hosted = true;
  private santa = import('./browserSanta').then(module => module.createSanta());

  async view() { return (await this.santa).view(); }

  subscribe(onEvent: (event: WorkshopEvent) => void) {
    let stop = () => {};
    let stopped = false;
    void this.santa.then(santa => { if (!stopped) stop = santa.subscribe(onEvent); });
    return () => { stopped = true; stop(); };
  }

  async startDemo() {
    const santa = await this.santa;
    santa.reset();
    void santa.runAll().catch(error => console.error('Demo run stopped:', error));
  }

  async addTask(elfId: string, title: string) {
    const santa = await this.santa;
    const task = santa.addTask(elfId, title);
    void santa.runTask(task.id).catch(error => console.error('Typed task stopped:', error));
  }

  async decide(borrowId: string, approve: boolean) {
    await (await this.santa).decide(borrowId, approve);
  }

  async addAgent({ name, agent, team }: AgentForm) {
    const santa = await this.santa;
    const { task } = await santa.addAgent(name, agent, team);
    void santa.runTask(task.id).catch(error => console.error('Mission stopped:', error));
  }
}

// `vite build --mode hosted` makes the hosted site.
export const workshopApi: WorkshopApi = import.meta.env.MODE === 'hosted' ? new BrowserWorkshop() : new ServerWorkshop();
