import { useCallback, useState, type RefObject } from 'react';
import type { Meeting, Task } from '@/lib/dailies';
import { supabase } from '@/lib/supabase';
import { newItem, removeItem, toggleItem } from './day';

export type NewMeeting = Omit<Meeting, 'id'>;
export type MeetingEdit = Pick<Meeting, 'person' | 'notes' | 'granola_link'>;

const toMeeting = (row: Meeting): Meeting => ({
  id: row.id,
  person: row.person,
  notes: row.notes,
  granola_link: row.granola_link,
  action_items: row.action_items || [],
});

async function signedInUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) console.error('Not authenticated');
  return session?.user.id ?? null;
}

// The meetings on one day. `dateRef` is the date on screen.
export function useMeetings(dateRef: RefObject<string>) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);

  const load = useCallback(async (meetingDate: string) => {
    try {
      const userId = await signedInUserId();
      if (!userId) return;

      const { data, error } = await supabase
        .from('meetings')
        .select('*')
        .eq('user_id', userId)
        .eq('date', meetingDate)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading meetings:', error);
        return;
      }
      if (data && meetingDate === dateRef.current) setMeetings(data.map(toMeeting));
    } catch (e) {
      console.error('Error loading meetings:', e);
    }
  }, [dateRef]);

  // Resolves to true once the meeting is saved
  const add = async (date: string, { person, notes, granola_link, action_items }: NewMeeting): Promise<boolean> => {
    try {
      const userId = await signedInUserId();
      if (!userId) return false;

      const { data, error } = await supabase
        .from('meetings')
        .insert({ user_id: userId, date, person, notes, granola_link, action_items })
        .select()
        .single();

      if (error) {
        console.error('Error creating meeting:', error);
        return false;
      }
      if (data) setMeetings((prev) => [...prev, toMeeting(data)]);
      return true;
    } catch (e) {
      console.error('Error adding meeting:', e);
      return false;
    }
  };

  // Resolves to true once the edit is saved
  const edit = async (id: string, { person, notes, granola_link }: MeetingEdit): Promise<boolean> => {
    try {
      const userId = await signedInUserId();
      if (!userId) return false;

      const { error } = await supabase
        .from('meetings')
        .update({ person, notes, granola_link, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', userId);

      if (error) {
        console.error('Error updating meeting:', error);
        return false;
      }
      setMeetings((prev) => prev.map((m) => (m.id === id ? { ...m, person, notes, granola_link } : m)));
      return true;
    } catch (e) {
      console.error('Error saving meeting edit:', e);
      return false;
    }
  };

  const remove = async (id: string) => {
    try {
      const userId = await signedInUserId();
      if (!userId) return;

      const { error } = await supabase.from('meetings').delete().eq('id', id).eq('user_id', userId);

      if (error) {
        console.error('Error deleting meeting:', error);
        return;
      }
      setMeetings((prev) => prev.filter((m) => m.id !== id));
    } catch (e) {
      console.error('Error deleting meeting:', e);
    }
  };

  // Show the new list right away, then save it
  const changeActionItems = async (id: string, change: (items: Task[]) => Task[]) => {
    const meeting = meetings.find((m) => m.id === id);
    if (!meeting) return;
    const action_items = change(meeting.action_items);
    setMeetings((prev) => prev.map((m) => (m.id === id ? { ...m, action_items } : m)));

    const userId = await signedInUserId();
    if (!userId) return;
    const { error } = await supabase
      .from('meetings')
      .update({ action_items, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('user_id', userId);
    if (error) console.error('Error saving action items:', error);
  };

  const addActionItem = (id: string, text: string) =>
    changeActionItems(id, (items) => [...items, newItem('action', text)]);
  const toggleActionItem = (id: string, itemId: string) => changeActionItems(id, (items) => toggleItem(items, itemId));
  const removeActionItem = (id: string, itemId: string) => changeActionItems(id, (items) => removeItem(items, itemId));

  const reset = useCallback(() => setMeetings([]), []);

  return { meetings, load, add, edit, remove, addActionItem, toggleActionItem, removeActionItem, reset };
}
