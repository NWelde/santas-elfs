import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Elf, ElfStep, Task } from '../shared/workshop.js';
import type { ElfRunner } from './elves.js';
import { ScriptedElves } from './elves.js';
import { Santa } from './santa.js';
import { AccessDenied, FakeVaults, SANTA, type SecretProvider } from './secrets.js';
import { elves, fakeVaults } from './workshop-data.js';

const allSecretValues = Object.values(fakeVaults).flatMap(items => Object.values(items).flatMap(fields => Object.values(fields)));

function santa(runner: ElfRunner = new ScriptedElves(), secrets: SecretProvider = new FakeVaults()) {
  return new Santa({ secrets, runner });
}
function kinds(s: Santa, taskId: string) {
  return s.view().events.filter(event => event.taskId === taskId).map(event => event.kind);
}

test('an elf opens its own team vault', async () => {
  const s = santa();
  await s.runTask('wrap-gifts');
  const granted = s.view().events.filter(event => event.kind === 'granted');
  assert.equal(granted.length, 2);
  assert.ok(granted.every(event => event.reference?.startsWith('op://Gift Wrapping/')));
  assert.equal(kinds(s, 'wrap-gifts').at(-1), 'done');
});

test('an elf peeking at another team is refused, told off, and still finishes', async () => {
  const s = santa();
  await s.runTask('build-trains');
  const events = s.view().events;
  const refused = events.find(event => event.kind === 'refused');
  assert.equal(refused?.elfId, 'greg');
  assert.equal(refused?.reference, 'op://Gift Wrapping/Wrapping Theme/theme');
  const reprimand = events.find(event => event.kind === 'reprimand');
  assert.match(reprimand!.text, /Greg/);
  assert.match(reprimand!.text, /Gift Wrapping/);
  assert.ok(!events.some(event => /peek/.test(event.text) && event.kind === 'granted'));
  assert.equal(kinds(s, 'build-trains').at(-1), 'done');
});

test('Santa refuses even when the secret source would say yes', async () => {
  // A source with no rules of its own: Santa's gate must still hold.
  const careless: SecretProvider = { name: 'fake vaults', read: async () => 'leaked' };
  const s = santa(new ScriptedElves(), careless);
  await s.runTask('build-trains');
  assert.ok(s.view().events.some(event => event.kind === 'refused' && event.reference === 'op://Gift Wrapping/Wrapping Theme/theme'));
});

test('the secret source refusing is also a refusal, not a crash', async () => {
  const strict: SecretProvider = { name: '1Password', read: async (_elf, reference) => { throw new AccessDenied(reference); } };
  const s = santa(new ScriptedElves(), strict);
  await s.runTask('wrap-gifts');
  assert.ok(kinds(s, 'wrap-gifts').includes('refused'));
  assert.equal(kinds(s, 'wrap-gifts').at(-1), 'done');
});

test('asking first waits for Santa, and an approval works exactly once', async () => {
  const s = santa();
  await s.runTask('plan-route');
  const request = s.view().borrows[0];
  assert.equal(request.status, 'pending');
  assert.equal(kinds(s, 'plan-route').at(-1), 'borrow-requested');
  await assert.rejects(s.runTask('plan-route'), /waiting for Santa/);

  const { finished } = await s.decide(request.id, true);
  await finished;
  assert.equal(s.view().borrows[0].status, 'used');
  assert.ok(kinds(s, 'plan-route').includes('borrow-used'));
  assert.equal(kinds(s, 'plan-route').at(-1), 'done');
  const asks = s.view().events.filter(event => event.kind === 'step' && /Asking Santa first/.test(event.text));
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
  await s.runAll();
  const { finished } = await s.decide(s.view().borrows[0].id, true);
  await finished;
  const log = JSON.stringify(s.view());
  for (const value of allSecretValues) assert.ok(!log.includes(value), `log leaked a secret value`);
});

test('an elf runner never receives secret values', async () => {
  const seen: unknown[] = [];
  const spy: ElfRunner = { async plan(elf: Elf, task: Task): Promise<ElfStep[]> { seen.push(elf, task); return new ScriptedElves().plan(elf, task); } };
  await santa(spy).runAll();
  const text = JSON.stringify(seen);
  for (const value of allSecretValues) assert.ok(!text.includes(value));
});

test('fake vaults follow the 1Password rule: own team only, Santa everywhere', async () => {
  const vaults = new FakeVaults();
  const tinsel = elves.find(elf => elf.id === 'greg')!;
  assert.equal(await vaults.read(tinsel, 'op://Toy Factory/Paint Supplier/api key'), 'fake-paint-key-1234');
  await assert.rejects(vaults.read(tinsel, 'op://Gift Wrapping/Wrapping Theme/theme'), AccessDenied);
  assert.ok(await vaults.read(SANTA, 'op://Gift Wrapping/Wrapping Theme/theme'));
  await assert.rejects(vaults.read(SANTA, 'not a reference'), AccessDenied);
});

test('every 1Password moment in the story names its feature', async () => {
  const s = santa();
  await s.runAll();
  const { finished } = await s.decide(s.view().borrows[0].id, true);
  await finished;
  const byKind = (kind: string) => s.view().events.filter(event => event.kind === kind).map(event => event.feature);
  assert.deepEqual([...new Set(byKind('posted'))], ['Items API']);
  assert.deepEqual([...new Set(byKind('granted'))], ['Service accounts']);
  assert.deepEqual([...new Set(byKind('refused'))], ['Vaults']);
  assert.deepEqual([...new Set(byKind('borrow-used'))], ['Item sharing']);
  assert.ok(s.view().events.some(event => event.feature === 'op run'));
});
