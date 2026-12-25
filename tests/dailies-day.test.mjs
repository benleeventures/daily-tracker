import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  EMPTY_ENTRY, addItems, applyChanges, carriedFromLabel, collectOpenTasks, longDate, newItem, notYetOnDay, removeItem, renameItem, setItemDone, shiftDay, toEntry,
} from '../app/dailies/day.ts';
import { decodeMeeting, encodeMeeting } from '../app/dailies/share-link.ts';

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

test('list edits touch one item, leave the original alone, and are safe to repeat', () => {
  const items = [task('a'), task('b')];
  assert.deepEqual(setItemDone(items, 'a', true), [task('a', true), task('b')]);
  assert.deepEqual(setItemDone(setItemDone(items, 'a', true), 'a', true), [task('a', true), task('b')]);
  assert.deepEqual(addItems(addItems(items, [task('c')]), [task('c')]), [task('a'), task('b'), task('c')]);
  assert.equal(renameItem(items, 'b', 'c')[1].text, 'c');
  assert.deepEqual(removeItem(items, 'a'), [task('b')]);
  assert.deepEqual(items, [task('a'), task('b')]);
});

test('changes replayed on a newer copy of the day keep what someone else added', () => {
  const changes = [(day) => ({ tasks: setItemDone(day.tasks, 'a', true) }), { observations: 'mine' }];
  const newer = { ...EMPTY_ENTRY, reflection: 'imported', tasks: [task('a'), task('from phone')] };
  assert.deepEqual(applyChanges(newer, changes), {
    ...EMPTY_ENTRY, reflection: 'imported', observations: 'mine', tasks: [task('a', true), task('from phone')],
  });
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

test('the day before and after are right east of Greenwich too', () => {
  const home = process.env.TZ;
  try {
    for (const zone of ['Europe/Madrid', 'Asia/Tokyo', 'Pacific/Auckland']) {
      process.env.TZ = zone;
      assert.equal(shiftDay('2026-12-25', 1), '2026-12-26', zone);
      assert.equal(shiftDay('2026-12-25', -1), '2026-12-24', zone);
    }
  } finally {
    process.env.TZ = home;
  }
});

test('meeting share links survive any text, and old links still open', () => {
  for (const notes of ['plain', 'José “hi” 😊', 'ab?', 'a/b+c\n日本', '']) {
    const meeting = { person: 'Test', notes, granola_link: 'https://example.com' };
    const link = encodeMeeting(meeting);
    assert.match(link, /^[\w-]+$/);
    assert.deepEqual(decodeMeeting(link), meeting);
  }
  for (const notes of ['plain', 'José ñ', 'ab?']) {
    const old = encodeURIComponent(btoa(JSON.stringify({ person: 'Test', notes, granola_link: '' })));
    assert.equal(decodeMeeting(old).notes, notes);
  }
  assert.throws(() => decodeMeeting('nonsense'));
});
