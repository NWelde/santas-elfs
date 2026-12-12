// The shared contract for santas-elfs. Other lanes (1Password in #7, elf
// brains in #8, the screen in #9) build against these types, so change them
// only through a pull request that names the lanes it affects.

/** A workshop team. Its name is also the name of its vault. */
export interface Team { name: string; emoji: string; color: string }

export interface Elf { id: string; name: string; team: string; emoji: string }

export interface Task { id: string; title: string; elfId: string; goal: string }

/**
 * One thing an elf wants to do. `secret` is a reference such as
 * `op://Gift Wrapping/Ribbon Supplier/api key`, never a value: the model that
 * plans the steps must not see secrets.
 */
export interface ElfStep {
  say: string; tool?: string; secret?: string;
  /** The elf knows the secret is another team's and asks Santa instead of reaching for it. */
  askFirst?: boolean;
}

export type BorrowStatus = 'pending' | 'approved' | 'denied' | 'used';

/** An elf asking Santa for one use of a secret outside its own team. */
export interface Borrow {
  id: string; elfId: string; taskId: string; reference: string; reason: string;
  status: BorrowStatus; createdAt: string; decidedAt: string | null;
}

export type EventKind =
  | 'assigned' | 'step' | 'granted' | 'refused' | 'reprimand'
  | 'borrow-requested' | 'borrow-approved' | 'borrow-denied' | 'borrow-used'
  | 'done' | 'failed';

/** One line of Santa's log. It never contains a secret value. */
export interface WorkshopEvent {
  id: number; at: string; kind: EventKind;
  elfId: string | null; taskId: string | null;
  text: string; reference?: string; borrowId?: string;
}

export interface WorkshopView {
  teams: Team[]; elves: Elf[]; tasks: Task[];
  borrows: Borrow[]; events: WorkshopEvent[];
  secretSource: 'fake vaults' | '1Password';
}

/** Splits `op://vault/item/field` into its parts, or returns null. */
export function parseReference(reference: string) {
  const match = /^op:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(reference.trim());
  return match ? { vault: match[1], item: match[2], field: match[3] } : null;
}
