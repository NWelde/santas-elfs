import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OnePasswordVaults, tokenVariable, type ClientFactory } from './onepassword.js';
import { AccessDenied, SANTA } from './secrets.js';
import { elves } from './workshop-data.js';

const gregg = elves.find(elf => elf.id === 'gregg')!;
const sprocket = elves.find(elf => elf.id === 'sprocket')!;
const RIBBON = 'op://Gift Wrapping/Ribbon Supplier/password';
const ROUTE_PLANNER = 'op://Sleigh Logistics/Route Planner/credential';
const SANTAS_LIST = 'op://Naughty and Nice List/The List/notesPlain';

const values: Record<string, string> = {
  [RIBBON]: 'fake-ribbon',
  [ROUTE_PLANNER]: 'fake-route',
  [SANTAS_LIST]: 'fake-list',
};

/** Which vaults each fake token opens, the way the real service accounts are set up. */
const access: Record<string, string[]> = {
  'token-santa': ['Gift Wrapping', 'Sleigh Logistics', 'Naughty and Nice List'],
  'token-gregg': ['Gift Wrapping'],
  'token-sprocket': ['Sleigh Logistics'],
};

/**
 * A fake 1Password that behaves like the real one: a vault this token may not
 * open is reported as missing, with the same wording the real account gave.
 */
function fakeOnePassword(options: { offline?: boolean } = {}) {
  const calls: string[] = [];
  const factory: ClientFactory = async token => ({
    async resolve(reference) {
      calls.push(`${token} ${reference}`);
      if (options.offline) throw new Error('network unreachable');
      const vault = reference.slice('op://'.length).split('/')[0];
      if (!access[token]?.includes(vault) || !(reference in values)) {
        throw new Error(`"${vault}" isn't a vault in this account`);
      }
      return values[reference];
    },
  });
  return { factory, calls };
}

function provider(fake = fakeOnePassword()) {
  return new OnePasswordVaults({ santa: 'token-santa', gregg: 'token-gregg', sprocket: 'token-sprocket' }, fake.factory);
}

test('an elf reads its own team secret with its own login', async () => {
  const fake = fakeOnePassword();
  assert.equal(await provider(fake).read(gregg, RIBBON), 'fake-ribbon');
  assert.deepEqual(fake.calls, [`token-gregg ${RIBBON}`]);
});

test('1Password refusing an elf becomes AccessDenied', async () => {
  const fake = fakeOnePassword();
  await assert.rejects(provider(fake).read(gregg, ROUTE_PLANNER), (error: unknown) => {
    assert.ok(error instanceof AccessDenied);
    assert.equal(error.reference, ROUTE_PLANNER);
    assert.match(error.message, /1Password refused Gregg/);
    assert.doesNotMatch(error.message, /fake-route/);
    return true;
  });
  // Gregg asked with his own login; Santa only confirmed the secret exists.
  assert.deepEqual(fake.calls, [`token-gregg ${ROUTE_PLANNER}`, `token-santa ${ROUTE_PLANNER}`]);
});

test('no elf can read the Naughty and Nice List, but Santa can', async () => {
  const p = provider();
  await assert.rejects(p.read(sprocket, SANTAS_LIST), AccessDenied);
  assert.equal(await p.read(SANTA, SANTAS_LIST), 'fake-list');
});

test('a wrong reference is a failure, not a telling-off', async () => {
  const typo = 'op://Gift Wrapping/Ribbon Suplier/password';
  await assert.rejects(provider().read(gregg, typo), (error: unknown) => {
    assert.ok(!(error instanceof AccessDenied));
    assert.match(error instanceof Error ? error.message : '', /could not read/);
    return true;
  });
});

test('1Password being unreachable is a failure, not a telling-off', async () => {
  await assert.rejects(provider(fakeOnePassword({ offline: true })).read(gregg, ROUTE_PLANNER), (error: unknown) => {
    assert.ok(!(error instanceof AccessDenied));
    assert.match(error instanceof Error ? error.message : '', /network unreachable/);
    return true;
  });
});

test('an elf without a token is refused without calling 1Password', async () => {
  const fake = fakeOnePassword();
  const p = new OnePasswordVaults({ santa: 'token-santa' }, fake.factory);
  await assert.rejects(p.read(gregg, RIBBON), /Gregg has no 1Password login/);
  assert.deepEqual(fake.calls, []);
});

test('a broken reference is refused before calling 1Password', async () => {
  const fake = fakeOnePassword();
  await assert.rejects(provider(fake).read(gregg, 'Ribbon Supplier'), AccessDenied);
  assert.deepEqual(fake.calls, []);
});

test('each login is signed in once and reused', async () => {
  let signIns = 0;
  const fake = fakeOnePassword();
  const p = new OnePasswordVaults({ santa: 'token-santa', gregg: 'token-gregg' }, async token => { signIns += 1; return fake.factory(token); });
  await p.read(gregg, RIBBON);
  await p.read(gregg, RIBBON);
  assert.equal(signIns, 1);
});

test('the fake vaults stay on until Santa has a token', () => {
  assert.equal(OnePasswordVaults.fromEnv({}), null);
  assert.equal(OnePasswordVaults.fromEnv({ OP_TOKEN_GREGG: 'token-gregg' }), null);
  // Started without `op run`: the links were never swapped for tokens.
  assert.equal(OnePasswordVaults.fromEnv({ OP_TOKEN_SANTA: 'op://Elf Tokens/Santa/credential' }), null);
  const p = OnePasswordVaults.fromEnv({ OP_TOKEN_SANTA: 'token-santa', OP_TOKEN_GREGG: 'token-gregg' }, fakeOnePassword().factory, elves);
  assert.ok(p);
  assert.equal(p.name, '1Password');
  assert.deepEqual(p.identities, ['santa', 'gregg']);
});

test('token variables follow the elf ids', () => {
  assert.equal(tokenVariable(SANTA), 'OP_TOKEN_SANTA');
  assert.equal(tokenVariable(gregg), 'OP_TOKEN_GREGG');
});
