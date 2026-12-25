import { useState, type RefObject } from 'react';
import type { Meeting } from '@/lib/dailies';
import { newItem, removeItem } from './day';
import { styles } from './styles';
import { useAutoHeight } from './use-auto-height';
import type { Drafts } from './use-drafts';
import type { MeetingEdit } from './use-meetings';

const TEMPLATE = 'Agenda\n\n* \n\nDiscussion\n\n* ';

export function NewMeetingForm({ drafts, notesRef, onAdd }: { drafts: Drafts; notesRef: RefObject<HTMLTextAreaElement | null>; onAdd: () => void }) {
  const { newMeeting, setNewMeeting, newMeetingItem, setNewMeetingItem } = drafts;

  const addItem = () => {
    const text = newMeetingItem.trim();
    if (!text) return;
    setNewMeeting((prev) => ({ ...prev, action_items: [...prev.action_items, newItem('action', text)] }));
    setNewMeetingItem('');
  };

  return (
    <div style={styles.meetingForm}>
      <input
        type="text"
        value={newMeeting.person}
        onChange={(e) => setNewMeeting({ ...newMeeting, person: e.target.value })}
        placeholder="Person/Topic"
        style={styles.meetingInput}
      />
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <textarea
          ref={notesRef}
          value={newMeeting.notes}
          onChange={(e) => setNewMeeting({ ...newMeeting, notes: e.target.value })}
          placeholder="Notes"
          style={{ ...styles.meetingInput, minHeight: '80px', maxHeight: '400px', overflowY: 'auto', resize: 'none', flex: 1 }}
        />
        <button
          onClick={() => setNewMeeting({ ...newMeeting, notes: TEMPLATE })}
          style={{ ...styles.templateBtn, alignSelf: 'flex-start', marginTop: '2px' }}
          title="Insert meeting template"
        >
          Template
        </button>
      </div>

      <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#876a30' }}>Action items</div>
      {newMeeting.action_items.map((item) => (
        <div key={item.id} style={styles.taskRow}>
          <span style={{ fontSize: '13px', flex: 1 }}>{item.text}</span>
          <button
            onClick={() => setNewMeeting((prev) => ({ ...prev, action_items: removeItem(prev.action_items, item.id) }))}
            style={styles.deleteBtn}
            aria-label="Remove action item"
          >
            ×
          </button>
        </div>
      ))}
      <div style={styles.taskInput}>
        <input
          type="text"
          value={newMeetingItem}
          onChange={(e) => setNewMeetingItem(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(); } }}
          placeholder="Add an action item..."
          style={{ ...styles.taskField, fontSize: '13px' }}
        />
        <button onClick={addItem} style={styles.addBtn}>+</button>
      </div>

      <input
        type="text"
        value={newMeeting.granola_link}
        onChange={(e) => setNewMeeting({ ...newMeeting, granola_link: e.target.value })}
        placeholder="Granola link (optional)"
        style={styles.meetingInput}
      />
      <button onClick={onAdd} style={styles.buttonPrimary}>Add meeting</button>
    </div>
  );
}

// Keep this at module scope, never inside another component — nesting it there meant every
// re-render of the page (the "poll while visible" refresh, any autosave, etc.)
// gave React a brand-new function reference for this component, so it unmounted and
// remounted on every parent render, resetting whatever you'd just typed and losing
// scroll position ("type a character, it jumps back to the top").
export function MeetingEditForm({ meeting, onSave, onCancel }: { meeting: Meeting; onSave: (edit: MeetingEdit) => void; onCancel: () => void }) {
  const [person, setPerson] = useState(meeting.person);
  const [notes, setNotes] = useState(meeting.notes);
  const [granola_link, setGranolaLink] = useState(meeting.granola_link || '');
  const notesRef = useAutoHeight(notes);

  return (
    <div style={{ ...styles.meetingForm, border: '0.5px solid #e8e3db', padding: '12px', borderRadius: '6px', marginBottom: '12px' }}>
      <input type="text" value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Person/Topic" style={styles.meetingInput} />
      <textarea ref={notesRef} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" style={{ ...styles.meetingInput, minHeight: '80px', maxHeight: '400px', overflowY: 'auto', resize: 'none' }} />
      <input type="text" value={granola_link} onChange={(e) => setGranolaLink(e.target.value)} placeholder="Granola link (optional)" style={styles.meetingInput} />
      <div style={{ display: 'flex', gap: '8px' }}>
        <button onClick={() => onSave({ person, notes, granola_link })} style={{ ...styles.buttonPrimary, flex: 1 }}>Save</button>
        <button onClick={onCancel} style={{ ...styles.buttonSecondary, flex: 1 }}>Cancel</button>
      </div>
    </div>
  );
}
