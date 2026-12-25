import { useEffect, useRef, useState } from 'react';
import type { NewMeeting } from './use-meetings';

const EMPTY_MEETING: NewMeeting = { person: '', notes: '', granola_link: '', action_items: [] };

// Everything half-typed or open for editing. It lives above the tabs so that switching between Daily
// and Meetings doesn't lose it.
export function useDrafts() {
  const [newTask, setNewTask] = useState('');
  const [newMeeting, setNewMeeting] = useState<NewMeeting>(EMPTY_MEETING);
  const [newMeetingItem, setNewMeetingItem] = useState('');
  const [actionItems, setActionItems] = useState<Record<string, string>>({}); // by meeting id
  const [editingTask, setEditingTask] = useState<{ id: string; text: string } | null>(null);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);

  // Keep a new task or meeting on this device so closing the app doesn't lose it
  const loadedRef = useRef(false);
  useEffect(() => {
    try {
      const d = JSON.parse(localStorage.getItem('dailys-drafts') || '{}');
      if (d.newTask) setNewTask(d.newTask);
      if (d.newMeeting) setNewMeeting(d.newMeeting);
    } catch {}
    loadedRef.current = true;
  }, []);
  useEffect(() => {
    if (!loadedRef.current) return;
    try {
      localStorage.setItem('dailys-drafts', JSON.stringify({ newTask, newMeeting }));
    } catch {}
  }, [newTask, newMeeting]);

  const clearNewMeeting = () => {
    setNewMeeting(EMPTY_MEETING);
    setNewMeetingItem('');
  };

  const setActionItem = (meetingId: string, text: string) =>
    setActionItems((prev) => ({ ...prev, [meetingId]: text }));

  return {
    newTask, setNewTask,
    newMeeting, setNewMeeting, clearNewMeeting,
    newMeetingItem, setNewMeetingItem,
    actionItems, setActionItem,
    editingTask, setEditingTask,
    editingMeetingId, setEditingMeetingId,
  };
}

export type Drafts = ReturnType<typeof useDrafts>;

// Whether the check-in section is open, remembered on this device
export function useCheckinOpen(): [boolean, () => void] {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem('dailys-checkin-open') === '1') setOpen(true);
    } catch {}
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem('dailys-checkin-open', next ? '1' : '0'); } catch {}
  };

  return [open, toggle];
}
