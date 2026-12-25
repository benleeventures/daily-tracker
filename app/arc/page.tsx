'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useCoachingSession } from '../coaching/data';
import ArcApp, { type Bookmark } from './components/ArcApp';

const OWNER_EMAIL = 'ben@benlee.ventures';

export default function ArcPage() {
  const router = useRouter();
  const { profile, email } = useCoachingSession();
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [loading, setLoading] = useState(true);

  // Changes made here show at once; the live feed below brings the ones made elsewhere, and may repeat ours
  const saved = useCallback((b: Bookmark) => {
    setBookmarks((prev) => (prev.some((x) => x.id === b.id) ? prev.map((x) => (x.id === b.id ? b : x)) : [b, ...prev]));
  }, []);
  const removed = useCallback((id: string) => setBookmarks((prev) => prev.filter((b) => b.id !== id)), []);

  useEffect(() => {
    if (!email) return;
    if (email !== OWNER_EMAIL) router.replace('/coaching');
  }, [email, router]);

  useEffect(() => {
    if (!profile?.user_id) return;

    const loadBookmarks = async () => {
      const { data, error } = await supabase
        .from('arc_bookmarks')
        .select('*')
        .eq('user_id', profile.user_id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading bookmarks:', error);
      } else {
        setBookmarks(data || []);
      }
      setLoading(false);
    };

    loadBookmarks();

    // Subscribe to realtime updates
    const subscription = supabase
      .channel(`arc_bookmarks:${profile.user_id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'arc_bookmarks',
          filter: `user_id=eq.${profile.user_id}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') removed(payload.old.id as string);
          else saved(payload.new as Bookmark);
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [profile?.user_id, saved, removed]);

  if (!profile || email !== OWNER_EMAIL) {
    return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading...</div>;
  }

  return (
    <ArcApp
      bookmarks={bookmarks}
      onSaved={saved}
      onRemoved={removed}
      loading={loading}
      userId={profile.user_id}
    />
  );
}
