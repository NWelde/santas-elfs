import { ScriptedElves } from '../server/elves';
import { Santa } from '../server/santa';
import { FakeVaults } from '../server/secrets';

/** The same Santa as the server, running in the page with the fake vaults. */
export function createSanta() {
  return new Santa({ secrets: new FakeVaults(), runner: new ScriptedElves(), pauseMs: 1200 });
}
