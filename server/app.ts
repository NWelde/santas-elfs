import express from 'express';
import { ApiError } from './errors.js';
import type { Santa } from './santa.js';

const LOCAL_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'];

// From Coordi: the coordinator only answers this machine, because it holds the
// keys to every vault.
export function createApp(santa: Santa) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));
  app.use((request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    if (!['localhost', '127.0.0.1'].includes(request.hostname)) {
      response.status(403).json({ error: 'Santa only answers this computer.' });
      return;
    }
    const origin = request.headers.origin;
    if (origin && !LOCAL_ORIGINS.includes(origin)) {
      response.status(403).json({ error: 'Santa does not accept requests from that page.' });
      return;
    }
    next();
  });

  app.get('/api/v1/health', (_request, response) => { response.json({ service: 'santas-elfs', status: 'ok' }); });

  app.get('/api/v1/workshop', (_request, response) => { response.json(santa.view()); });

  // A live feed of Santa's log for the workshop screen.
  app.get('/api/v1/events', (request, response) => {
    response.setHeader('Content-Type', 'text/event-stream');
    response.setHeader('Connection', 'keep-alive');
    response.flushHeaders();
    const stop = santa.subscribe(event => { response.write(`data: ${JSON.stringify(event)}\n\n`); });
    const ping = setInterval(() => response.write(': ping\n\n'), 15_000);
    request.on('close', () => { clearInterval(ping); stop(); });
  });

  // Starts the whole demo and answers at once; the screen follows the feed.
  // Clears the board without starting a run, so a recording opens on a clean workshop.
  app.post('/api/v1/reset', (_request, response) => {
    santa.reset();
    response.json(santa.view());
  });

  app.post('/api/v1/demo', (_request, response) => {
    santa.reset();
    void santa.runAll().catch(error => console.error('Demo run stopped:', error));
    response.status(202).json({ started: true });
  });

  app.post('/api/v1/tasks', (request, response) => {
    const { elfId, title } = (request.body ?? {}) as { elfId?: unknown; title?: unknown };
    if (typeof elfId !== 'string' || typeof title !== 'string') throw new ApiError(400, 'Send an elf and a task.');
    const task = santa.addTask(elfId, title);
    void santa.runTask(task.id).catch(error => console.error('Typed task stopped:', error));
    response.status(202).json(task);
  });

  // Someone's own agent joins as a new elf and starts its mission.
  app.post('/api/v1/agents', async (request, response) => {
    const { name, agent, team } = (request.body ?? {}) as { name?: unknown; agent?: unknown; team?: unknown };
    if (typeof name !== 'string' || typeof agent !== 'string' || typeof team !== 'string') throw new ApiError(400, 'Send a name, what powers the agent, and a team.');
    const joined = await santa.addAgent(name, agent, team);
    void santa.runTask(joined.task.id).catch(error => console.error('Mission stopped:', error));
    response.status(202).json(joined);
  });

  app.post('/api/v1/tasks/:taskId/run', (request, response) => {
    void santa.runTask(request.params.taskId).catch(error => console.error('Task stopped:', error));
    response.status(202).json({ started: true });
  });

  app.post('/api/v1/borrows/:borrowId/:decision', async (request, response) => {
    const { borrowId, decision } = request.params;
    if (decision !== 'approve' && decision !== 'deny') throw new ApiError(404, 'Endpoint not found.');
    await santa.decide(borrowId, decision === 'approve');
    response.json(santa.view());
  });

  app.use((_request, response) => { response.status(404).json({ error: 'Endpoint not found.' }); });
  app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    const status = error instanceof ApiError ? error.status : error instanceof SyntaxError ? 400 : 500;
    response.status(status).json({ error: error instanceof ApiError ? error.message : status === 400 ? 'Invalid JSON request.' : 'Something went wrong in the workshop.' });
  });
  return app;
}
