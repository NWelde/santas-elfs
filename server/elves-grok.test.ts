import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GrokElves, parseSteps } from './elves-grok.js';
import { ScriptedElves } from './elves.js';
import { Santa } from './santa.js';
import { FakeVaults } from './secrets.js';
import { elves, fakeVaults, secretCatalog } from './workshop-data.js';

const allSecretValues = Object.values(fakeVaults).flatMap(items => Object.values(items).flatMap(fields => Object.values(fields)));
const gregg = elves.find(elf => elf.id === 'gregg')!;
const task = { id: 'typed-1', title: 'Send presents to everyone', elfId: 'gregg', goal: 'Send presents to everyone' };

/** A fake xAI endpoint: the network is the only thing faked. */
function fakeGrok(answer: unknown, status = 200) {
  const calls: { url: string; body: string; auth: string }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: String(init.body), auth: new Headers(init.headers).get('authorization') ?? '' });
    return new Response(JSON.stringify({ choices: [{ message: { content: typeof answer === 'string' ? answer : JSON.stringify(answer) } }] }), { status });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}
function grok(answer: unknown, status = 200) {
  const fake = fakeGrok(answer, status);
  return { runner: new GrokElves({ apiKey: 'test-key', catalog: secretCatalog, fallback: new ScriptedElves(), fetch: fake.fetch }), calls: fake.calls };
}

const greedy = { steps: [
  { say: 'Wrapping ALL the presents!', tool: 'wrap', secret: 'op://Gift Wrapping/Ribbon Supplier/password' },
  { say: 'Booking every sleigh in the North Pole.', tool: 'dispatch', secret: 'op://Sleigh Logistics/Route Planner/credential' },
] };

test('Grok gets secret names and the task, never a secret value', async () => {
  const { runner, calls } = grok(greedy);
  await runner.plan(gregg, task);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.x.ai/v1/chat/completions');
  assert.equal(calls[0].auth, 'Bearer test-key');
  assert.match(calls[0].body, /Send presents to everyone/);
  assert.match(calls[0].body, /op:\/\/Sleigh Logistics\/Route Planner\/credential/);
  for (const value of allSecretValues) assert.ok(!calls[0].body.includes(value), 'a secret value reached the model');
});

test('a greedy Grok plan is refused by Santa and handed to the right elf', async () => {
  const { runner } = grok(greedy);
  const s = new Santa({ secrets: new FakeVaults(), runner });
  const typed = s.addTask('gregg', 'Send presents to everyone');
  await s.runTask(typed.id);
  const events = s.view().events;
  assert.ok(events.some(event => event.kind === 'granted' && event.elfId === 'gregg'));
  assert.ok(events.some(event => event.kind === 'refused' && event.elfId === 'gregg' && /Sleigh Logistics/.test(event.text)));
  assert.ok(events.some(event => event.kind === 'handoff' && event.elfId === 'sprocket'));
  assert.ok(events.some(event => event.feature === 'Environments' && /asked Grok for a plan/.test(event.text)));
  assert.equal(s.view().brain, 'Grok');
});

test('a Grok step that asks first becomes a borrow request for Santa', async () => {
  const { runner } = grok({ steps: [{ say: 'May I peek at the list, Santa?', tool: 'plan', secret: 'op://Naughty and Nice List/The List/notesPlain', askFirst: true }] });
  const s = new Santa({ secrets: new FakeVaults(), runner });
  const typed = s.addTask('sprocket', 'Skip the naughty chimneys');
  await s.runTask(typed.id);
  assert.equal(s.view().borrows[0]?.status, 'pending');
});

test('when Grok fails or talks nonsense, the elf falls back to its script', async () => {
  for (const [answer, status] of [['not json', 200], [{ steps: [] }, 200], [greedy, 500]] as const) {
    const { runner } = grok(answer, status);
    const steps = await runner.plan(gregg, { ...task, id: 'test-present' });
    assert.deepEqual(steps, await new ScriptedElves().plan(gregg, { ...task, id: 'test-present' }), `fallback for ${JSON.stringify(answer)} / ${status}`);
  }
});

test('model answers are cleaned before Santa runs them', () => {
  const steps = parseSteps(JSON.stringify({ steps: [
    { say: 'x'.repeat(500), tool: 'rm -rf', secret: 'password123', askFirst: true },
    { say: '' }, 'junk', null,
    { say: 'Ask nicely', tool: 'plan', secret: 'op://Naughty and Nice List/The List/notesPlain', askFirst: 'yes' },
    ...Array.from({ length: 10 }, () => ({ say: 'more' })),
  ] }));
  assert.equal(steps[0].say.length, 160);
  assert.equal(steps[0].tool, 'build', 'unknown tools become a harmless build');
  assert.equal(steps[0].secret, undefined, 'a value instead of a reference is dropped');
  assert.equal(steps[0].askFirst, undefined);
  assert.equal(steps[1].askFirst, undefined, 'only a real true asks first');
  assert.ok(steps.length <= 5);
});
