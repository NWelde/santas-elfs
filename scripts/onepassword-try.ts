// Tries the 1Password provider against the real account, printing outcomes
// only, never values. Run it with the tokens put in place by `op run`:
//   op run --env-file=.env.example -- npx tsx scripts/onepassword-try.ts
import { OnePasswordVaults } from '../server/onepassword.js';
import { AccessDenied, SANTA } from '../server/secrets.js';
import { elves } from '../server/workshop-data.js';

const provider = OnePasswordVaults.fromEnv(process.env, undefined, elves);
if (!provider) {
  console.error('No Santa token found. Start this with `op run --env-file=.env.example -- ...`.');
  process.exit(2);
}
console.log(`1Password logins for: ${provider.identities.join(', ')}`);

const byId = (id: string) => (id === SANTA.id ? SANTA : elves.find(elf => elf.id === id)!);
const tries: [string, string, 'allowed' | 'refused'][] = [
  ['gregg', 'op://Gift Wrapping/Ribbon Supplier/password', 'allowed'],
  ['gregg', 'op://Sleigh Logistics/Route Planner/credential', 'refused'],
  ['sprocket', 'op://Sleigh Logistics/Route Planner/credential', 'allowed'],
  ['jingle', 'op://Naughty and Nice List/The List/notesPlain', 'refused'],
  ['santa', 'op://Naughty and Nice List/The List/notesPlain', 'allowed'],
];

let ok = true;
for (const [id, reference, expected] of tries) {
  const identity = byId(id);
  let outcome: string;
  try {
    const value = await provider.read(identity, reference);
    outcome = `allowed (${value.length} characters)`;
    ok &&= expected === 'allowed';
  } catch (error) {
    outcome = error instanceof AccessDenied ? `refused: ${error.message}` : `FAILED: ${(error as Error).message}`;
    ok &&= expected === 'refused' && error instanceof AccessDenied;
  }
  console.log(`${identity.name} -> ${reference}\n   expected ${expected}, got ${outcome}`);
}
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
