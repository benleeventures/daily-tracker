import type { Task } from '@/lib/dailies';
import { addItems, newItem, removeItem, renameItem, setItemDone } from './day';
import { styles } from './styles';
import type { Drafts } from './use-drafts';

export default function TaskList({ tasks, onChange, drafts }: {
  tasks: Task[];
  onChange: (change: (tasks: Task[]) => Task[]) => void;
  drafts: Drafts;
}) {
  const { newTask, setNewTask, editingTask, setEditingTask } = drafts;

  const add = () => {
    if (!newTask.trim()) return;
    const task = newItem('task', newTask);
    onChange((list) => addItems(list, [task]));
    setNewTask('');
  };

  const saveEdit = (id: string, text: string) => {
    setEditingTask(null);
    onChange((list) => renameItem(list, id, text));
  };

  return (
    <div style={styles.section}>
      <label style={styles.sectionTitle}>Today&apos;s tasks</label>
      <div style={styles.checklist}>
        {tasks.map((task) => (
          <div key={task.id} style={styles.taskRow}>
            {editingTask?.id === task.id ? (
              <div style={{ display: 'flex', gap: '8px', flex: 1 }}>
                <input
                  type="text"
                  value={editingTask.text}
                  onChange={(e) => setEditingTask({ id: task.id, text: e.target.value })}
                  autoFocus
                  style={{ ...styles.taskField, flex: 1 }}
                />
                <button onClick={() => saveEdit(task.id, editingTask.text)} style={{ ...styles.deleteBtn, color: '#876a30' }}>
                  ✓
                </button>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                  <input
                    type="checkbox"
                    checked={task.completed}
                    onChange={() => onChange((list) => setItemDone(list, task.id, !task.completed))}
                    style={styles.checkbox}
                  />
                  <span
                    style={{ textDecoration: task.completed ? 'line-through' : 'none', cursor: 'pointer', flex: 1 }}
                    onClick={() => setEditingTask({ id: task.id, text: task.text })}
                  >
                    {task.text}
                  </span>
                </div>
                <button onClick={() => onChange((list) => removeItem(list, task.id))} style={styles.deleteBtn} aria-label="Delete task">
                  ×
                </button>
              </>
            )}
          </div>
        ))}
      </div>
      <div style={styles.taskInput}>
        <input
          type="text"
          value={newTask}
          onChange={(e) => setNewTask(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') add();
          }}
          placeholder="Add a task..."
          style={styles.taskField}
        />
        <button onClick={add} style={styles.addBtn}>
          +
        </button>
      </div>
    </div>
  );
}
