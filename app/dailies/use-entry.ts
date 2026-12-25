import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { EMPTY_ENTRY, toEntry, type DayEntry } from './day';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

// One day's entry: loading it, changing it, and saving it without losing anything.
// `dateRef` is the date on screen; `onSession` hears about the session each load finds.
export function useEntry(dateRef: RefObject<string>, onSession: (session: Session | null) => void) {
  const [entry, setEntry] = useState<DayEntry>(EMPTY_ENTRY);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');

  // Sync bookkeeping. Refs, not state, so timers and event listeners always see current values.
  const dirtyRef = useRef(false); // text edits not yet saved
  const pendingSavesRef = useRef(0);
  const lastLocalChangeRef = useRef(0);
  // The date whose data has actually been confirmed from the server — never the date we're
  // merely *trying* to show. Saving before this matches guards against every way local state
  // (tasks, habits, etc.) could still be at its unloaded default and get upserted over real data.
  const loadedDateRef = useRef<string | null>(null);

  // Don't let a server refresh clobber edits that haven't landed yet.
  const hasLocalChanges = useCallback(
    () => dirtyRef.current || pendingSavesRef.current > 0 || Date.now() - lastLocalChangeRef.current < 3000,
    [],
  );

  const load = useCallback(async (entryDate: string, opts: { background?: boolean } = {}) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      onSession(session);
      if (!session) {
        console.error('Not authenticated');
        return;
      }

      // Keep loading real data regardless of owner status — RLS already scopes
      // this query to the caller's own row. The owner redirect happens at
      // render time; returning early here left `tasks` un-hydrated for
      // whoever was logged in, and a later save would push that empty
      // state back to the database, wiping real data.
      if (opts.background && hasLocalChanges()) return;

      const { data, error } = await supabase
        .from('daily_entries')
        .select('*')
        .eq('user_id', session.user.id)
        .eq('date', entryDate)
        .single();

      if (error && error.code !== 'PGRST116') {
        // PGRST116 = no rows returned (not an error)
        console.error('Error loading entry:', error);
        return;
      }

      // Bail if the user switched days or started editing while the request was in flight
      if (entryDate !== dateRef.current) return;
      if (opts.background && hasLocalChanges()) return;

      // From here on we have an authoritative answer for this date — saves are safe.
      loadedDateRef.current = entryDate;
      setEntry(toEntry(data));
    } catch (e) {
      // Network blip (common on mobile resume) — keep what's on screen rather than blanking it
      console.error('Error loading entry:', e);
    }
  }, [dateRef, onSession, hasLocalChanges]);

  const flushRef = useRef<() => Promise<void>>(async () => {});

  // Upsert on (user_id, date). The old insert-or-update keyed on a local entry id: a device that
  // opened before today's row existed never learned the id, so every save it made was an
  // insert that hit the unique constraint and was silently dropped.
  const save = useCallback(async (next: DayEntry) => {
    const forDate = dateRef.current;
    if (!forDate) return;
    // Never persist over data we haven't actually confirmed from the server yet — local
    // state (tasks, habits, etc.) could still be sitting at its unloaded default, and
    // upserting that would silently wipe whatever's really in the database.
    if (loadedDateRef.current !== forDate) {
      console.error('Refusing to save: entry for', forDate, 'has not finished loading yet');
      return;
    }
    pendingSavesRef.current += 1;
    lastLocalChangeRef.current = Date.now();
    setSaveStatus('saving');
    let ok = false;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        console.error('Not authenticated');
        return;
      }

      const { error } = await supabase
        .from('daily_entries')
        .upsert(
          { user_id: session.user.id, date: forDate, ...next, updated_at: new Date().toISOString() },
          { onConflict: 'user_id,date' }
        )
        .select()
        .single();

      if (error) {
        console.error('Error saving entry:', error);
        return;
      }
      ok = true;
    } catch (e) {
      console.error('Error saving entry to Supabase:', e);
    } finally {
      pendingSavesRef.current -= 1;
      lastLocalChangeRef.current = Date.now();
      if (ok) {
        if (pendingSavesRef.current === 0) setSaveStatus('saved');
      } else {
        // Keep the edit marked unsaved and try again shortly (flaky mobile signal)
        setSaveStatus('error');
        if (forDate === dateRef.current) {
          dirtyRef.current = true;
          setTimeout(() => flushRef.current(), 5000);
        }
      }
    }
  }, [dateRef]);

  // Latest entry, for saves fired from timers
  const latestRef = useRef(entry);
  useEffect(() => {
    latestRef.current = entry;
  });

  // Save typed text now, if any is waiting
  const flush = useCallback(async () => {
    if (!dirtyRef.current) return;
    dirtyRef.current = false;
    await save(latestRef.current);
  }, [save]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  // Auto-save typed text 1.5s after the last keystroke. Only fires on real edits (dirtyRef),
  // never on data that just arrived from the server.
  useEffect(() => {
    if (!dirtyRef.current) return;
    const timer = setTimeout(flush, 1500);
    return () => clearTimeout(timer);
  }, [entry.reflection, entry.observations, flush]);

  // Change something and save right away (taps: tasks, habits, energy)
  const update = (patch: Partial<DayEntry>) => {
    setEntry((prev) => ({ ...prev, ...patch }));
    return save({ ...entry, ...patch });
  };

  // Change text as it's typed; the auto-save above picks it up
  const typeText = (patch: Partial<Pick<DayEntry, 'reflection' | 'observations'>>) => {
    dirtyRef.current = true;
    setEntry((prev) => ({ ...prev, ...patch }));
  };

  const forgetUnsaved = useCallback(() => {
    dirtyRef.current = false;
  }, []);

  const reset = useCallback(() => setEntry(EMPTY_ENTRY), []);

  return { entry, saveStatus, load, update, typeText, flush, forgetUnsaved, hasLocalChanges, reset };
}
