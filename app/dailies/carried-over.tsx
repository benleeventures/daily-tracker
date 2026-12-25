import type { Task } from '@/lib/dailies';
import { styles } from './styles';

// Open tasks from past days that aren't on this day yet
export default function CarriedOver({ tasks, since, open, onToggle, onBring }: {
  tasks: Task[];
  since: string;
  open: boolean;
  onToggle: () => void;
  onBring: (tasks: Task[]) => void;
}) {
  if (tasks.length === 0) return null;
  return (
    <div style={styles.section}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <button onClick={onToggle} style={styles.collapseBtn}>
          {open ? '▼' : '▶'} Still open {since} ({tasks.length})
        </button>
        <button onClick={() => onBring(tasks)} style={styles.linkBtn}>Bring all to today</button>
      </div>
      {open && (
        <div style={styles.checklist}>
          {tasks.map((task) => (
            <div key={task.id} style={styles.taskRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                <input
                  type="checkbox"
                  checked={false}
                  onChange={() => onBring([task])}
                  style={styles.checkbox}
                  aria-label={`Bring "${task.text}" to today`}
                />
                <span style={{ color: '#676d55', fontSize: '14px', flex: 1 }}>
                  {task.text}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
