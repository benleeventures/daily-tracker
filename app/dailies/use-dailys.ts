import { useCallback, useEffect, useRef, useState } from 'react';
import { getLocalDateString } from '@/lib/local-date';
import { checkSession, type SessionCheck } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { useCarriedOver } from './use-carried-over';
import { useEntry } from './use-entry';
import { useMeetings } from './use-meetings';

const OWNER_EMAIL = 'ben@benlee.ventures';

// 'checking' until the first answer. A bad connection never counts as signed out.
export type Access = 'checking' | 'owner' | 'someone-else' | 'signed-out';

// Who is signed in, which day is on screen, and keeping that day fresh.
export function useDailys() {
  const [access, setAccess] = useState<Access>('checking');
  const [unreachable, setUnreachable] = useState(false);
  const [date, setDate] = useState('');

  // Refs, not state, so timers and event listeners always see current values.
  const dateRef = useRef('');
  const followTodayRef = useRef(true); // viewing "today" → roll forward when the day changes
  const startingRef = useRef(false);

  const onSession = useCallback((check: SessionCheck) => {
    setUnreachable(check.status === 'unreachable');
    if (check.status === 'in') setAccess(check.session.user.email === OWNER_EMAIL ? 'owner' : 'someone-else');
    else if (check.status === 'out') setAccess('signed-out');
  }, []);

  const day = useEntry(dateRef, onSession);
  const carriedOver = useCarriedOver(dateRef);
  const meetings = useMeetings(dateRef);

  const { load: loadEntry, save, hasUnsaved, reset: resetEntry } = day;
  const { load: loadCarriedOver, reset: resetCarriedOver } = carriedOver;
  const { load: loadMeetings, reset: resetMeetings } = meetings;

  const showDate = useCallback(async (newDate: string) => {
    dateRef.current = newDate;
    followTodayRef.current = newDate === getLocalDateString();
    setDate(newDate);
    resetMeetings();
    await Promise.all([loadEntry(newDate), loadMeetings(newDate), loadCarriedOver(newDate)]);
  }, [loadEntry, loadMeetings, loadCarriedOver, resetMeetings]);

  // Find out who's here and open today. Until that works, every refresh tries again.
  const start = useCallback(async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      const check = await checkSession();
      onSession(check);
      if (check.status === 'in' && !dateRef.current) await showDate(getLocalDateString());
    } finally {
      startingRef.current = false;
    }
  }, [onSession, showDate]);

  // Pull the latest from the server. If the phone was left open overnight, jump to the new today.
  const refresh = useCallback(async () => {
    if (!dateRef.current) return start();
    const today = getLocalDateString();
    if (followTodayRef.current && today !== dateRef.current && !hasUnsaved()) return showDate(today);
    await Promise.all([loadEntry(dateRef.current), loadMeetings(dateRef.current)]);
  }, [start, hasUnsaved, showDate, loadEntry, loadMeetings]);

  const clear = useCallback(() => {
    dateRef.current = '';
    setAccess('signed-out');
    resetEntry();
    resetMeetings();
    resetCarriedOver();
  }, [resetEntry, resetMeetings, resetCarriedOver]);

  useEffect(() => {
    void start();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') clear();
      else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') void start();
    });
    return () => subscription.unsubscribe();
  }, [start, clear]);

  // Poll while visible. iOS freezes timers in the background, so also refresh on resume:
  // `focus` alone doesn't fire when reopening a home-screen app, `visibilitychange`/`pageshow` do.
  const signedOut = access === 'signed-out';
  useEffect(() => {
    if (signedOut) return;

    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 5000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
      else save(); // app is being backgrounded — get typing saved first
    };

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('pagehide', save);
    return () => {
      window.removeEventListener('pagehide', save);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [signedOut, refresh, save]);

  const changeDate = (newDate: string) => {
    if (!newDate) return;
    void save(); // typed text for the day being left; it stays queued if this fails
    void showDate(newDate);
  };

  const logout = async () => {
    await save();
    await supabase.auth.signOut();
    clear();
  };

  const entry = day.loaded?.date === date ? day.loaded.entry : null; // null until this day has loaded
  return {
    access, date, changeDate, logout,
    entry, change: day.change, saveStatus: day.saveStatus,
    loadFailed: unreachable || day.loadFailed,
    carried: carriedOver.carried, meetings,
  };
}
