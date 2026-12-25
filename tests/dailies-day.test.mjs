import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_ENTRY, carriedFromLabel, collectOpenTasks, longDate, newItem, notYetOnDay, removeItem, renameItem, shiftDay, toEntry, toggleItem,
} from '../app/dailies/day.ts';

// Run with `npm test` (Node 22.18 or newer, which reads TypeScript on its own). Made-up data only.
process.env.TZ = 'America/Costa_Rica';

const task = (text, completed = false) => ({ id: text, text, completed });

test('a day with no row is empty, and null columns are filled in', () => {
  assert.deepEqual(toEntry(null), EMPTY_ENTRY);
  assert.deepEqual(toEntry({ reflection: null, habits: null, tasks: null, energy: '😊' }), { ...EMPTY_ENTRY, energy: '😊' });
});

test('a loaded day keeps every field, so a save can never drop one', () => {
  const row = { id: 'x', user_id: 'u', reflection: 'r', energy: '😐', observations: 'o', habits: { surf: true }, tasks: [task('a')], written_to_ugmonk: true };
  const { id, user_id, ...fields } = row;
  assert.ok(id && user_id);
  assert.deepEqual(toEntry(row), fields);
});

test('open tasks: the newest appearance decides, from every past day', () => {
  const days = [
    { date: '2026-12-24', tasks: [task('Call'), task('Finished later', true), task('  ')] },
    { date: '2026-12-20', tasks: [task('finished later '), task('call'), task('Old one')] },
    { date: '2026-12-10', tasks: null },
    { date: '2026-12-01', tasks: [task('Done', true)] },
  ];
  assert.deepEqual(collectOpenTasks(days), { tasks: [task('Call'), task('Old one')], from: '2026-12-20' });
  assert.deepEqual(collectOpenTasks([]), { tasks: [], from: '' });
});

test('carried-over tasks already on the day are left out, whatever their case or spacing', () => {
  assert.deepEqual(notYetOnDay([task('Call'), task('Write')], [task(' call ', true)]), [task('Write')]);
});

test('toggling, renaming and removing touch one item and leave the original list alone', () => {
  const items = [task('a'), task('b')];
  assert.deepEqual(toggleItem(items, 'a'), [task('a', true), task('b')]);
  assert.equal(renameItem(items, 'b', 'c')[1].text, 'c');
  assert.deepEqual(removeItem(items, 'a'), [task('b')]);
  assert.deepEqual(items, [task('a'), task('b')]);
});

test('items added in the same moment get different ids', () => {
  const ids = Array.from({ length: 200 }, () => newItem('task', 'x').id);
  assert.equal(new Set(ids).size, ids.length);
});

test('dates', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  assert.equal(longDate('2026-12-25'), 'Friday 12/25/2026');
  assert.equal(longDate(''), '');
  assert.equal(carriedFromLabel('2026-12-24', '2026-12-25'), 'from yesterday');
  assert.equal(carriedFromLabel('2026-12-04', '2026-12-25'), 'since Fri, Dec 4');
  assert.equal(carriedFromLabel('', '2026-12-25'), 'since earlier');
});
