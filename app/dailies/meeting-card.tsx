import type { Meeting } from '@/lib/dailies';
import { copyShareLink } from './share-link';
import { styles } from './styles';

export default function MeetingCard({ meeting, draft, onDraft, onAddItem, onToggleItem, onRemoveItem, onEdit, onDelete }: {
  meeting: Meeting;
  draft: string; // an action item being typed
  onDraft: (text: string) => void;
  onAddItem: (text: string) => void;
  onToggleItem: (itemId: string, done: boolean) => void;
  onRemoveItem: (itemId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const addItem = () => {
    const text = draft.trim();
    if (!text) return;
    onAddItem(text);
    onDraft('');
  };

  return (
    <div style={styles.meetingItem}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ fontSize: '14px', fontWeight: 600 }}>{meeting.person}</div>

        {meeting.notes && (
          <div style={{ fontSize: '13px', color: '#3d3a33', lineHeight: '1.6', whiteSpace: 'pre-wrap', border: '0.5px solid #e8e3db', borderRadius: '4px', padding: '10px 12px', background: '#fffdf8' }}>
            {meeting.notes}
          </div>
        )}

        {meeting.granola_link && (
          <div style={{ fontSize: '12px' }}>
            <a href={meeting.granola_link} target="_blank" rel="noopener noreferrer" style={{ color: '#876a30', textDecoration: 'none' }}>Granola →</a>
          </div>
        )}

        <div>
          <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.4px', color: '#876a30', marginBottom: '6px' }}>Action items</div>
          {meeting.action_items.map((item) => (
            <div key={item.id} style={styles.taskRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <input type="checkbox" checked={item.completed} onChange={() => onToggleItem(item.id, !item.completed)} style={styles.checkbox} />
                <span style={{ fontSize: '13px', textDecoration: item.completed ? 'line-through' : 'none', flex: 1 }}>
                  {item.text}
                </span>
              </div>
              <button onClick={() => onRemoveItem(item.id)} style={styles.deleteBtn} aria-label="Delete action item">×</button>
            </div>
          ))}
          <div style={styles.taskInput}>
            <input
              type="text"
              value={draft}
              onChange={(e) => onDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }}
              placeholder="Add an action item..."
              style={styles.taskField}
            />
            <button onClick={addItem} style={styles.addBtn}>+</button>
          </div>
        </div>
      </div>
      <div style={{ display: 'flex', gap: '4px' }}>
        <button onClick={() => copyShareLink(meeting)} style={{ ...styles.deleteBtn, color: '#876a30', fontSize: '14px' }} title="Share notes">↗</button>
        <button onClick={onEdit} style={{ ...styles.deleteBtn, color: '#876a30' }}>✎</button>
        <button onClick={onDelete} style={styles.deleteBtn}>×</button>
      </div>
    </div>
  );
}
