import { useCallback, useState, type RefObject } from 'react';
import { checkSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';
import { collectOpenTasks, type CarriedOver } from './day';

const NOTHING: CarriedOver = { tasks: [], from: '' };

// Tasks still open from days before the one on screen
export function useCarriedOver(dateRef: RefObject<string>) {
  const [carried, setCarried] = useState<CarriedOver>(NOTHING);

  const load = useCallback(async (entryDate: string) => {
    try {
      const check = await checkSession();
      if (check.status !== 'in') return;

      // Look back over every past day (up to ~2 months of entries)
      const { data, error } = await supabase
        .from('daily_entries')
        .select('date, tasks')
        .eq('user_id', check.session.user.id)
        .lt('date', entryDate)
        .order('date', { ascending: false })
        .limit(60);

      if (error) {
        console.error('Error loading previous tasks:', error);
        return;
      }
      if (entryDate !== dateRef.current) return;
      setCarried(collectOpenTasks(data || []));
    } catch (e) {
      console.error('Error loading carried over tasks:', e);
    }
  }, [dateRef]);

  const reset = useCallback(() => setCarried(NOTHING), []);

  return { carried, load, reset };
}
