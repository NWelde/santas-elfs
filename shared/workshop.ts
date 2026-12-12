// The shared contract for santas-elfs. Other lanes (1Password in #7, elf
// brains in #8, the screen in #9) build against these types, so change them
// only through a pull request that names the lanes it affects.

/** A workshop team. Its name is also the name of its vault. */
export interface Team { name: string; emoji: string; color: string }

export interface Elf {
  id: string; name: string; team: string; emoji: string;
  /** For an agent someone plugged in: what powers it, such as "Claude". */
  agent?: string;
}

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

/**
 * The 1Password feature each part of the workshop is built on. Every log line
 * names the feature it stands for, so the demo can show where 1Password works.
 */
export type OnePasswordFeature =
  | 'Vaults' | 'Service accounts' | 'Secret references' | 'op run'
  | 'Items API' | 'Item sharing' | 'Environments';

export const ONE_PASSWORD_FEATURES: { feature: OnePasswordFeature; role: string }[] = [
  { feature: 'Vaults', role: 'One vault per workshop team. Santa\'s list has its own.' },
  { feature: 'Service accounts', role: 'Each elf has its own login, allowed into its team\'s vault only.' },
  { feature: 'Secret references', role: 'Elves name secrets as op:// links and never hold the values.' },
  { feature: 'op run', role: 'A secret goes into the tool when it runs, never into the elf\'s model.' },
  { feature: 'Items API', role: 'Santa pins every task to the North Pole board, a vault of its own.' },
  { feature: 'Item sharing', role: 'A borrow is a one-time share that expires within the hour.' },
  { feature: 'Environments', role: 'Each elf\'s model key lives in a 1Password Environment.' },
];

export type EventKind =
  | 'posted' | 'assigned' | 'step' | 'granted' | 'refused' | 'reprimand' | 'handoff'
  | 'borrow-requested' | 'borrow-approved' | 'borrow-denied' | 'borrow-used'
  | 'joined' | 'done' | 'failed';

/** One line of Santa's log. It never contains a secret value. */
export interface WorkshopEvent {
  id: number; at: string; kind: EventKind;
  elfId: string | null; taskId: string | null;
  text: string; reference?: string; borrowId?: string;
  /** The 1Password feature this moment relies on. */
  feature?: OnePasswordFeature;
}

export interface WorkshopView {
  teams: Team[]; elves: Elf[]; tasks: Task[];
  borrows: Borrow[]; events: WorkshopEvent[];
  secretSource: 'fake vaults' | '1Password';
  /** What plans the elves' steps: the fixed script, or a model such as Grok. */
  brain: string;
}

/** The longest task someone can type into the task box. */
export const MAX_TASK_TITLE = 140;

/** The longest name for an agent, or for what powers it. */
export const MAX_AGENT_NAME = 32;

/** Splits `op://vault/item/field` into its parts, or returns null. */
export function parseReference(reference: string) {
  const match = /^op:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(reference.trim());
  return match ? { vault: match[1], item: match[2], field: match[3] } : null;
}
