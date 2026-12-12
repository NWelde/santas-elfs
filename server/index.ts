import { appendFile, mkdir } from 'node:fs/promises';
import { createApp } from './app.js';
import { ScriptedElves, type ElfRunner } from './elves.js';
import { GrokElves } from './elves-grok.js';
import { OnePasswordVaults } from './onepassword.js';
import { Santa } from './santa.js';
import { FakeVaults } from './secrets.js';
import { elves, secretCatalog } from './workshop-data.js';

// Real 1Password when Santa's token is set, fake vaults otherwise. A missing
// token switches 1Password off; it never stops the workshop from starting.
const secrets = OnePasswordVaults.fromEnv(process.env, undefined, elves) ?? new FakeVaults();
if (secrets instanceof OnePasswordVaults) console.log(`1Password logins for: ${secrets.identities.join(', ')}`);

// The elves think with Grok when its key is set, normally by
// `op run --environment <id> -- npm run dev`, which loads it from a
// 1Password Environment. No key: the elves follow their script.
function chooseRunner(): ElfRunner {
  const script = new ScriptedElves();
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return script;
  return new GrokElves({ apiKey, catalog: secretCatalog, fallback: script, model: process.env.XAI_MODEL || undefined });
}

const santa = new Santa({
  secrets,
  runner: chooseRunner(),
  pauseMs: Number(process.env.SANTA_PAUSE_MS ?? 1200),
  record: async event => {
    await mkdir('.santa', { recursive: true });
    await appendFile('.santa/events.jsonl', JSON.stringify(event) + '\n');
  },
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
