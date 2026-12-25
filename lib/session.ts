import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

// "No session" can mean two things: really signed out, or signed in with an expired token on a bad
// connection, so it couldn't be renewed yet. The second one must never look like being signed out.
export type SessionCheck =
  | { status: 'in'; session: Session }
  | { status: 'out' }
  | { status: 'unreachable' };

export async function checkSession(): Promise<SessionCheck> {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (session) return { status: 'in', session };
  if (error && (isAuthRetryableFetchError(error) || error.name === 'AuthRefreshDiscardedError')) return { status: 'unreachable' };
  return { status: 'out' };
}

// Waits out a bad connection. Null means really signed out.
export async function waitForSession(): Promise<Session | null> {
  for (;;) {
    const check = await checkSession();
    if (check.status === 'in') return check.session;
    if (check.status === 'out') return null;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
}

// Runs a read until it gets an answer, so a dropped connection isn't mistaken for "nothing there"
export async function untilAnswered<T>(read: () => PromiseLike<{ data: T; error: unknown }>, cancelled: () => boolean = () => false): Promise<T | null> {
  for (;;) {
    const { data, error } = await read();
    if (!error) return data;
    console.error('Trying again in a moment:', error);
    await new Promise((resolve) => setTimeout(resolve, 3000));
    if (cancelled()) return null;
  }
}

// Where to send someone to sign in, and back again. An emailed link that didn't work comes back with
// the reason after the #, which would otherwise be lost here.
export function loginPath(next: string): string {
  const failedLink = typeof window !== 'undefined' && /[#&]error(_code)?=/.test(window.location.hash);
  return `/login?next=${encodeURIComponent(next)}${failedLink ? '&link=failed' : ''}`;
}
