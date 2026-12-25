import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { checkSession, type SessionCheck } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { applyChanges, isPlain, toEntry, type Change, type DayEntry } from './day';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

const TYPING_PAUSE_MS = 1500;
const RETRY_MS = 5000;

// One day's entry: loading it, changing it, and saving it without losing anything.
//
// What's on screen is always the server's copy with this device's unsaved changes on top. A save writes
// only the fields that changed. For lists it first reads the server's copy again and replays the changes
// on that, so a task added on another device, or by a note import, survives a save from this one.
// Changes wait in a queue per day until they're saved, so a bad connection or a change of day never
// drops one.
//
// `dateRef` is the date on screen; `onSession` hears about the session each load finds.
export function useEntry(dateRef: RefObject<string>, onSession: (check: SessionCheck) => void) {
  // The day as loaded, with its date: nothing can be shown or changed under a date it doesn't belong to
  const [loaded, setLoaded] = useState<{ date: string; entry: DayEntry } | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [loadFailed, setLoadFailed] = useState(false);

  // Refs, not state, so timers and event listeners always see current values
  const loadedRef = useRef<{ date: string; entry: DayEntry } | null>(null);
  const queueRef = useRef(new Map<string, Change[]>()); // unsaved changes, oldest first, by date
  const sendingRef = useRef<{ date: string; changes: Change[] } | null>(null); // taken from the queue, being saved
  const savingRef = useRef<Promise<void> | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const versionRef = useRef(0); // goes up with every change and save, to spot a load that started before it

  const show = useCallback((date: string, entry: DayEntry) => {
    loadedRef.current = { date, entry };
    setLoaded(loadedRef.current);
  }, []);

  const unsavedFor = useCallback((date: string): Change[] => [
    ...(sendingRef.current?.date === date ? sendingRef.current.changes : []),
    ...(queueRef.current.get(date) ?? []),
  ], []);

  const hasUnsaved = useCallback(() => queueRef.current.size > 0 || savingRef.current !== null, []);

  const load = useCallback(async (date: string) => {
    const version = versionRef.current;
    const reload = loadedRef.current?.date === date;
    try {
      const check = await checkSession();
      onSession(check);
      if (check.status === 'unreachable') setLoadFailed(true);
      if (check.status !== 'in') return;

      const { data, error } = await supabase
        .from('daily_entries')
        .select('*')
        .eq('user_id', check.session.user.id)
        .eq('date', date)
        .maybeSingle();

      if (date !== dateRef.current) return; // switched days while this was loading
      if (error) {
        console.error('Error loading entry:', error);
        setLoadFailed(true);
        return;
      }
      setLoadFailed(false);
      // Something changed or was saved here since: this answer may be out of date, and the next one won't be
      if (reload && (version !== versionRef.current || savingRef.current)) return;
      show(date, applyChanges(toEntry(data), unsavedFor(date)));
    } catch (e) {
      // Network blip (common on mobile resume) — keep what's on screen rather than blanking it
      console.error('Error loading entry:', e);
      if (date === dateRef.current) setLoadFailed(true);
    }
  }, [dateRef, onSession, show, unsavedFor]);

  const saveRef = useRef<() => Promise<void>>(async () => {});

  // Save everything that's waiting, one day at a time. Never two saves at once.
  const save = useCallback((): Promise<void> => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (savingRef.current) return savingRef.current;
    if (queueRef.current.size === 0) return Promise.resolve();

    const write = async (user_id: string, date: string, fields: Partial<DayEntry>) => {
      const { error } = await supabase
        .from('daily_entries')
        .upsert({ user_id, date, ...fields, updated_at: new Date().toISOString() }, { onConflict: 'user_id,date' });
      if (error) throw error;
    };

    // Resolves to the server's copy when it had to read one
    const saveDay = async (date: string, changes: Change[]): Promise<DayEntry | null> => {
      const check = await checkSession();
      if (check.status !== 'in') throw new Error('No session to save with');
      const userId = check.session.user.id;

      // Typed text goes in a single request: iOS may only allow one as the app is put away
      if (changes.every(isPlain)) {
        await write(userId, date, Object.assign({}, ...changes));
        return null;
      }

      const { data, error } = await supabase
        .from('daily_entries')
        .select('*')
        .eq('user_id', userId)
        .eq('date', date)
        .maybeSingle();
      if (error) throw error;

      const server = toEntry(data);
      const merged = applyChanges(server, changes);
      const changed = Object.entries(merged).filter(([field, value]) => value !== server[field as keyof DayEntry]);
      await write(userId, date, Object.fromEntries(changed));
      return merged;
    };

    savingRef.current = (async () => {
      setSaveStatus('saving');
      while (queueRef.current.size > 0) {
        const [date, changes] = queueRef.current.entries().next().value as [string, Change[]];
        queueRef.current.delete(date);
        sendingRef.current = { date, changes };
        try {
          const merged = await saveDay(date, changes);
          sendingRef.current = null;
          versionRef.current += 1;
          if (merged && loadedRef.current?.date === date) show(date, applyChanges(merged, unsavedFor(date)));
        } catch (e) {
          // Back in the queue, ahead of anything newer. Try again shortly (flaky mobile signal).
          console.error('Error saving entry:', e);
          queueRef.current.set(date, unsavedFor(date));
          sendingRef.current = null;
          setSaveStatus('error');
          timerRef.current = setTimeout(() => saveRef.current(), RETRY_MS);
          return;
        }
      }
      setSaveStatus('saved');
    })().finally(() => { savingRef.current = null; });
    return savingRef.current;
  }, [show, unsavedFor]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  // Show a change right away and queue it. Taps save now; typing waits for a pause.
  const change = useCallback((edit: Change, { typing = false } = {}) => {
    const day = loadedRef.current;
    if (!day || day.date !== dateRef.current) return; // nothing to change until this day has loaded
    versionRef.current += 1;
    queueRef.current.set(day.date, [...(queueRef.current.get(day.date) ?? []), edit]);
    show(day.date, applyChanges(day.entry, [edit]));
    if (typing) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => saveRef.current(), TYPING_PAUSE_MS);
    } else {
      void saveRef.current();
    }
  }, [dateRef, show]);

  const reset = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    queueRef.current.clear();
    versionRef.current += 1;
    loadedRef.current = null;
    setLoaded(null);
    setLoadFailed(false);
    setSaveStatus('idle');
  }, []);

  return { loaded, loadFailed, saveStatus, load, change, save, hasUnsaved, reset };
}
