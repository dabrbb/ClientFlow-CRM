import { dealStageValues } from '@/api/schema';
import type { components } from '@/api/types';
import type { Deal, Task } from '@/lib/api/endpoints/dashboard';

type DealStage = components['schemas']['DealStage'];

export interface StageStat {
  stage: DealStage;
  count: number;
  /** Sum of the deals' values; deals without a value add nothing. */
  value: number;
}

const OPEN_STAGES: readonly DealStage[] = ['NEW', 'QUALIFICATION', 'NEGOTIATION'];

// One entry per stage, in pipeline order, also for stages with no deals. A stage the API might
// add later is ignored here instead of breaking the page.
export function countByStage(deals: readonly Deal[]): StageStat[] {
  const stats = new Map<DealStage, StageStat>(
    dealStageValues.map((stage) => [stage, { stage, count: 0, value: 0 }]),
  );
  for (const deal of deals) {
    const stat = stats.get(deal.stage);
    if (!stat) continue;
    stat.count += 1;
    stat.value += deal.value ?? 0;
  }
  return [...stats.values()];
}

export function openDealsValue(stats: readonly StageStat[]): number {
  const total = stats
    .filter((stat) => OPEN_STAGES.includes(stat.stage))
    .reduce((sum, stat) => sum + stat.value, 0);
  // Values are floats; drop the binary noise of the sum.
  return Math.round(total * 100) / 100;
}

// Share of each stage in the bar, in percent. Empty when there are no deals at all.
export function stageShares(stats: readonly StageStat[]): number[] {
  const total = stats.reduce((sum, stat) => sum + stat.count, 0);
  return total === 0 ? stats.map(() => 0) : stats.map((stat) => (stat.count / total) * 100);
}

const OPEN_TASK_STATUSES: ReadonlySet<Task['status']> = new Set(['TODO', 'IN_PROGRESS']);

export function isOpenTask(task: Task): boolean {
  return OPEN_TASK_STATUSES.has(task.status);
}

export function isOverdue(task: Task, now: Date): boolean {
  return isOpenTask(task) && task.dueDate !== null && new Date(task.dueDate) < now;
}

export interface UpcomingTasks {
  tasks: Task[];
  /** Open tasks in total, of which `tasks` shows the first few. */
  openCount: number;
}

// Open tasks, soonest due first; tasks with no due date come last, then by id for a stable order.
export function pickUpcomingTasks(tasks: readonly Task[], limit: number): UpcomingTasks {
  const open = tasks.filter(isOpenTask).sort((a, b) => {
    const aTime = a.dueDate === null ? Infinity : new Date(a.dueDate).getTime();
    const bTime = b.dueDate === null ? Infinity : new Date(b.dueDate).getTime();
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;
    return a.id - b.id;
  });
  return { tasks: open.slice(0, limit), openCount: open.length };
}
