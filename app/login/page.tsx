'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { checkSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const noChanges = () => () => {};

// Browsers word a dropped connection differently ("Failed to fetch", "Load failed"), none of it helpful
const readable = (error: { name?: string; message?: string }) =>
  error.name === 'AuthRetryableFetchError'
    ? 'Couldn’t reach the server. Check your connection and try again.'
    : error.message || 'An error occurred';

// Only same-site paths are allowed as the place to go after signing in
const nextFrom = (search: string) => {
  const requested = new URLSearchParams(search).get('next');
  return requested && /^\/(?![/\\])/.test(requested) ? requested : '/dailies';
};

export default function Login() {
  const router = useRouter();
  const search = useSyncExternalStore(noChanges, () => window.location.search, () => null);
  const next = nextFrom(search ?? '');
  const ready = search !== null; // false until the page's code is running

  // The fields are read when they're sent, not tracked as they're typed: password managers and browser
  // autofill can fill them before this code runs, and tracked copies would still be blank.
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight there.
  useEffect(() => {
    let cancelled = false;
    checkSession().then((check) => {
      if (!cancelled && check.status === 'in') router.replace(nextFrom(window.location.search));
    });
    return () => { cancelled = true; };
  }, [router]);

  const isCoaching = next.startsWith('/coaching');
  const isGut = next.startsWith('/gut');
  const failedLink = new URLSearchParams(search ?? '').get('link') === 'failed';

  const field = (name: string) => String(new FormData(form.current!).get(name) ?? '');

  // Passwordless option for coaching clients. Only works for invited emails (no new sign-ups).
  const sendLink = async () => {
    setError('');
    setNotice('');
    const email = field('email').trim();
    if (!email) {
      setError('Enter your email first');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin + next },
    });
    setBusy(false);
    if (error) setError(readable(error));
    else setNotice('Check your email for a sign-in link.');
  };

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: field('email').trim(), password: field('password') });
    if (error) {
      setError(readable(error));
      setBusy(false);
      return;
    }
    router.push(next); // stays busy until the next page opens
  };

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.header}>
          <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" style={styles.logo}>
            <rect width="40" height="40" fill="none" />
            <rect width="22" height="22" x="9" y="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <rect width="14" height="14" x="13" y="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
          </svg>
          <span style={styles.brandText}>{isCoaching ? 'Ben Lee Coaching' : isGut ? 'Gut Audit' : 'Dailys'}</span>
        </div>

        <h1 style={styles.title}>Sign In</h1>

        {failedLink && !error && !notice && (
          <div style={{ ...styles.error, marginBottom: '12px' }}>That sign-in link has expired or was already used. Enter your email to get a new one.</div>
        )}

        {/* method="post" keeps a password out of the address bar if the form is ever sent without our code */}
        <form ref={form} method="post" onSubmit={handleAuth} style={styles.form}>
          <input
            type="email"
            name="email"
            placeholder="Email"
            aria-label="Email"
            autoComplete="username"
            autoCapitalize="none"
            required
            style={styles.input}
          />
          <input
            type="password"
            name="password"
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            required
            style={styles.input}
          />

          {error && <div role="alert" style={styles.error}>{error}</div>}
          {notice && <div role="status" style={{ ...styles.error, color: '#6f7a4f' }}>{notice}</div>}

          <button type="submit" disabled={!ready || busy} style={styles.button}>
            {busy ? 'One moment…' : 'Sign In'}
          </button>
        </form>

        <button type="button" onClick={sendLink} disabled={!ready || busy} style={styles.linkButton}>
          No password? Email me a sign-in link
        </button>
      </div>
    </div>
  );
}

const styles = {
  linkButton: {
    display: 'block',
    margin: '16px auto 0',
    background: 'transparent',
    border: 'none',
    color: '#876a30',
    fontSize: '13px',
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
  container: {
    minHeight: '100vh',
    background: '#faf8f3',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '1rem',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
  card: {
    background: 'white',
    borderRadius: '8px',
    padding: '2rem',
    maxWidth: '400px',
    width: '100%',
    boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '2rem',
  },
  logo: {
    width: '32px',
    height: '32px',
    color: '#c6a96c',
    flexShrink: 0,
  },
  brandText: {
    fontSize: '16px',
    fontWeight: 600 as const,
    color: '#3d3a33',
    letterSpacing: '-0.5px',
  },
  title: {
    fontSize: '20px',
    fontWeight: 600 as const,
    color: '#3d3a33',
    marginBottom: '1.5rem',
    margin: '0 0 1.5rem 0',
  },
  form: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '12px',
    marginBottom: '1.5rem',
  },
  input: {
    background: 'transparent',
    border: '0.5px solid #e8e3db',
    borderRadius: '4px',
    padding: '10px 12px',
    fontSize: '16px', // smaller text makes iPhone Safari zoom in on tap
    color: '#3d3a33',
    fontFamily: 'inherit',
    outline: 'none',
  },
  error: {
    color: '#de905a',
    fontSize: '13px',
    padding: '8px 12px',
    background: 'rgba(222, 144, 90, 0.1)',
    borderRadius: '4px',
    textAlign: 'center' as const,
  },
  button: {
    padding: '10px 16px',
    background: '#876a30',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    fontWeight: 500 as const,
    cursor: 'pointer',
    fontFamily: 'inherit',
  },
};
