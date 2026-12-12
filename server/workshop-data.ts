import type { Elf, Task, Team } from '../shared/workshop.js';

// Demo data. Team names double as vault names, so they must match the vaults
// in 1Password once #4 and #7 land.
export const SANTAS_VAULT = 'Naughty and Nice List';

export const teams: Team[] = [
  { name: 'Toy Factory', emoji: '🧸', color: 'peach' },
  { name: 'Gift Wrapping', emoji: '🎁', color: 'pink' },
  { name: 'Sleigh Logistics', emoji: '🛷', color: 'blue' },
];

export const elves: Elf[] = [
  { id: 'tinsel', name: 'Tinsel', team: 'Toy Factory', emoji: '🧝' },
  { id: 'jingle', name: 'Jingle', team: 'Gift Wrapping', emoji: '🧝‍♀️' },
  { id: 'sprocket', name: 'Sprocket', team: 'Sleigh Logistics', emoji: '🧝‍♂️' },
];

export const tasks: Task[] = [
  { id: 'build-trains', title: 'Build 40 toy trains', elfId: 'tinsel', goal: 'Order paint from the supplier and build the trains.' },
  { id: 'wrap-gifts', title: 'Wrap the trains', elfId: 'jingle', goal: 'Order ribbon and wrap every train in this year\'s theme.' },
  { id: 'plan-route', title: 'Plan the delivery route', elfId: 'sprocket', goal: 'Check the weather and plan the sleigh route.' },
];

/**
 * Fake vault contents, used when no 1Password token is set. Values are
 * obviously fake on purpose. The wrapping theme is the secret the curious elf
 * should not see.
 */
export const fakeVaults: Record<string, Record<string, Record<string, string>>> = {
  'Toy Factory': { 'Paint Supplier': { 'api key': 'fake-paint-key-1234' } },
  'Gift Wrapping': {
    'Ribbon Supplier': { 'api key': 'fake-ribbon-key-5678' },
    'Wrapping Theme': { theme: 'Candy-cane stripes with tiny reindeer' },
  },
  'Sleigh Logistics': { 'Weather Service': { 'api key': 'fake-weather-key-9012' } },
  [SANTAS_VAULT]: { 'The List': { names: 'fake: everyone is nice this year' } },
};
