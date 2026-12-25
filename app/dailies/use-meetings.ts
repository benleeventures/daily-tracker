import { useCallback, useRef, useState, type RefObject } from 'react';
import type { Meeting, Task } from '@/lib/dailies';
import { checkSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { addItems, newItem, removeItem, setItemDone } from './day';

export type NewMeeting = Omit<Meeting, 'id'>;
export type MeetingEdit = Pick<Meeting, 'person' | 'notes' | 'granola_link'>;

const toMeeting = (row: Meeting): Meeting => ({
  id: row.id,
  person: row.person,
  notes: row.notes,
  granola_link: row.granola_link,
  action_items: row.action_items || [],
});

async function userId(): Promise<string> {
  const check = await checkSession();
  if (check.status !== 'in') throw new Error('No session');
  return check.session.user.id;
}

// The meetings on one day. `dateRef` is the date on screen.
export function useMeetings(dateRef: RefObject<string>) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);

  const savingRef = useRef<Promise<unknown>>(Promise.resolve()); // saves run one after another
  const pendingRef = useRef(0);
  const versionRef = useRef(0); // goes up with every change, to spot a load that started before it

  const load = useCallback(async (meetingDate: string) => {
    const version = versionRef.current;
    try {
      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .eq('user_id', await userId())
        .eq('date', meetingDate)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (meetingDate !== dateRef.current) return;
      // Something changed here while this was loading. Keep it; the next refresh will have it too.
      if (version !== versionRef.current || pendingRef.current > 0) return;
      setMeetings(data.map(toMeeting));
    } catch (e) {
      console.error('Error loading meetings:', e);
    }
  }, [dateRef]);

  // Runs one save. Resolves to whether it worked.
  const save = (work: (user_id: string) => Promise<void>): Promise<boolean> => {
    versionRef.current += 1;
    pendingRef.current += 1;
    const run = savingRef.current.then(async () => {
      try {
        await work(await userId());
        setSaveFailed(false);
        return true;
      } catch (e) {
        console.error('Error saving meeting:', e);
        setSaveFailed(true);
        return false;
      } finally {
        pendingRef.current -= 1;
        versionRef.current += 1;
      }
    });
    savingRef.current = run;
    return run;
  };

  const add = (date: string, { person, notes, granola_link, action_items }: NewMeeting) =>
    save(async (user_id) => {
      const { data, error } = await supabase
        .from('meetings')
        .insert({ user_id, date, person, notes, granola_link, action_items })
        .select()
        .single();
      if (error) throw error;
      if (date === dateRef.current) setMeetings((prev) => [toMeeting(data), ...prev]);
    });

  const edit = (id: string, { person, notes, granola_link }: MeetingEdit) =>
    save(async (user_id) => {
      const { error } = await supabase
        .from('meetings')
        .update({ person, notes, granola_link, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user_id);
      if (error) throw error;
      setMeetings((prev) => prev.map((m) => (m.id === id ? { ...m, person, notes, granola_link } : m)));
    });

  const remove = (id: string) =>
    save(async (user_id) => {
      const { error } = await supabase.from('meetings').delete().eq('id', id).eq('user_id', user_id);
      if (error) throw error;
      setMeetings((prev) => prev.filter((m) => m.id !== id));
    });

  // Show the new list right away, then make the same change to the server's list, so an item added
  // on another device or by a note import isn't lost. If that fails, the next refresh puts it back.
  const changeItems = (id: string, change: (items: Task[]) => Task[]) => {
    setMeetings((prev) => prev.map((m) => (m.id === id ? { ...m, action_items: change(m.action_items) } : m)));
    return save(async (user_id) => {
      const { data, error } = await supabase.from('meetings').select('action_items').eq('id', id).eq('user_id', user_id).single();
      if (error) throw error;
      const { error: writeError } = await supabase
        .from('meetings')
        .update({ action_items: change(data.action_items || []), updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user_id);
      if (writeError) throw writeError;
    });
  };

  const addActionItem = (id: string, text: string) => {
    const item = newItem('action', text);
    return changeItems(id, (items) => addItems(items, [item]));
  };
  const setActionItemDone = (id: string, itemId: string, done: boolean) => changeItems(id, (items) => setItemDone(items, itemId, done));
  const removeActionItem = (id: string, itemId: string) => changeItems(id, (items) => removeItem(items, itemId));

  const reset = useCallback(() => {
    versionRef.current += 1;
    setMeetings([]);
    setSaveFailed(false);
  }, []);

  return { meetings, saveFailed, load, add, edit, remove, addActionItem, setActionItemDone, removeActionItem, reset };
}
