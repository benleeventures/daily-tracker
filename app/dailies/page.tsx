'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { loginPath } from '@/lib/session';
import DailyTab from './daily-tab';
import MeetingsTab from './meetings-tab';
import { styles } from './styles';
import { useAutoHeight } from './use-auto-height';
import { useDailys } from './use-dailys';
import Waiting from './waiting';
import { useCheckinOpen, useDrafts } from './use-drafts';
import type { SaveStatus } from './use-entry';

const TABS = [
  { id: 'daily', label: 'Daily' },
  { id: 'meetings', label: 'Meetings' },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function DailysPage() {
  const router = useRouter();
  const dailys = useDailys();

  // Held here, above the tabs, so switching tabs keeps it
  const [tab, setTab] = useState<TabId>('daily');
  const [carriedOpen, setCarriedOpen] = useState(true);
  const [checkinOpen, toggleCheckin] = useCheckinOpen();
  const drafts = useDrafts();
  const notesRef = useAutoHeight(drafts.newMeeting.notes);

  const { access } = dailys;
  useEffect(() => {
    if (access === 'someone-else') router.replace('/coaching');
  }, [access, router]);

  if (access === 'checking') {
    return <Notice><Waiting failed={dailys.loadFailed} /></Notice>;
  }

  if (access === 'signed-out') {
    return (
      <Notice>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ marginBottom: '1rem', fontSize: '24px', fontWeight: 600 }}>Please log in to continue</h1>
          <p style={{ color: '#676d55', marginBottom: '2rem' }}>You need to authenticate to use Dailys</p>
          <a href={loginPath('/dailies')} style={{ ...styles.buttonPrimary, display: 'inline-block', textDecoration: 'none', textAlign: 'center' }}>Go to Login</a>
        </div>
      </Notice>
    );
  }

  if (access === 'someone-else') {
    return <Notice><p style={{ textAlign: 'center', color: '#676d55' }}>Redirecting…</p></Notice>;
  }

  return (
    <div style={styles.container}>
      <Header saveStatus={dailys.saveStatus} onLogout={dailys.logout} />
      <div style={styles.tabBar}>
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            style={{ ...styles.tabButton, ...(tab === id ? styles.tabButtonActive : styles.tabButtonInactive) }}
          >
            {label}
          </button>
        ))}
      </div>
      <div style={styles.content}>
        {tab === 'daily' ? (
          <DailyTab
            dailys={dailys}
            drafts={drafts}
            checkinOpen={checkinOpen}
            onToggleCheckin={toggleCheckin}
            carriedOpen={carriedOpen}
            onToggleCarried={() => setCarriedOpen(!carriedOpen)}
          />
        ) : (
          <MeetingsTab dailys={dailys} drafts={drafts} notesRef={notesRef} />
        )}
      </div>
    </div>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <div style={styles.container}>
      <div style={{ ...styles.content, justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        {children}
      </div>
    </div>
  );
}

const SAVE_LABEL: Record<SaveStatus, string> = {
  idle: '',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved — retrying',
};

function Header({ saveStatus, onLogout }: { saveStatus: SaveStatus; onLogout: () => void }) {
  return (
    <div style={{ ...styles.header, justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" style={styles.logo}>
          <rect width="40" height="40" fill="none"/>
          <rect width="22" height="22" x="9" y="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5"/>
          <rect width="14" height="14" x="13" y="13" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
        <span style={styles.brandText}>Dailys</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '12px', color: saveStatus === 'error' ? '#a0523a' : '#676d55' }} aria-live="polite">
          {SAVE_LABEL[saveStatus]}
        </span>
        <button
          onClick={onLogout}
          style={{
            background: 'transparent',
            border: '0.5px solid #e8e3db',
            color: '#676d55',
            fontSize: '12px',
            padding: '6px 12px',
            borderRadius: '4px',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          Logout
        </button>
      </div>
    </div>
  );
}
