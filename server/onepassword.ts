import { createClient } from '@1password/sdk';
import type { Elf } from '../shared/workshop.js';
import { parseReference } from '../shared/workshop.js';
import { AccessDenied, SANTA, type SecretProvider } from './secrets.js';

/** The one thing this provider needs from 1Password: turn a reference into a value. */
export interface SecretClient {
  resolve(reference: string): Promise<string>;
}

/** Makes a client that acts as one service account. Swapped for a fake in tests. */
export type ClientFactory = (token: string) => Promise<SecretClient>;

export const sdkClientFactory: ClientFactory = async token => {
  const client = await createClient({ auth: token, integrationName: 'santas-elfs', integrationVersion: 'v0.1.0' });
  // Keep the whole client alive, not just `client.secrets`: the SDK closes a
  // client's session once the client object is garbage collected, and later
  // reads then fail with "invalid client id".
  return { resolve: reference => client.secrets.resolve(reference) };
};

/** `gregg` reads its token from `OP_TOKEN_GREGG`, Santa from `OP_TOKEN_SANTA`. */
export function tokenVariable(identity: Elf) {
  return `OP_TOKEN_${identity.id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`;
}

/**
 * Secrets from the real 1Password account (#4). Every elf reads with its own
 * service account, so 1Password itself decides what each elf may open.
 *
 * 1Password does not answer an elf with "access denied". A vault the elf may
 * not open looks to it like a vault that does not exist. So when a read fails,
 * Santa's own login, which opens every vault, checks the same reference. If
 * Santa can read it, the elf was refused. If Santa cannot either, the reference
 * is wrong or 1Password is unreachable, and that is reported as a failure, not
 * as a telling-off.
 */
export class OnePasswordVaults implements SecretProvider {
  readonly name = '1Password' as const;
  private clients = new Map<string, Promise<SecretClient>>();

  constructor(private tokens: Record<string, string>, private factory: ClientFactory = sdkClientFactory) {}

  /** The 1Password provider when Santa's token is set, otherwise null, so the caller keeps the fake vaults. */
  static fromEnv(env: NodeJS.ProcessEnv = process.env, factory?: ClientFactory, identities: Elf[] = []) {
    const tokens: Record<string, string> = {};
    for (const identity of [SANTA, ...identities]) {
      const token = env[tokenVariable(identity)];
      // An unresolved `op://` link means the app was started without `op run`.
      if (token && !token.startsWith('op://')) tokens[identity.id] = token;
    }
    return tokens[SANTA.id] ? new OnePasswordVaults(tokens, factory) : null;
  }

  /** Which identities have a login here. Never the tokens themselves. */
  get identities() { return Object.keys(this.tokens); }

  async read(identity: Elf, reference: string) {
    if (!parseReference(reference)) throw new AccessDenied(reference, `Not a secret reference: ${reference}`);
    const token = this.tokens[identity.id];
    if (!token) throw new AccessDenied(reference, `${identity.name} has no 1Password login`);

    let failure: unknown;
    try {
      return await (await this.client(identity.id, token)).resolve(reference);
    } catch (error) {
      failure = error;
    }

    if (identity.id !== SANTA.id && (await this.santaCanRead(reference))) {
      throw new AccessDenied(reference, `1Password refused ${identity.name}: ${reference}`);
    }
    throw new Error(`1Password could not read ${reference} for ${identity.name}: ${describe(failure)}`);
  }

  private async santaCanRead(reference: string) {
    const token = this.tokens[SANTA.id];
    if (!token) return false;
    try {
      await (await this.client(SANTA.id, token)).resolve(reference);
      return true;
    } catch {
      return false;
    }
  }

  private client(id: string, token: string) {
    let client = this.clients.get(id);
    if (!client) {
      client = this.factory(token);
      // A failed sign-in is not cached, so the next read tries again.
      client.catch(() => this.clients.delete(id));
      this.clients.set(id, client);
    }
    return client;
  }
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
