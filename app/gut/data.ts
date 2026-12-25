'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { loginPath, untilAnswered, waitForSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { emptyDay, normalize } from './day';
import type { Config, Day, SaveState } from './types';

export { addDays, dayLabel, daysBetween, emptyDay, longDate, shortDate } from './day';

// ---- session + access ----

export type GutSession =
  | { status: 'loading' }
  | { status: 'denied'; email: string }
  | { status: 'ready'; userId: string; email: string };

// Signed-out visitors go to login. Signed-in visitors not on the gut_access allowlist see "denied";
// the database enforces the same rule, so the page check is only for a friendly message.
export function useGutSession(): GutSession {
  const [session, setSession] = useState<GutSession>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const session = await waitForSession();
      if (cancelled) return;
      if (!session) {
        window.location.replace(loginPath('/gut'));
        return;
      }
      const { id, email = '' } = session.user;
      const row = await untilAnswered(() => supabase.from('gut_access').select('user_id').eq('user_id', id).maybeSingle(), () => cancelled);
      if (cancelled) return;
      setSession(row ? { status: 'ready', userId: id, email } : { status: 'denied', email });
    })();
    return () => { cancelled = true; };
  }, []);

  return session;
}

const DEBOUNCE_MS = 700;

// ---- config: mission, goals, Day 1. Day 1 defaults to the earliest day record ----

export function useGutConfig(userId: string | null) {
  const [config, setConfig] = useState<Config>({ goals: [] });
  const [firstDay, setFirstDay] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });

  const latest = useRef<Config>({ goals: [] });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const [cfg, first] = await Promise.all([
        supabase.from('gut_config').select('doc').eq('user_id', userId).maybeSingle(),
        supabase.from('gut_days').select('date').eq('user_id', userId).order('date', { ascending: true }).limit(1).maybeSingle(),
      ]);
      if (cancelled) return;
      if (cfg.error) {
        setLoadFailed(true); // never save over a config we couldn't read
      } else if (cfg.data?.doc) {
        const loadedCfg = { goals: [], ...(cfg.data.doc as Partial<Config>) } as Config;
        latest.current = loadedCfg;
        setConfig(loadedCfg);
      }
      if (first.data?.date) setFirstDay(first.data.date as string);
      setLoaded(true);
    })();
    return () => { cancelled = true; };
  }, [userId]);

  const persist = useCallback(async () => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (!userId || !pending.current) return;
    pending.current = false;
    setSave({ kind: 'saving' });
    const { error } = await supabase.from('gut_config').upsert({ user_id: userId, doc: latest.current }, { onConflict: 'user_id' });
    if (error) {
      pending.current = true; // retry on the next change
      setSave({ kind: 'error', message: error.message || "Couldn't save" });
    } else {
      setSave({ kind: 'saved', at: new Date() });
    }
  }, [userId]);

  // Merge a change into the config, show it immediately, and save after a short pause
  const updateConfig = useCallback((patch: Partial<Config>) => {
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setConfig(next);
    pending.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void persist(); }, DEBOUNCE_MS);
  }, [persist]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void persist(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, [persist]);

  return { config, updateConfig, firstDay, loaded, loadFailed, save };
}

// ---- one day, with debounced autosave ----

// Autosave rules: every change is debounced ~700ms; one write in flight at a time, always carrying the
// latest state; pending writes flush before the date changes or the page is hidden; on error the local
// state stays and the next change retries.
//
// Coming back to the page reads the day again, because a note import or the Polar sync may have added to
// it. Each save writes the whole day, so carrying on from the old copy would erase what they added.
// Edits made while that read is under way are replayed on top of what it returns.
export function useDay(userId: string, date: string) {
  const [loaded, setLoaded] = useState<Day | null>(null);
  const [save, setSave] = useState<SaveState>({ kind: 'idle' });

  const dayRef = useRef<Day | null>(null);
  const dirty = useRef(new Map<string, Day>()); // latest unsaved doc per date
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draining = useRef<Promise<void> | null>(null);
  const rereading = useRef<{ date: string; edits: ((d: Day) => Day)[] } | null>(null);

  const drain = useCallback((): Promise<void> => {
    if (rereading.current && document.visibilityState !== 'hidden') return Promise.resolve(); // saves when that finishes
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    if (draining.current) return draining.current;
    draining.current = (async () => {
      while (dirty.current.size > 0) {
        const [date, doc] = dirty.current.entries().next().value as [string, Day];
        dirty.current.delete(date);
        setSave({ kind: 'saving' });
        const { error } = await supabase
          .from('gut_days')
          .upsert({ user_id: userId, date, doc }, { onConflict: 'user_id,date' });
        if (error) {
          // Keep it for retry unless a newer edit for that date already queued
          if (!dirty.current.has(date)) dirty.current.set(date, doc);
          setSave({ kind: 'error', message: error.message || "Couldn't save" });
          return;
        }
        setSave({ kind: 'saved', at: new Date() });
      }
    })().finally(() => { draining.current = null; });
    return draining.current;
  }, [userId]);

  const update = useCallback((fn: (d: Day) => Day) => {
    const current = dayRef.current;
    if (!current) return;
    if (rereading.current?.date === current.date) rereading.current.edits.push(fn);
    const next = { ...fn(current), updatedAt: new Date().toISOString() };
    dayRef.current = next;
    setLoaded(next);
    dirty.current.set(next.date, next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void drain(); }, DEBOUNCE_MS);
  }, [drain]);

  // Load the day. Anything still unsaved (including from a failed write) wins over the server copy.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await drain();
      const pending = dirty.current.get(date);
      let doc: Day;
      if (pending) {
        doc = pending;
      } else {
        const { data, error } = await supabase.from('gut_days').select('doc').eq('user_id', userId).eq('date', date).maybeSingle();
        if (cancelled) return;
        if (error) {
          setSave({ kind: 'error', message: "Couldn't load this day" });
          return;
        }
        doc = data?.doc ? normalize(data.doc as Partial<Day>, date) : emptyDay(date);
      }
      if (cancelled) return;
      dayRef.current = doc;
      setLoaded(doc);
    })();
    return () => { cancelled = true; };
  }, [userId, date, drain]);

  // Read the day again on coming back to the page
  useEffect(() => {
    const onReturn = async () => {
      const current = dayRef.current;
      if (document.visibilityState !== 'visible' || rereading.current) return;
      if (!current || current.date !== date || dirty.current.size > 0 || draining.current) return;
      const mine: { date: string; edits: ((d: Day) => Day)[] } = { date, edits: [] };
      rereading.current = mine;
      try {
        const { data, error } = await supabase.from('gut_days').select('doc').eq('user_id', userId).eq('date', date).maybeSingle();
        if (error || !data?.doc) return;
        const server = normalize(data.doc as Partial<Day>, date);
        if (server.updatedAt === current.updatedAt) return; // nothing new
        let day = server;
        if (mine.edits.length > 0) {
          day = { ...mine.edits.reduce((d, edit) => edit(d), server), updatedAt: new Date().toISOString() };
          dirty.current.set(date, day);
        }
        if (dayRef.current?.date === date) {
          dayRef.current = day;
          setLoaded(day);
        }
      } catch {
        // No connection: carry on with what's here
      } finally {
        rereading.current = null;
        if (dirty.current.size > 0) void drain();
      }
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    window.addEventListener('pageshow', onReturn);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      window.removeEventListener('pageshow', onReturn);
    };
  }, [userId, date, drain]);

  // Flush when the tab is hidden or closed (best effort on close)
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') void drain(); };
    const onUnload = () => { void drain(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
    };
  }, [drain]);

  // Until the requested date has loaded, show nothing rather than the previous day
  const day = loaded && loaded.date === date ? loaded : null;
  return { day, update, save, flush: drain };
}
