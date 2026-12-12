import type { Elf, WorkshopEvent } from '../shared/workshop';

export function scores(elves: Elf[], events: WorkshopEvent[]) {
  const rows = elves.map(elf => ({ elf, refusals: 0, borrows: 0 }));
  const byId = new Map(rows.map(row => [row.elf.id, row]));
  for (const event of events) {
    const row = event.elfId && byId.get(event.elfId);
    if (!row) continue;
    if (event.kind === 'refused') row.refusals++;
    if (event.kind === 'borrow-used') row.borrows++;
  }
  return rows.sort((a, b) => b.refusals - a.refusals);
}

export function soundFor(event: WorkshopEvent) {
  // Santa resets the log to 1 for every demo, then posts once per task.
  if (event.kind === 'posted' && event.id === 1) return 'sleigh';
  if (event.kind === 'reprimand') return 'santa';
  // Only the dispatch result confirms delivery. Earlier steps describe intent.
  if (event.kind === 'step' && event.text.includes('sent exactly one test parcel. It landed at')) return 'parcel';
  return null;
}
