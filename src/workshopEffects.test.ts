import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ScriptedElves } from '../server/elves.js';
import { Santa } from '../server/santa.js';
import { FakeVaults } from '../server/secrets.js';
import { scores, soundFor } from './workshopEffects.js';

test('each demo cues the three sounds once and counts only completed borrows', async () => {
  const santa = new Santa({ runner: new ScriptedElves(), secrets: new FakeVaults() });
  for (const approve of [true, false]) {
    santa.reset();
    const { elves } = santa.view();
    assert.ok(scores(elves, santa.view().events).every(row => !row.borrows && !row.refusals));
    await santa.runAll();
    const pending = santa.view();
    assert.ok(scores(elves, pending.events).every(row => !row.borrows));
    const { finished } = await santa.decide(pending.borrows[0].id, approve);
    await finished;
    const { events } = santa.view();
    assert.deepEqual(events.map(soundFor).filter(Boolean), ['sleigh', 'santa', 'parcel']);
    const rows = scores(elves, events);
    assert.equal(rows[0].elf.name, 'Gregg');
    assert.equal(rows[0].refusals, 1);
    assert.equal(rows.find(row => row.elf.name === 'Sprocket')?.borrows, approve ? 1 : 0);
  }
});
