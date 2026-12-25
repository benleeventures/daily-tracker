import type { RefObject } from 'react';
import DateNav from './date-nav';
import MeetingCard from './meeting-card';
import { MeetingEditForm, NewMeetingForm } from './meeting-forms';
import { styles } from './styles';
import type { useDailys } from './use-dailys';
import type { Drafts } from './use-drafts';
import type { MeetingEdit } from './use-meetings';

export default function MeetingsTab({ dailys, drafts, notesRef }: {
  dailys: ReturnType<typeof useDailys>;
  drafts: Drafts;
  notesRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const { date, changeDate, meetings: { meetings, add, edit, remove, addActionItem, toggleActionItem, removeActionItem } } = dailys;
  const { newMeeting, clearNewMeeting, actionItems, setActionItem, editingMeetingId, setEditingMeetingId } = drafts;

  const addMeeting = async () => {
    if (!newMeeting.person.trim() && !newMeeting.notes.trim() && newMeeting.action_items.length === 0) return;
    if (await add(date, newMeeting)) clearNewMeeting();
  };

  const saveEdit = async (id: string, changes: MeetingEdit) => {
    if (await edit(id, changes)) setEditingMeetingId(null);
  };

  return (
    <>
      <DateNav date={date} onChange={changeDate} />
      <div style={styles.section}>
        <label style={styles.sectionTitle}>Meetings</label>
        <div style={styles.checklist}>
          {meetings.map((meeting) =>
            editingMeetingId === meeting.id ? (
              <MeetingEditForm
                key={meeting.id}
                meeting={meeting}
                onSave={(changes) => saveEdit(meeting.id, changes)}
                onCancel={() => setEditingMeetingId(null)}
              />
            ) : (
              <MeetingCard
                key={meeting.id}
                meeting={meeting}
                draft={actionItems[meeting.id] || ''}
                onDraft={(text) => setActionItem(meeting.id, text)}
                onAddItem={(text) => addActionItem(meeting.id, text)}
                onToggleItem={(itemId) => toggleActionItem(meeting.id, itemId)}
                onRemoveItem={(itemId) => removeActionItem(meeting.id, itemId)}
                onEdit={() => setEditingMeetingId(meeting.id)}
                onDelete={() => remove(meeting.id)}
              />
            )
          )}
        </div>
        <NewMeetingForm drafts={drafts} notesRef={notesRef} onAdd={addMeeting} />
      </div>
    </>
  );
}
