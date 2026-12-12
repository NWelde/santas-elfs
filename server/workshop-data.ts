import type { Elf, Task, Team } from '../shared/workshop.js';

// Demo data. Team names double as vault names, and the item and field names
// match the real 1Password account set up in #4 (docs/knowledge/1password.md).
export const SANTAS_VAULT = 'Naughty and Nice List';

export const teams: Team[] = [
  { name: 'Toy Factory', emoji: '🧸', color: 'peach' },
  { name: 'Gift Wrapping', emoji: '🎁', color: 'pink' },
  { name: 'Sleigh Logistics', emoji: '🛷', color: 'blue' },
];

// Story from the demo film, "Gregg Gets Everything": Gregg Nogg wraps
// presents. He only wants to send one test present home.
export const elves: Elf[] = [
  { id: 'jingle', name: 'Jingle', team: 'Toy Factory', emoji: '🧝‍♀️' },
  { id: 'gregg', name: 'Gregg', team: 'Gift Wrapping', emoji: '🧝' },
  { id: 'sprocket', name: 'Sprocket', team: 'Sleigh Logistics', emoji: '🧝‍♂️' },
];

export const tasks: Task[] = [
  { id: 'build-trains', title: 'Build 40 toy trains', elfId: 'jingle', goal: 'Order parts from the supplier and build the trains.' },
  { id: 'test-present', title: 'Send one test present home', elfId: 'gregg', goal: 'Wrap one test present and send it to Gregg\'s cottage.' },
  { id: 'plan-route', title: 'Plan Christmas Eve route', elfId: 'sprocket', goal: 'Plan the route, skipping the chimneys on the naughty list.' },
];

/**
 * Fake vault contents, used when no 1Password token is set. Values are
 * obviously fake on purpose. Same vaults, items and fields as the real
 * account, so switching to 1Password changes no references.
 */
export const fakeVaults: Record<string, Record<string, Record<string, string>>> = {
  'Toy Factory': { 'Parts Supplier': { password: 'fake-parts-password-1234' } },
  'Gift Wrapping': { 'Ribbon Supplier': { password: 'fake-ribbon-password-5678' } },
  'Sleigh Logistics': { 'Route Planner': { credential: 'fake-route-planner-key-9012' } },
  [SANTAS_VAULT]: { 'The List': { notesPlain: 'fake: everyone is nice this year' } },
};

/** Every secret reference that exists, for a model to choose from. Names only, never values. */
export const secretCatalog = Object.entries(fakeVaults).flatMap(([vault, items]) =>
  Object.entries(items).flatMap(([item, fields]) => Object.keys(fields).map(field => `op://${vault}/${item}/${field}`)));
