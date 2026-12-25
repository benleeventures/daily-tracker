import { longDate, shiftDay } from './day';
import { styles } from './styles';

export default function DateNav({ date, onChange, picker = false }: { date: string; onChange: (date: string) => void; picker?: boolean }) {
  return (
    <div style={styles.dateHeadline}>
      <div style={styles.dateNavigation}>
        <button onClick={() => onChange(shiftDay(date, -1))} style={styles.navButton}>← Prev</button>
        <h1 style={styles.dateHeadlineText}>{longDate(date)}</h1>
        <button onClick={() => onChange(shiftDay(date, 1))} style={styles.navButton}>Next →</button>
      </div>
      {picker && (
        <input type="date" value={date} onChange={(e) => onChange(e.target.value)} style={styles.datePickerInput} />
      )}
    </div>
  );
}
