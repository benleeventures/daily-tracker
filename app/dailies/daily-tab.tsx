import type { Task } from '@/lib/dailies';
import CarriedOver from './carried-over';
import CheckIn from './check-in';
import DateNav from './date-nav';
import { addItems, carriedFromLabel, newItem, notYetOnDay } from './day';
import TaskList from './task-list';
import type { useDailys } from './use-dailys';
import type { Drafts } from './use-drafts';
import Waiting from './waiting';

export default function DailyTab({ dailys, drafts, checkinOpen, onToggleCheckin, carriedOpen, onToggleCarried }: {
  dailys: ReturnType<typeof useDailys>;
  drafts: Drafts;
  checkinOpen: boolean;
  onToggleCheckin: () => void;
  carriedOpen: boolean;
  onToggleCarried: () => void;
}) {
  const { date, changeDate, entry, change, loadFailed, carried } = dailys;

  const changeTasks = (fn: (tasks: Task[]) => Task[]) => change((day) => ({ tasks: fn(day.tasks) }));

  const bringToToday = (tasks: Task[]) => {
    const copies = tasks.map((t) => newItem('task', t.text));
    changeTasks((list) => addItems(list, copies));
  };

  return (
    <>
      <DateNav date={date} onChange={changeDate} picker />
      {entry ? (
        <>
          <TaskList tasks={entry.tasks} onChange={changeTasks} drafts={drafts} />
          <CarriedOver
            tasks={notYetOnDay(carried.tasks, entry.tasks)}
            since={carriedFromLabel(carried.from, date)}
            open={carriedOpen}
            onToggle={onToggleCarried}
            onBring={bringToToday}
          />
          <CheckIn entry={entry} open={checkinOpen} onToggle={onToggleCheckin} onChange={change} />
        </>
      ) : (
        <Waiting failed={loadFailed} />
      )}
    </>
  );
}
