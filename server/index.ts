import { createApp } from './app.js';
import { ScriptedElves } from './elves.js';
import { Santa } from './santa.js';
import { FakeVaults } from './secrets.js';

// Fake vaults until the 1Password provider (#7) lands. A missing token must
// switch a capability off, never stop the workshop from starting.
const santa = new Santa({
  secrets: new FakeVaults(),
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
