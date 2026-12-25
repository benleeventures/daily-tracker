import type { Task } from '@/lib/dailies';
import CarriedOver from './carried-over';
import CheckIn from './check-in';
import DateNav from './date-nav';
import { carriedFromLabel, newItem, notYetOnDay } from './day';
import TaskList from './task-list';
import type { useDailys } from './use-dailys';
import type { Drafts } from './use-drafts';

export default function DailyTab({ dailys, drafts, checkinOpen, onToggleCheckin, carriedOpen, onToggleCarried }: {
  dailys: ReturnType<typeof useDailys>;
  drafts: Drafts;
  checkinOpen: boolean;
  onToggleCheckin: () => void;
  carriedOpen: boolean;
  onToggleCarried: () => void;
}) {
  const { date, changeDate, day: { entry, update, typeText }, carried } = dailys;

  const bringToToday = (tasks: Task[]) =>
    update({ tasks: [...entry.tasks, ...tasks.map((t) => newItem('task', t.text))] });

  return (
    <>
      <DateNav date={date} onChange={changeDate} picker />
      <TaskList tasks={entry.tasks} onChange={(tasks) => update({ tasks })} drafts={drafts} />
      <CarriedOver
        tasks={notYetOnDay(carried.tasks, entry.tasks)}
        since={carriedFromLabel(carried.from, date)}
        open={carriedOpen}
        onToggle={onToggleCarried}
        onBring={bringToToday}
      />
      <CheckIn entry={entry} open={checkinOpen} onToggle={onToggleCheckin} onChange={update} onType={typeText} />
    </>
  );
}
