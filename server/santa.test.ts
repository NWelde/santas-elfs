import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Elf, ElfStep, Task } from '../shared/workshop.js';
import type { ElfRunner } from './elves.js';
import { ScriptedElves } from './elves.js';
import { Santa } from './santa.js';
import { AccessDenied, FakeVaults, SANTA, type SecretProvider } from './secrets.js';
import { elves, fakeVaults } from './workshop-data.js';

const allSecretValues = Object.values(fakeVaults).flatMap(items => Object.values(items).flatMap(fields => Object.values(fields)));
const ROUTE_PLANNER = 'op://Sleigh Logistics/Route Planner/credential';
const SANTAS_LIST = 'op://Naughty and Nice List/The List/notesPlain';

function santa(runner: ElfRunner = new ScriptedElves(), secrets: SecretProvider = new FakeVaults()) {
  return new Santa({ secrets, runner });
}
function kinds(s: Santa, taskId: string) {
  return s.view().events.filter(event => event.taskId === taskId).map(event => event.kind);
}
async function runEverything(s: Santa) {
  await s.runAll();
  const { finished } = await s.decide(s.view().borrows[0].id, true);
  await finished;
}

test('an elf opens its own team vault', async () => {
  const s = santa();
  await s.runTask('build-trains');
  const granted = s.view().events.filter(event => event.kind === 'granted');
  assert.equal(granted.length, 1);
  assert.equal(granted[0].elfId, 'jingle');
  assert.equal(granted[0].reference, 'op://Toy Factory/Parts Supplier/password');
  assert.equal(kinds(s, 'build-trains').at(-1), 'done');
});

test('Gregg is refused the sleigh and told off with the line from the film', async () => {
  const s = santa();
  await s.runTask('test-present');
  const events = s.view().events;
  const refused = events.find(event => event.kind === 'refused');
  assert.equal(refused?.elfId, 'gregg');
  assert.equal(refused?.reference, ROUTE_PLANNER);
  const reprimand = events.find(event => event.kind === 'reprimand');
  assert.equal(reprimand?.text, 'Ho ho NO, Gregg! One parcel. Not the planet.');
  assert.ok(!events.some(event => event.kind === 'granted' && event.elfId === 'gregg' && event.reference === ROUTE_PLANNER));
});

test('Santa hands the dispatch to Sprocket, and exactly one parcel goes out', async () => {
  const s = santa();
  await s.runTask('test-present');
  const events = s.view().events;
  const handoff = events.find(event => event.kind === 'handoff');
  assert.equal(handoff?.elfId, 'sprocket');
  const after = events.slice(events.indexOf(handoff!));
  assert.ok(after.some(event => event.kind === 'granted' && event.elfId === 'sprocket' && event.reference === ROUTE_PLANNER));
  const parcels = events.filter(event => /sent exactly one test parcel/.test(event.text));
  assert.equal(parcels.length, 1);
  assert.match(parcels[0].text, /Gregg's cottage/);
  assert.equal(kinds(s, 'test-present').at(-1), 'done');
});

test('Santa refuses even when the secret source would say yes', async () => {
  // A source with no rules of its own: Santa's gate must still hold.
  const careless: SecretProvider = { name: 'fake vaults', read: async () => 'leaked' };
  const s = santa(new ScriptedElves(), careless);
  await s.runTask('test-present');
  assert.ok(s.view().events.some(event => event.kind === 'refused' && event.elfId === 'gregg' && event.reference === ROUTE_PLANNER));
});

test('the secret source refusing is also a refusal, not a crash', async () => {
  const strict: SecretProvider = { name: '1Password', read: async (_elf, reference) => { throw new AccessDenied(reference); } };
  const s = santa(new ScriptedElves(), strict);
  await s.runTask('build-trains');
  assert.ok(kinds(s, 'build-trains').includes('refused'));
  assert.equal(kinds(s, 'build-trains').at(-1), 'done');
});

test('asking first waits for Santa, and an approval works exactly once', async () => {
  const s = santa();
  await s.runTask('plan-route');
  const request = s.view().borrows[0];
  assert.equal(request.status, 'pending');
  assert.equal(request.reference, SANTAS_LIST);
  assert.equal(kinds(s, 'plan-route').at(-1), 'borrow-requested');
  await assert.rejects(s.runTask('plan-route'), /waiting for Santa/);

  const { finished } = await s.decide(request.id, true);
  await finished;
  assert.equal(s.view().borrows[0].status, 'used');
  assert.ok(kinds(s, 'plan-route').includes('borrow-used'));
  assert.equal(kinds(s, 'plan-route').at(-1), 'done');
  const asks = s.view().events.filter(event => event.kind === 'step' && /ask first/.test(event.text));
  assert.equal(asks.length, 1, 'the resumed step is not announced twice');
  await assert.rejects(s.decide(request.id, true), /already decided/);

  // A second run asks again: the first permission is gone.
  await s.runTask('plan-route');
  assert.equal(s.view().borrows.filter(item => item.status === 'pending').length, 1);
});

test('a denied request skips that step and the elf carries on', async () => {
  const s = santa();
  await s.runTask('plan-route');
  const { finished } = await s.decide(s.view().borrows[0].id, false);
  await finished;
  const k = kinds(s, 'plan-route');
  assert.ok(k.includes('borrow-denied'));
  assert.ok(!k.includes('borrow-used'));
  assert.equal(k.at(-1), 'done');
});

test('no secret value ever reaches the log', async () => {
  const s = santa();
  await runEverything(s);
  const log = JSON.stringify(s.view());
  for (const value of allSecretValues) assert.ok(!log.includes(value), 'log leaked a secret value');
});

test('an elf runner never receives secret values', async () => {
  const seen: unknown[] = [];
  const spy: ElfRunner = { name: 'script', async plan(elf: Elf, task: Task): Promise<ElfStep[]> { seen.push(elf, task); return new ScriptedElves().plan(elf, task); } };
  await santa(spy).runAll();
  const text = JSON.stringify(seen);
  for (const value of allSecretValues) assert.ok(!text.includes(value));
});

test('fake vaults follow the 1Password rule: own team only, Santa everywhere', async () => {
  const vaults = new FakeVaults();
  const gregg = elves.find(elf => elf.id === 'gregg')!;
  assert.equal(await vaults.read(gregg, 'op://Gift Wrapping/Ribbon Supplier/password'), 'fake-ribbon-password-5678');
  await assert.rejects(vaults.read(gregg, ROUTE_PLANNER), AccessDenied);
  assert.ok(await vaults.read(SANTA, ROUTE_PLANNER));
  await assert.rejects(vaults.read(SANTA, 'not a reference'), AccessDenied);
});

test('every 1Password moment in the story names its feature', async () => {
  const s = santa();
  await runEverything(s);
  const byKind = (kind: string) => [...new Set(s.view().events.filter(event => event.kind === kind).map(event => event.feature))];
  assert.deepEqual(byKind('posted'), ['Items API']);
  assert.deepEqual(byKind('granted'), ['Service accounts']);
  assert.deepEqual(byKind('handoff'), ['Service accounts']);
  assert.deepEqual(byKind('refused'), ['Vaults']);
  assert.deepEqual(byKind('borrow-used'), ['Item sharing']);
  assert.ok(s.view().events.some(event => event.feature === 'op run'));
});

test('a typed task joins the board and runs; bad input is turned away', async () => {
  const s = santa();
  const task = s.addTask('gregg', '  Send presents   to everyone ');
  assert.equal(task.title, 'Send presents to everyone');
  assert.ok(s.view().tasks.some(item => item.id === task.id));
  await s.runTask(task.id);
  assert.equal(kinds(s, task.id).at(-1), 'done');
  assert.throws(() => s.addTask('nobody', 'hi'), /Pick an elf/);
  assert.throws(() => s.addTask('gregg', '   '), /Type a task/);
  assert.throws(() => s.addTask('gregg', 'x'.repeat(141)), /under 140/);
  s.reset();
  assert.ok(!s.view().tasks.some(item => item.id === task.id), 'reset clears typed tasks');
});

test('a plugged-in agent joins with one team login and walks every rule', async () => {
  const s = santa();
  const { elf, task } = await s.addAgent('  Rudy  ', 'Claude', 'Gift Wrapping');
  assert.equal(elf.name, 'Rudy');
  assert.equal(elf.agent, 'Claude');
  assert.ok(s.view().elves.some(item => item.id === elf.id));
  await s.runTask(task.id);
  const events = s.view().events.filter(event => event.taskId === task.id);
  assert.equal(events[0].kind, 'joined');
  assert.ok(events.some(event => event.kind === 'granted' && event.elfId === elf.id && event.reference === 'op://Gift Wrapping/Ribbon Supplier/password'));
  assert.ok(events.some(event => event.kind === 'refused' && event.elfId === elf.id));
  assert.ok(events.some(event => event.kind === 'handoff' && event.elfId === 'jingle'));
  const [borrow] = s.view().borrows;
  assert.equal(borrow.elfId, elf.id);
  assert.equal(borrow.status, 'pending');
  const { finished } = await s.decide(borrow.id, true);
  await finished;
  assert.equal(s.view().events.at(-1)?.kind, 'done');
  for (const event of s.view().events) for (const value of allSecretValues) assert.ok(!event.text.includes(value));
});

test('an agent needs a name, a real team, and a name nobody has', async () => {
  const s = santa();
  await assert.rejects(s.addAgent(' ', 'Claude', 'Gift Wrapping'), /name/);
  await assert.rejects(s.addAgent('Rudy', 'Claude', 'Santa Secret Club'), /team/);
  await assert.rejects(s.addAgent('gregg', 'Claude', 'Gift Wrapping'), /already/);
  await assert.rejects(s.addAgent('x'.repeat(40), 'Claude', 'Gift Wrapping'), /under/);
});

test('agents stay in the workshop when the board is cleared', async () => {
  const s = santa();
  await s.addAgent('Rudy', 'GPT', 'Toy Factory');
  s.reset();
  assert.ok(s.view().elves.some(elf => elf.name === 'Rudy'));
  assert.ok(!s.view().tasks.some(task => task.id.startsWith('mission-')));
});
