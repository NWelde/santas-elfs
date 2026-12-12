import { createApp } from './app.js';
import { ScriptedElves, type ElfRunner } from './elves.js';
import { GrokElves } from './elves-grok.js';
import { Santa } from './santa.js';
import { FakeVaults } from './secrets.js';
import { secretCatalog } from './workshop-data.js';

// The elves think with Grok when its key is set, normally by
// `op run --environment <id> -- npm run dev`, which loads it from a
// 1Password Environment. No key: the elves follow their script.
function chooseRunner(): ElfRunner {
  const script = new ScriptedElves();
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return script;
  return new GrokElves({ apiKey, catalog: secretCatalog, fallback: script, model: process.env.XAI_MODEL || undefined });
}

// Fake vaults until the 1Password provider (#7) lands. A missing token must
// switch a capability off, never stop the workshop from starting.
const santa = new Santa({
  secrets: new FakeVaults(),
  runner: chooseRunner(),
  pauseMs: Number(process.env.SANTA_PAUSE_MS ?? 1200),
  logFile: '.santa/events.jsonl',
});

const server = createApp(santa).listen(3001, '127.0.0.1', () => {
  console.log(`Santa is coordinating at http://127.0.0.1:3001 (secrets: ${santa.view().secretSource}, elves: ${santa.view().brain})`);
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
