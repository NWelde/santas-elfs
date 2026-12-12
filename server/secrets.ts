import type { Elf } from '../shared/workshop.js';
import { parseReference } from '../shared/workshop.js';
import { SANTAS_VAULT, fakeVaults } from './workshop-data.js';

/** Santa's own identity. His login can open every vault. */
export const SANTA: Elf = { id: 'santa', name: 'Santa', team: SANTAS_VAULT, emoji: '🎅' };

/** Thrown when the secret source refuses a read. Santa turns it into a telling-off. */
export class AccessDenied extends Error {
  constructor(public reference: string, message = `Not allowed to read ${reference}`) { super(message); }
}

/**
 * Where secrets come from. The fake vaults below are one source; 1Password,
 * with one service account per elf, is the other (#7). Either way the source
 * itself refuses, so a bug in Santa's rules cannot leak a secret.
 */
export interface SecretProvider {
  readonly name: 'fake vaults' | '1Password';
  /** Returns the value, or throws AccessDenied when this identity may not read it. */
  read(identity: Elf, reference: string): Promise<string>;
}

/** Mirrors 1Password's rule for the demo: an elf opens only its team's vault. */
export class FakeVaults implements SecretProvider {
  readonly name = 'fake vaults' as const;
  async read(identity: Elf, reference: string) {
    const parts = parseReference(reference);
    if (!parts) throw new AccessDenied(reference, `Not a secret reference: ${reference}`);
    if (identity.id !== SANTA.id && identity.team !== parts.vault) throw new AccessDenied(reference);
    const value = fakeVaults[parts.vault]?.[parts.item]?.[parts.field];
    if (value === undefined) throw new AccessDenied(reference, `No such secret: ${reference}`);
    return value;
  }
}
