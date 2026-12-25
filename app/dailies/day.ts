import type { Entry, Task } from '@/lib/dailies';

// The rules for a day in Dailys: what an empty one looks like, how tasks change, what carries over,
// and how dates read. Pure, so it can be tested without a browser or a database.

export type DayEntry = Entry & { written_to_ugmonk: boolean };

export const EMPTY_ENTRY: DayEntry = {
  reflection: '',
  energy: '',
  observations: '',
  habits: {},
  tasks: [],
  written_to_ugmonk: false,
};

// A database row (any column may be null) as a complete entry. No row means an empty day.
export const toEntry = (row: Partial<{ [K in keyof DayEntry]: DayEntry[K] | null }> | null): DayEntry => ({
  reflection: row?.reflection || '',
  energy: row?.energy || '',
  observations: row?.observations || '',
  habits: row?.habits || {},
  tasks: row?.tasks || [],
  written_to_ugmonk: row?.written_to_ugmonk || false,
});

// ---- tasks and action items ----

// Random suffix, not only the time: several items can be added in the same millisecond
export const newItem = (kind: 'task' | 'action', text: string): Task => ({
  id: `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
  text,
  completed: false,
});

export const toggleItem = (items: Task[], id: string) =>
  items.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t));

export const renameItem = (items: Task[], id: string, text: string) =>
  items.map((t) => (t.id === id ? { ...t, text } : t));

export const removeItem = (items: Task[], id: string) => items.filter((t) => t.id !== id);

// ---- carried over ----

const textKey = (text: string) => text.trim().toLowerCase();

export type CarriedOver = { tasks: Task[]; from: string };

// Every task still open on past days, given those days newest first. A task's most recent appearance
// decides whether it's still open, so something carried forward and finished later doesn't come back.
// `from` is the oldest day that still has one.
export function collectOpenTasks(days: { date: string; tasks: Task[] | null }[]): CarriedOver {
  const seen = new Set<string>();
  const tasks: Task[] = [];
  let from = '';
  for (const day of days) {
    for (const task of day.tasks || []) {
      const key = textKey(task.text);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      if (!task.completed) {
        tasks.push(task);
        from = day.date;
      }
    }
  }
  return { tasks, from };
}

// Carried-over tasks that aren't on today's list yet
export const notYetOnDay = (carried: Task[], today: Task[]) =>
  carried.filter((c) => !today.some((t) => textKey(t.text) === textKey(c.text)));

// ---- dates (YYYY-MM-DD, local) ----

const localDate = (date: string) => new Date(date + 'T00:00:00');

export function shiftDay(date: string, days: number): string {
  const d = localDate(date);
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

// "Friday 12/25/2026"
export function longDate(date: string): string {
  if (!date) return '';
  const d = localDate(date);
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' });
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${weekday} ${month}/${day}/${d.getFullYear()}`;
}

// "from yesterday", or "since Fri, Dec 4"
export function carriedFromLabel(from: string, date: string): string {
  if (!from || !date) return 'since earlier';
  const d = localDate(date);
  d.setDate(d.getDate() - 1);
  const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (from === yesterday) return 'from yesterday';
  return `since ${localDate(from).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`;
}
