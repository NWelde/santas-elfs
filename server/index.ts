import { createApp } from './app.js';
import { ScriptedElves } from './elves.js';
import { OnePasswordVaults } from './onepassword.js';
import { Santa } from './santa.js';
import { FakeVaults } from './secrets.js';
import { elves } from './workshop-data.js';

// Real 1Password when Santa's token is set, fake vaults otherwise. A missing
// token switches 1Password off; it never stops the workshop from starting.
const secrets = OnePasswordVaults.fromEnv(process.env, undefined, elves) ?? new FakeVaults();
if (secrets instanceof OnePasswordVaults) console.log(`1Password logins for: ${secrets.identities.join(', ')}`);

const santa = new Santa({
  secrets,
  runner: new ScriptedElves(),
  pauseMs: Number(process.env.SANTA_PAUSE_MS ?? 1200),
  logFile: '.santa/events.jsonl',
});

const server = createApp(santa).listen(3001, '127.0.0.1', () => {
  console.log(`Santa is coordinating at http://127.0.0.1:3001 (secrets: ${santa.view().secretSource})`);
});

server.on('error', error => {
  console.error('Santa could not start:', error.message);
  process.exit(1);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5_000).unref();
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
