import { FACES, HABITS } from '@/lib/dailies';
import type { Change, DayEntry } from './day';
import { styles } from './styles';

// Energy, habits and notes. Collapsed by default so tasks stay front and center.
export default function CheckIn({ entry, open, onToggle, onChange }: {
  entry: DayEntry;
  open: boolean;
  onToggle: () => void;
  onChange: (change: Change, opts?: { typing: boolean }) => void;
}) {
  const { energy, habits, observations, reflection, written_to_ugmonk: written } = entry;
  return (
    <>
      <div style={styles.section}>
        <button onClick={onToggle} style={styles.collapseBtn}>
          {open ? '▼' : '▶'} Check-in
          <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>
            {energy || '—'} · {HABITS.filter((h) => habits[h.id]).length}/{HABITS.length} habits
          </span>
        </button>
      </div>
      {open && (
        <>
          <div style={styles.section}>
            <label style={styles.sectionTitle}>How&apos;s your energy?</label>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '16px', fontSize: '32px' }}>
              {FACES.map((face) => (
                <button
                  key={face}
                  onClick={() => onChange({ energy: face })}
                  style={{
                    background: energy === face ? '#c9a876' : 'transparent',
                    border: energy === face ? '2px solid #c9a876' : '2px solid #e8e3db',
                    borderRadius: '8px',
                    padding: '8px 12px',
                    cursor: 'pointer',
                    fontSize: '28px',
                    transition: 'all 0.2s',
                  }}
                >
                  {face}
                </button>
              ))}
            </div>
            <textarea
              value={observations}
              onChange={(e) => onChange({ observations: e.target.value }, { typing: true })}
              placeholder="Observations (optional)"
              style={{ ...styles.textarea, minHeight: '80px' }}
            />
          </div>

          {/* Comes in with an imported note; there's no field for writing one here */}
          {reflection && (
            <div style={styles.section}>
              <span style={styles.sectionTitle}>Reflection</span>
              <p style={{ margin: 0, fontSize: '15px', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>{reflection}</p>
            </div>
          )}

          <div style={styles.section}>
            <label style={styles.sectionTitle}>Habits</label>
            <div style={styles.checklist}>
              {HABITS.map((habit) => (
                <label key={habit.id} style={styles.checkboxItem}>
                  <input
                    type="checkbox"
                    checked={habits[habit.id] || false}
                    onChange={() => {
                      const done = !habits[habit.id];
                      onChange((day) => ({ habits: { ...day.habits, [habit.id]: done } }));
                    }}
                    style={styles.checkbox}
                  />
                  <span>{habit.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div style={styles.buttonGroup}>
            <button onClick={() => onChange({ written_to_ugmonk: !written })} style={{ ...styles.buttonSecondary, opacity: written ? 1 : 0.6 }}>
              {written ? '✓ Written to Ugmonk' : 'Mark written'}
            </button>
          </div>
        </>
      )}
    </>
  );
}
