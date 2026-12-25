import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getLocalDateString } from '@/lib/local-date';
import { supabase } from '@/lib/supabase';
import { useCarriedOver } from './use-carried-over';
import { useEntry } from './use-entry';
import { useMeetings } from './use-meetings';

const OWNER_EMAIL = 'ben@benlee.ventures';

// Who is signed in, which day is on screen, and keeping that day fresh.
export function useDailys() {
  const [isOwner, setIsOwner] = useState<boolean | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [date, setDate] = useState('');

  // Refs, not state, so timers and event listeners always see current values.
  const dateRef = useRef('');
  const followTodayRef = useRef(true); // viewing "today" → roll forward when the day changes

  const onSession = useCallback((session: Session | null) => {
    setIsAuthenticated(!!session);
    if (session) setIsOwner(session.user.email === OWNER_EMAIL);
  }, []);

  const day = useEntry(dateRef, onSession);
  const carriedOver = useCarriedOver(dateRef);
  const meetings = useMeetings(dateRef);

  const { load: loadEntry, flush, forgetUnsaved, hasLocalChanges, reset: resetEntry } = day;
  const { load: loadCarriedOver, reset: resetCarriedOver } = carriedOver;
  const { load: loadMeetings, reset: resetMeetings } = meetings;

  const showDate = useCallback(async (newDate: string) => {
    dateRef.current = newDate;
    followTodayRef.current = newDate === getLocalDateString();
    forgetUnsaved();
    setDate(newDate);
    await Promise.all([loadEntry(newDate), loadMeetings(newDate), loadCarriedOver(newDate)]);
  }, [forgetUnsaved, loadEntry, loadMeetings, loadCarriedOver]);

  // Pull the latest from the server. If the phone was left open overnight, jump to the new today.
  const refresh = useCallback(async () => {
    if (!dateRef.current) return;
    const today = getLocalDateString();
    if (followTodayRef.current && today !== dateRef.current && !hasLocalChanges()) {
      await showDate(today);
      return;
    }
    await Promise.all([
      loadEntry(dateRef.current, { background: true }),
      loadMeetings(dateRef.current),
    ]);
  }, [hasLocalChanges, showDate, loadEntry, loadMeetings]);

  const clear = useCallback(() => {
    setIsAuthenticated(false);
    resetEntry();
    resetMeetings();
    resetCarriedOver();
  }, [resetEntry, resetMeetings, resetCarriedOver]);

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      setIsAuthenticated(!!session);
      if (session) await showDate(getLocalDateString());
    };
    checkAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Auth state changed:', event);
      setIsAuthenticated(!!session);
      if (session && event === 'SIGNED_IN' && !dateRef.current) {
        await showDate(getLocalDateString());
      } else if (!session) {
        dateRef.current = '';
        clear();
      }
    });

    return () => subscription?.unsubscribe();
  }, [showDate, clear]);

  // Poll while visible. iOS freezes timers in the background, so also refresh on resume:
  // `focus` alone doesn't fire when reopening a home-screen app, `visibilitychange`/`pageshow` do.
  useEffect(() => {
    if (!isAuthenticated) return;

    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 5000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
      else flush(); // app is being backgrounded — get typing saved first
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [isAuthenticated, refresh, flush]);

  const changeDate = async (newDate: string) => {
    if (!newDate) return;
    await flush();
    await showDate(newDate);
  };

  const logout = async () => {
    await supabase.auth.signOut();
    clear();
  };

  return { isAuthenticated, isOwner, date, changeDate, logout, day, carried: carriedOver.carried, meetings };
}
